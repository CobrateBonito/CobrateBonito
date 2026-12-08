# Aviso de privacidad — Cóbrate bonito

**Versión 1.0 · 8 de diciembre de 2026**

> Texto fuente del aviso de privacidad que muestra la app. La vista dentro de
> la app es `src/PrivacyView.tsx` y reproduce este mismo texto: si cambia este
> archivo, cambia también la vista, y al revés. La página de presentación
> (`public/demo/index.html`, sección `#privacidad`) todavía muestra la versión
> preliminar del 7 de diciembre de 2026 y hay que actualizarla aparte para
> que diga lo mismo.

Aviso de privacidad integral, conforme a la Ley Federal de Protección de
Datos Personales en Posesión de los Particulares (LFPDPPP): qué datos trata
la app, para qué, con quién los comparte, cuánto tiempo los guarda y qué
puedes hacer con ellos.

## Quién es responsable

**María del Pilar Piñones Contreras**, como representante del equipo **Las Ada Lovelace**, creador de Cóbrate bonito (proyecto del Hackatón México 2026), es responsable del tratamiento de tus datos personales en la app. El equipo no es una persona moral constituida.

**Contacto para temas de privacidad:**
[maripily.pc@comunidad.unam.mx](mailto:maripily.pc@comunidad.unam.mx).
Lo atiende María del Pilar Piñones Contreras.

## Qué datos tratamos

- **Tu cuenta:** el correo con el que entras y tu contraseña (la guarda
  Cognito, el servicio de identidad de AWS; la app no ve ni guarda tu
  contraseña).
- **Tu cuenta receptora:** el nombre corto que le pones, el nombre del
  titular tal como aparece en el banco, tu CLABE de 18 dígitos, si es de
  persona o de negocio, y el estado de su validación (guardada, en revisión,
  lista para cobrar). Dentro de la app tu CLABE se muestra siempre
  enmascarada: solo se ven los últimos 4 dígitos.
- **Tus vaquitas:** nombre, total, cómo se reparte, quiénes participan y el
  estado de pago de cada persona.
- **Personas que agregas o que se apuntan:** el nombre con el que participan,
  su WhatsApp, los números de quienes les ayudan a pagar (cuando los
  registras), y la foto o el dibujo que eligen, solo cuando aceptan
  compartirlo.
- **Operaciones:** montos, conceptos, estados e identificadores de cada
  cobro, y la bitácora de lo que pasó en cada vaquita (por ejemplo, si un
  pago en efectivo se anotó y luego se quitó).
- **Enlaces que compartes:** el código del enlace, el tipo (cobro,
  comprobante o grupo), su fecha de caducidad y la imagen del código o del
  comprobante.

No pedimos datos personales sensibles (salud, religión, opiniones políticas
ni similares).

## Para qué los usamos

Finalidades necesarias para el servicio que pides:

- Crear y mantener tu cuenta y tus vaquitas.
- Validar tu cuenta receptora antes de que puedas cobrar.
- Generar y dar seguimiento a los cobros CoDi a través de pey, y confirmar
  cuándo un pago se completó.
- Mostrar el seguimiento del grupo y permitir los recordatorios amables.
- Generar el comprobante de la vaquita cuando se completa.

**No usamos tus datos para publicidad, no los vendemos y no hacemos perfiles
comerciales.**

## Con quién los compartimos

- **pey** (procesador de cobros CoDi) y, a través de pey, **Banco de México
  y los bancos participantes**: reciben los datos necesarios para procesar
  cada cobro (cuenta receptora, montos, conceptos y estados).
- **Amazon Web Services (AWS), como encargado del tratamiento:** la
  identidad de tu cuenta vive en Amazon Cognito y tus datos en la base de
  datos de Amazon DynamoDB, a través de AWS AppSync. AWS aloja y procesa los
  datos por cuenta del equipo; no los usa para sus propios fines.
- **Las personas de tu vaquita:** ven el nombre de la vaquita, cuánto toca
  por persona y el estado de pago, porque el seguimiento es visible para el
  grupo.
- **WhatsApp**, solo cuando tú tocas «Recordar por WhatsApp»: el recordatorio
  sale desde tu acción, con el enlace de la vaquita.

