# Revisión de identidades anónimas e IAM — Cóbrate bonito (Sprint 3)

Qué puede cada Lambda pública, con qué permisos mínimos, y qué hay que comprobar en la
consola porque el código no lo dice. Verificado por lectura del repo en la rama
`sprint-3-backend-autorizacion` (base `origin/main`, eef4adc). Lo que no se pudo verificar
desde el código está marcado como tal; nada de esta página inventa un dato de la consola.

## Reglas de autorización de los datos (código)

- Modo por defecto: `userPool` (`amplify/data/resource.ts`). Todos los modelos
  financieros — `Account`, `Person`, `Project`, `Share`, `Charge` — usan solo
  `allow.owner()`. Ningún modelo usa `allow.public()` ni `allow.guest()`: no hay
  ninguna regla que deje leer o escribir datos financieros sin firmar.
- `peyAction` (la única mutación) usa `allow.authenticated()`: solo una persona firmada
  puede llamarla, y el handler vuelve a comprobar en código que cada `Account` y cada
  `Charge` pertenecen a quien llama (`loadAccount` / `loadCharge`); lo ajeno responde
  «no encontrado», nunca «no es tuyo».
- El cliente nunca decide el propietario: `register` pone `owner: project.owner` en las
  filas que crea por el colector, y AppSync deriva el `owner` del token en el resto.
  Un `owner` manipulado desde el cliente es ignorado.
- `RegAttempt` también usa `allow.owner()` pero ninguna fila lleva `owner` jamás, así
  que ninguna persona firmada puede leer los contadores; solo las funciones los tocan
  por la regla a nivel de schema.

## Las tres Lambdas públicas (Function URL con `authType: NONE`)

| Función | Quién la llama | Qué hace con los datos | Qué NO puede hacer |
|---|---|---|---|
| `peyWebhook` | Pey, cuando llega un pago CoDi | Lee el `Charge` por `transactionId` y marca el pago (`applyPayment`) | No crea vaquitas, cuentas ni personas; no llama a Pey. Su seguridad es la verificación de firma en el handler, no el secreto de la URL |
| `register` | Navegador, página pública de inscripción | Lee `Project` por token, lista `Person` y crea `Person` + `Charge` con `owner` del colector | No cobra, no envía mensajes, no llama a Pey, no lee `Account` ni `Charge` de nadie más que para contar plazas |
| `share` | Navegador, quien abre un enlace de WhatsApp | Lee `Share` por token, `Person` y `Charge` del proyecto del enlace; pide QR o envío CoDi a Pey con la cuenta activa del proyecto | No revela la cuenta receptora ni teléfonos en la página de grupo; el QR y el envío pasan por `activeAccount` (cuenta ACTIVE y en la lista permitida) |

Por qué las tres tienen que seguir públicas (nada que recortar con seguridad en este
sprint): el webhook lo llama Pey, que no puede firmar con credenciales de AWS; la
inscripción es anónima por diseño; y quien abre un enlace de WhatsApp no tiene cuenta
en la app. El detalle está comentado en `amplify/backend.ts`.

## Qué puede el rol IAM de cada función (mínimo privilegio)

- Las seis funciones (`pey`, `peyWebhook`, `register`, `share`, `closeSignup`,
  `refreshAccounts`) entran a los datos por la regla a nivel de schema
  `allow.resource(...)` en `amplify/data/resource.ts`. Esa regla le da al rol IAM de la
  función acceso a la API con `authMode: 'iam'`; **no** es un permiso por fila ni por
  modelo: el rol puede leer y escribir las tablas que su handler toca, y el aislamiento
  por propietario vive en el código del handler (caso `pey`) o en el diseño del flujo
  (casos `register` y `share`, que solo trabajan sobre el proyecto del token).
- Limitación conocida, no un olvido: `register` y `share` listan tablas enteras con
  `listAll` y filtran por propietario en código, porque el filtro por propietario se
  aplica después de leer cada página. Para la ruta firmada el respaldo es la regla
  `allow.owner()` de AppSync; para la ruta pública el respaldo es que el handler solo
  usa el proyecto del token verificado. Estrechar el rol IAM por modelo o por fila
  exigiría un override de CDK y verificación en el despliegue; queda como trabajo
  futuro, no se hizo en este sprint.
- Secretos: `PEY_API_KEY` y `ALLOWED_CLABES` viven solo en secretos de Amplify
  (`amplify/functions/*/resource.ts`); nunca en el repo. La llave de Pey solo la usan
  `pey` y `share`; `register` no la tiene.

## Identidades no autenticadas (invitados): qué comprobar en la consola

El repo **no** permite verificar esto: `amplify_outputs.json` no está en el repo y
`amplify/auth/resource.ts` no menciona identidades no autenticadas. Pasos exactos para
comprobarlo (consola de AWS, misma cuenta y región del despliegue):

1. Cognito → Identity pools → abrir el pool de este entorno.
2. En la pestaña de configuración, buscar «Enable access to unauthenticated
   identities» (acceso de invitados).
3. Estado esperado: **desactivado**. El producto no necesita invitados: las tres
   pantallas públicas son Function URLs, no sesiones de Cognito, y ningún modelo tiene
   regla de invitado.
4. Si estuviera activado, desactivarlo: editar el pool → desmarcar la casilla →
   guardar. No se rompe nada: ningún flujo usa sesión de invitado.
5. Ya desactivado o no, comprobar el rol de invitados del pool (IAM → Roles → el rol
   `...-unauthRole`): no debe tener ninguna política que toque AppSync, DynamoDB ni
   secretos. Este backend no le añade ninguna (no hay reglas `allow.guest()`), pero si
   el pool se creó con otro proyecto, el rol podría traer permisos heredados.

## Pendiente de verificar en consola (no se puede desde el código)

- `PreventUserExistenceErrors` en el user pool de Cognito (recuperación
  anti-enumeración, §12): Amplify lo activa por defecto en proyectos nuevos, pero este
  repo no lo declara y no se verificó.
- Throttling de Cognito en login, recuperación y reenvío de códigos: no hay límite a
  nivel de app en este repo (`amplify/auth/` no se tocó en este sprint). Depende del
  throttling propio de Cognito; si el equipo quiere límites propios, es trabajo aparte.
- MFA: en `amplify/auth/resource.ts` es `OPTIONAL` con TOTP; cada persona lo activa en
  «Más opciones» → «Seguridad». No se cambió en este sprint.

## Suite A/B de autorización

Ver `tests/authorization.test.ts`: los casos que necesitan dos usuarios reales contra el
backend desplegado están marcados con `test.skip` y con los pasos para correrlos; lo
que se puede comprobar sin backend (filtrado por propietario tras paginar, rechazo de
`who` ajeno, contadores) está cubierto con tests unitarios honestos. La página GROUP
tiene su propia suite en `tests/group-page.test.ts`.
