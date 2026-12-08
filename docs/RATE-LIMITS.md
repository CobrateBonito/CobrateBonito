# Límites de intentos (rate limits) — Cóbrate bonito (Sprint 3)

Todos los umbrales de esta página son **propuestas razonables, pendientes de confirmar por el equipo**.
Se eligieron en la escala de los límites que ya existían (inscripción: 6 POST/h por IP,
40/h por token, 30 GET/h por IP; envío CoDi: 3/h por cobro; `who` desconocido: 20/h por
enlace), no como valores definitivos. Si el equipo cambia un número, cambia solo la
constante en el handler indicado; la clave y la ventana no cambian.

## Cómo funcionan

- Ventana: **1 hora** (UTC, por hora de reloj). La clave del contador lleva la hora
  (`...:2026-12-07T23`), así que al cambiar la hora el contador empieza de cero.
- Dónde viven: modelo `RegAttempt` (`amplify/data/resource.ts`), clave `key`, contador
  `count`. Solo las funciones Lambda lo tocan (regla a nivel de schema); ningún usuario
  firmado puede leerlo.
- Al llegar al límite la respuesta es **genérica y no filtra detalles internos**:
  inscripción y página pública responden como si el enlace estuviera cerrado o vencido;
  `peyAction` lanza `Demasiados intentos. Inténtalo más tarde.` Sin decir qué límite,
  de quién, ni cuántos intentos quedan.
- Las IPs se guardan solo como hash SHA-256 truncado (16 caracteres hex), nunca en claro.

## Tabla de límites

| Flujo | Clave | Límite / hora | Dónde | Al llegar al límite |
|---|---|---|---|---|
| Inscripción pública, GET (ver la vaquita) | `ip:<hashIP>:<hora>` | 30 | `amplify/functions/register/handler.ts` (`PER_IP_PER_HOUR` es solo POST) | `{ status: 'limit' }` |
| Inscripción pública, POST (apuntarse) | `ip:<hashIP>:<hora>` | 6 | `register/handler.ts` (`PER_IP_PER_HOUR`) | `{ status: 'limit' }` |
| Inscripción pública, POST por enlace | `tok:<token16>:<hora>` | 40 | `register/handler.ts` (`PER_TOKEN_PER_HOUR`) | `{ status: 'limit' }` |
| Página pública de pago/recibo/grupo (GET, HEAD y POST) | `page:<token16>:<hora>` | 200 | `amplify/functions/share/handler.ts` (`PAGE_PER_LINK_PER_HOUR`) | página de enlace vencido (404) |
| Página pública, por IP (todos los enlaces) | `pageip:<hashIP>:<hora>` | 600 | `share/handler.ts` (`PAGE_PER_IP_PER_HOUR`) | página de enlace vencido (404) |
| `who` desconocido en página de grupo | `who:<token16>:<hora>` | 20 | `share/handler.ts` (`missLimited`, `WHO_MISS_MAX` en `src/personalPay.ts`) | página de enlace vencido (404) |
| Envío CoDi a un teléfono (push) | `push:<chargeId>:<hora>` | 3 | `share/handler.ts` (`PUSH_PER_HOUR` en `src/personalPay.ts`) | aviso `limited`, no se envía nada |
| `peyAction` checkClabe | `pey:<sub>:checkClabe:<hora>` | 20 | `amplify/functions/pey/handler.ts` (`PEY_LIMITS`) | error genérico |
| `peyAction` registerAccount | `pey:<sub>:registerAccount:<hora>` | 5 | `pey/handler.ts` (`PEY_LIMITS`) | error genérico |
| `peyAction` refreshAccount («Consultar estado») | `pey:<sub>:refreshAccount:<hora>` | 10 | `pey/handler.ts` (`PEY_LIMITS`) | error genérico |
| `peyAction` requestCodi | `pey:<sub>:requestCodi:<hora>` | 10 | `pey/handler.ts` (`PEY_LIMITS`) | error genérico |
| `peyAction` requestQr | `pey:<sub>:requestQr:<hora>` | 10 | `pey/handler.ts` (`PEY_LIMITS`) | error genérico |
| `peyAction` checkCharge | `pey:<sub>:checkCharge:<hora>` | 30 | `pey/handler.ts` (`PEY_LIMITS`) | error genérico |