Fuera de estos casos, no transferimos tus datos, salvo que una ley o una
autoridad competente lo exija.

## Cómo protegemos tus datos

- **En tránsito:** toda la comunicación con la app va por HTTPS.
- **En reposo:** los datos se guardan en DynamoDB con el cifrado
  predeterminado de AWS (claves gestionadas por AWS). **No hay cifrado a
  nivel de campo:** la CLABE se guarda como texto en la base de datos, sin
  cifrado adicional propio.
- **En la app:** la CLABE completa nunca se muestra después de guardarla
  (solo los últimos 4 dígitos) y no aparece en direcciones web, registros,
  analítica ni mensajes de error.
- **Tu sesión:** los tokens de acceso de Cognito se guardan en el
  almacenamiento local del navegador (`localStorage`, configuración por
  defecto de la librería Amplify). El servidor envía cabeceras de seguridad
  (HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`). Hoy no hay una
  política CSP de bloqueo; está pendiente.
- **Quién puede leer tu CLABE en el backend:** solo tú, a través de tu
  cuenta (la base de datos solo permite a cada persona leer sus propios
  datos), y las funciones del servidor que lo necesitan para trabajar:
  `pey` (registrar y revisar la cuenta, pedir y comprobar cobros),
  `refresh-accounts` (revisar si tu cuenta ya está lista) y `share`
  (generar el código o el comprobante). pey recibe tu CLABE completa para
  darla de alta en CoDi; nadie más fuera de la app la recibe.

## Cuánto tiempo los guardamos

Por tipo de dato, mientras exista en la app:

- **Cuenta receptora:** mientras exista en la app. Al eliminarla desde
  «Eliminar cuenta» se borra el registro en la app; los cobros que ya
  hiciste se conservan, pero sin el nombre de la cuenta. En pey la cuenta
  sigue registrada: eliminarla aquí no la cancela allá.
- **Vaquitas, personas y cobros:** mientras existan. Al borrar un proyecto
  se borran sus personas, sus cobros y sus enlaces. «Zona de peligro» borra
  todas las vaquitas, todas las personas y todos los cobros de tu cuenta,
  pero no borra las cuentas receptoras ni cancela los cobros ya enviados a
  pey.
- **Enlaces compartidos:** hasta su fecha de caducidad o hasta que los
  revoques desde «Enlaces enviados».
- **Contadores de limitación de intentos:** se guardan por ventanas de una
  hora; una fila vencida ya no se cuenta, pero permanece en la base de datos
  hasta que exista una limpieza (hoy no hay borrado automático de esas
  filas).
- **Tu cuenta de usuario:** hoy **no existe** un botón para cerrar tu cuenta
  y borrar todos tus datos a la vez. Si quieres cerrar tu cuenta, escríbenos
  a
  [maripily.pc@comunidad.unam.mx](mailto:maripily.pc@comunidad.unam.mx)
  pidiendo el cierre con el correo de tu cuenta y lo haremos a mano. El flujo
  automático de cierre de cuenta y purga de datos está pendiente de decisión
  del equipo y este aviso se actualizará cuando exista.

No hay un archivo separado ni una retención legal adicional definida en la
app: cuando borras algo con los flujos de arriba, se borra de la base de
datos de la app.

## Tus derechos (ARCO) y cómo ejercerlos

Puedes **acceder** a tus datos, **rectificarlos**, **cancelarlos** u
**oponerte** a su uso, así como revocar tu consentimiento o limitar su uso y
divulgación. Para ejercerlos, escribe a
[maripily.pc@comunidad.unam.mx](mailto:maripily.pc@comunidad.unam.mx)
indicando tu nombre, el derecho que quieres ejercer y los datos de que se
trata. Te responderemos en un máximo de 20 días hábiles y, si procede, lo
haremos efectivo en los 15 días hábiles siguientes.

Si consideras que tu derecho a la protección de datos fue vulnerado, puedes
acudir a la autoridad competente en materia de protección de datos personales.

## Cambios a este aviso

Si este aviso cambia, publicaremos la nueva versión en la app, con su fecha
y su número de versión. Si el cambio es importante, te lo avisaremos en la
app.

---

*Versión 1.0 · 8 de diciembre de 2026 · María del Pilar Piñones Contreras, representante de Las Ada Lovelace.*
