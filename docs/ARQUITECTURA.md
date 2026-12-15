# Arquitectura

Cómo está hecha Cóbrate bonito: qué piezas tiene, cómo habla con Pey y CoDi, y qué reglas protegen el dinero y los datos.

## Piezas

| Pieza | Qué hace | Dónde |
| --- | --- | --- |
| Interfaz | Vite, React y TypeScript. Publicada con Amplify Hosting | `src/` |
| Acceso | Amazon Cognito, correo y contraseña. Registro abierto, con código por correo | `amplify/auth/` |
| Datos | Amplify Data (DynamoDB). Cada registro es de quien lo creó | `amplify/data/resource.ts` |
| `pey` | Función que llama a Pey: revisar la CLABE, registrar la cuenta, solicitud CoDi, código QR, revisar un pago | `amplify/functions/pey/` |
| `pey-webhook` | Dirección pública que recibe el aviso de pago firmado | `amplify/functions/pey-webhook/` |
| `register` | Inscripción pública por código QR, con límite de intentos | `amplify/functions/register/` |
| `share` | Página pública del enlace que se manda por WhatsApp | `amplify/functions/share/` |

Cada rama conectada a Amplify tiene su servidor, datos y secretos: ver [`AMBIENTES.md`](AMBIENTES.md). Las fotos se guardan como imagen pequeña en la base de datos; no hay almacén de archivos.

```mermaid
flowchart LR
  C(["Quien cobra"]) --> APP["App web"]
  APP --> AU["Cognito"]
  APP --> DB[("Datos")]
  APP --> PEY["Función pey"]
  PEY --> API["API de Pey"]
  API --> BANCO[("CoDi / bancos")]
  API -->|"aviso firmado"| WH["Función pey-webhook"]
  WH --> DB
  P(["Quien paga"]) -->|"inscripción por QR"| REG["Función register"]
  REG --> DB
  P -->|"enlace de WhatsApp"| SH["Función share"]
  SH --> DB
```

## Datos

- **Account**: cuenta que recibe (alias, titular, CLABE, identificador en Pey, estado de CoDi).
- **Project**: vaquita (dibujo, lugares, días de apartado, código de inscripción, hasta dos cobros del plan).
- **Person**: persona, quien le ayuda a pagar, su dibujo o foto con permiso, su lugar y su llavero.
- **Charge**: cobro (monto, concepto, mes, estado, vía, transacción, segundo pago, historial de efectivo deshecho).
- **Share**: imagen detrás de un enlace con clave larga y fecha de vencimiento.
- **RegAttempt**: contadores del límite de intentos de la inscripción.

## Reglas del dinero

- La llave de Pey vive solo en los secretos de Amplify (`PEY_API_KEY`). Nunca llega al navegador ni al repositorio.
- Qué CLABEs se pueden registrar lo decide `ALLOWED_CLABES`: una lista (solo esas) o `*` (cualquier CLABE válida, que su dueño registra con la llave de Pey). En ambos casos la función pregunta a Pey antes de cada cobro y exige que la cuenta de Pey tenga exactamente la CLABE guardada en el registro.
- Cada cobro manda a Pey el `bankAccountId` de su cuenta.
- No se pide dinero a una cuenta que Pey todavía no activa; solo se anota efectivo.
- Un cobro puede ser «Solo efectivo»: no usa cuenta bancaria ni Pey.
- El aviso de pago se acepta solo con firma válida (Standard Webhooks) y se registra una sola vez por transacción.
- Si llega un segundo pago de un cobro ya pagado, se guarda aparte y la app avisa «pago doble».
- El dinero de CoDi no se deshace. El efectivo sí, con motivo, y queda en un historial que solo crece.
- Antes de anotar efectivo de un cobro que ya se mandó, la app pregunta a Pey si ya se pagó.
- Un cobro mandado no se corrige hasta que su código caduca.

## Privacidad y aprobación

- La foto pide permiso aparte. Sin permiso se usa un dibujo.
- Inscribirse solo registra: no sale ningún cobro ni mensaje hasta que quien cobra aprueba.
- El código de inscripción es por proyecto y se puede cambiar.
- El enlace del código dura 7 días y el del comprobante 180; la clave del enlace es el único secreto y no muestra la cuenta que recibe.
- El chip del llavero guarda solo una dirección con un código aleatorio largo.
- Pendiente: al dar de baja todavía no se borran los nombres y relaciones de quien ayuda, el número elegido para los envíos ni los comprobantes compartidos.

## Pey y CoDi

La documentación pública está en [docs.pey.mx](https://docs.pey.mx).

- Cuenta que recibe: `POST /bank-account`; su estado sale de `GET /bank-account/{id}` y del aviso de Pey. Una CLABE real tarda hasta 5 días hábiles en activarse, casi siempre minutos. La función programada `refresh-accounts` (cada minuto) la revisa sola: cada minuto los primeros 3, cada 5 min los siguientes 15, cada hora durante un día y luego cada día hasta cumplir 5 días hábiles (`src/accountCheck.ts`); se detiene al quedar ACTIVE o ERROR. El aviso de los 5 días solo sale tras 3 revisiones manuales.
- Código QR: `POST /codi/qr`. Solicitud al celular: `POST /codi/pn` (no llega a todos los bancos).
- Aviso de pago: `codi.qr.payment_received` y `codi.pn.payment_received`.
- Si un aviso se pierde, «Revisar si ya pagó» consulta la transacción.

## Diseño de la pantalla

Mobile-first, neo brutalismo con caricatura: bordes negros, sombras duras, bloques sólidos y píldoras. Paleta: amarillo `#F5F04E`, azul `#5265FF`, rosa `#FF70B8`, lima `#B8F36B`, negro `#171717` y hueso `#F7F5EF`. Unbounded para títulos y montos, Inter para texto. Los personajes son dibujos propios en SVG (`src/characters.ts`). Botones de 48 px o más y ningún estado que dependa solo del color. El humor acompaña y nunca sustituye la información del pago.

## Lo que todavía no está

Recordatorios automáticos, notificaciones al organizador, logros, la instalación como aplicación (PWA) y las tipografías alojadas en el proyecto.

## Pago propio y cooperación voluntaria

- Al apuntarse a un grupo, la persona recibe en la misma respuesta el enlace de su página de pago (el de la página del grupo con su `who`), solo si quien organiza ya hizo ese enlace. Nunca se devuelve cuando la persona ya estaba registrada.
- Si el grupo no tiene inscripción y la persona empieza a pagar un mes futuro, su primer cobro se escribe al apuntarse (mismo id que usará el trabajo programado), para que pueda pagarlo y asegurar su lugar.
- El enlace del grupo dura todo el ciclo más 30 días de gracia (máximo 800 días); el de una vaquita, 30 días. Quien organiza genera uno nuevo solo cuando le quedan menos de 3 días.
- Un cobro mensual puede ser de **cooperación voluntaria** (`voluntary` en el plan): su monto es solo una sugerencia. La página de pago pide primero cuánto (de $1 a $10,000) y solo entonces crea el código con esa cantidad; el cobro guarda lo elegido. Mientras haya un código vigente no se puede cambiar el monto. «Pedir el pago a todos» no incluye esos cobros.