Notas sobre los valores elegidos:

- `requestCodi` / `requestQr` en 10/h por persona: enviar un cobro es la acción más
  sensible y la que más cuesta en Pey; 10 cubre reintentos legítimos (QR vencido, número
  equivocado) sin dejar pedir en bucle.
- `refreshAccount` en 10/h: la revisión rutinaria la hace el job programado
  `refresh-accounts` (cada minuto); el botón manual es solo para impacientes.
- `checkCharge` en 30/h: es una consulta de solo lectura y el usuario puede pulsar
  varias veces mientras espera el pago; aun así, no debe convertirse en sondeo.
- `registerAccount` en 5/h: registrar la cuenta en Pey es casi una única vez por cuenta.
- Página pública en 200/h por enlace y 600/h por IP (varias personas en una red móvil comparten IP): una vaquita con decenas de
  participantes más las vistas previas de WhatsApp cabe de sobra; un robot que barra
  enlaces, no.

## Expiración y limpieza de `RegAttempt`

- Cada fila lleva `expiresAt`: el fin de su ventana de una hora. Al leer un contador,
  si `expiresAt` ya pasó, la fila se trata como vacía (contador 0) y se reinicia; un
  contador expirado **nunca** cuenta para el límite nuevo.
- Lo que **no** hace este sprint: borrar físicamente las filas expiradas. El schema de
  Amplify no activa el TTL de DynamoDB por sí solo. Pendiente (decisión del equipo):
  activar el TTL de DynamoDB sobre `expiresAt` con un override de CDK en `backend.ts`,
  o una función programada de limpieza. Sin eso la tabla crece una fila por clave y hora
  (pocas decenas al día en este uso); no afecta a los límites, solo al tamaño de la tabla.
- No se creó ninguna función programada nueva en este sprint, a propósito.

## Revocación individual de enlaces `Share`

- El modelo `Share` tiene `revokedAt` (ISO). Si está puesto, el enlace está muerto
  aunque no haya vencido: la página responde como enlace vencido.
- Falta la UI para revocar: hasta que exista, quien organiza la vaquita puede poner
  `revokedAt` desde el cliente de datos o la consola de AppSync. La UI queda fuera de
  este sprint (no se tocó `src/`).
- Ojo al reutilizar enlaces (hallazgo, fuera de alcance): `existingGroupLink` en
  `src/groupLink.ts` no conoce `revokedAt`, así que la app podría volver a entregar un
  enlace revocado al crear el enlace de grupo. Al abrirlo seguiría muerto (el handler
  lo rechaza), pero conviene que esa función también filtre `revokedAt` cuando se haga
  la UI de revocación.
- La página GROUP sigue mostrando lo mismo por diseño (nombre + pagado/no pagado de
  cada participante a cualquiera con el enlace); ese alcance no cambió en este sprint y
  está pendiente de confirmar con el equipo. Ver `tests/group-page.test.ts`.

## Sin límite (fuera de este sprint, pendiente)

- Login, recuperación de contraseña y reenvío de códigos de Cognito: no hay límite a
  nivel de app en este repo (no se tocó `amplify/auth/`). Cognito aplica su propio
  throttling, pero no está verificado desde el código; ver `docs/IAM-REVIEW.md`.
- El job programado `refresh-accounts` no lleva límite por persona: recorre solo las
  cuentas en espera y `src/accountCheck.ts` decide cuáles toca; no es el camino de
  «Consultar estado» y no se tocó en este sprint.
