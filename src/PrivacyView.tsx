// Aviso de privacidad dentro de la app (Sprint 4, punto 4).
// El texto fuente vive en docs/AVISO-PRIVACIDAD.md: esta vista lo reproduce
// tal cual. Si cambia uno, cambia el otro. El cableado en el dispatch de
// screens.tsx es de otro trabajador; esta vista solo se deja lista.
import { Title } from './ui';

// El correo de contacto real todavía no existe: marcador obvio hasta que el
// equipo defina el canal. No inventar otro correo, URL ni nombre.
export const PRIVACY_CONTACT = 'maripily.pc@comunidad.unam.mx';

export function PrivacyView() {
  return (
    <section className="stack">
      <Title kicker="Cóbrate bonito">Aviso de privacidad</Title>
      <p className="hint">Versión 1.0 · 8 de diciembre de 2026</p>
      <p className="lead">Qué datos trata la app, para qué, con quién los comparte, cuánto tiempo los guarda y qué puedes hacer con ellos. Aviso integral conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.</p>

      <h2>Quién es responsable</h2>
      <p className="lead"><strong>María del Pilar Piñones Contreras</strong>, como representante del equipo <strong>Las Ada Lovelace</strong>, creador de Cóbrate bonito (proyecto del Hackatón México 2026), es responsable del tratamiento de tus datos personales en la app. El equipo no es una persona moral constituida.</p>
      <p className="lead">Contacto para temas de privacidad: <a className="link-btn" href={`mailto:${PRIVACY_CONTACT}`}>{PRIVACY_CONTACT}</a>. Lo atiende María del Pilar Piñones Contreras.</p>

      <h2>Qué datos tratamos</h2>
      <ul className="prose-list">
        <li><strong>Tu cuenta:</strong> el correo con el que entras y tu contraseña (la guarda Cognito, el servicio de identidad de AWS; la app no ve ni guarda tu contraseña).</li>
        <li><strong>Tu cuenta receptora:</strong> el nombre corto que le pones, el nombre del titular tal como aparece en el banco, tu CLABE de 18 dígitos, si es de persona o de negocio, y el estado de su validación (guardada, en revisión, lista para cobrar). Dentro de la app tu CLABE se muestra siempre enmascarada: solo se ven los últimos 4 dígitos.</li>
        <li><strong>Tus vaquitas:</strong> nombre, total, cómo se reparte, quiénes participan y el estado de pago de cada persona.</li>
        <li><strong>Personas que agregas o que se apuntan:</strong> el nombre con el que participan, su WhatsApp, los números de quienes les ayudan a pagar (cuando los registras), y la foto o el dibujo que eligen, solo cuando aceptan compartirlo.</li>
        <li><strong>Operaciones:</strong> montos, conceptos, estados e identificadores de cada cobro, y la bitácora de lo que pasó en cada vaquita (por ejemplo, si un pago en efectivo se anotó y luego se quitó).</li>
        <li><strong>Enlaces que compartes:</strong> el código del enlace, el tipo (cobro, comprobante o grupo), su fecha de caducidad y la imagen del código o del comprobante.</li>
      </ul>
      <p className="lead">No pedimos datos personales sensibles (salud, religión, opiniones políticas ni similares).</p>

      <h2>Para qué los usamos</h2>
      <p className="lead">Finalidades necesarias para el servicio que pides:</p>
      <ul className="prose-list">
        <li>Crear y mantener tu cuenta y tus vaquitas.</li>
        <li>Validar tu cuenta receptora antes de que puedas cobrar.</li>
        <li>Generar y dar seguimiento a los cobros CoDi a través de pey, y confirmar cuándo un pago se completó.</li>
        <li>Mostrar el seguimiento del grupo y permitir los recordatorios amables.</li>
        <li>Generar el comprobante de la vaquita cuando se completa.</li>
      </ul>
      <p className="lead"><strong>No usamos tus datos para publicidad, no los vendemos y no hacemos perfiles comerciales.</strong></p>

      <h2>Con quién los compartimos</h2>
      <ul className="prose-list">
        <li><strong>pey</strong> (procesador de cobros CoDi) y, a través de pey, <strong>Banco de México y los bancos participantes</strong>: reciben los datos necesarios para procesar cada cobro (cuenta receptora, montos, conceptos y estados).</li>
        <li><strong>Amazon Web Services (AWS), como encargado del tratamiento:</strong> la identidad de tu cuenta vive en Amazon Cognito y tus datos en la base de datos de Amazon DynamoDB, a través de AWS AppSync. AWS aloja y procesa los datos por cuenta del equipo; no los usa para sus propios fines.</li>
        <li><strong>Las personas de tu vaquita:</strong> ven el nombre de la vaquita, cuánto toca por persona y el estado de pago, porque el seguimiento es visible para el grupo.</li>
        <li><strong>WhatsApp</strong>, solo cuando tú tocas «Recordar por WhatsApp»: el recordatorio sale desde tu acción, con el enlace de la vaquita.</li>
      </ul>
      <p className="lead">Fuera de estos casos, no transferimos tus datos, salvo que una ley o una autoridad competente lo exija.</p>

      <h2>Cómo protegemos tus datos</h2>
      <ul className="prose-list">
        <li><strong>En tránsito:</strong> toda la comunicación con la app va por HTTPS.</li>
        <li><strong>En reposo:</strong> los datos se guardan en DynamoDB con el cifrado predeterminado de AWS (claves gestionadas por AWS). <strong>No hay cifrado a nivel de campo:</strong> la CLABE se guarda como texto en la base de datos, sin cifrado adicional propio.</li>
        <li><strong>En la app:</strong> la CLABE completa nunca se muestra después de guardarla (solo los últimos 4 dígitos) y no aparece en direcciones web, registros, analítica ni mensajes de error.</li>
        <li><strong>Tu sesión:</strong> los tokens de acceso de Cognito se guardan en el almacenamiento local del navegador (<span lang="en">localStorage</span>, configuración por defecto de la librería Amplify). El servidor envía cabeceras de seguridad (HSTS, <span lang="en">nosniff</span>, <span lang="en">Referrer-Policy</span>, <span lang="en">Permissions-Policy</span>). Hoy no hay una política CSP de bloqueo; está pendiente.</li>
        <li><strong>Quién puede leer tu CLABE en el servidor:</strong> solo tú, a través de tu cuenta (la base de datos solo permite a cada persona leer sus propios datos), y las funciones del servidor que lo necesitan para trabajar: <span lang="en">pey</span> (registrar y revisar la cuenta, pedir y comprobar cobros), <span lang="en">refresh-accounts</span> (revisar si tu cuenta ya está lista) y <span lang="en">share</span> (generar el código o el comprobante). pey recibe tu CLABE completa para darla de alta en CoDi; nadie más fuera de la app la recibe.</li>
      </ul>

      <h2>Cuánto tiempo los guardamos</h2>
      <p className="lead">Por tipo de dato, mientras exista en la app:</p>
      <ul className="prose-list">
        <li><strong>Cuenta receptora:</strong> mientras exista en la app. Al eliminarla desde «Eliminar cuenta» se borra el registro en la app; los cobros que ya hiciste se conservan, pero sin el nombre de la cuenta. En pey la cuenta sigue registrada: eliminarla aquí no la cancela allá.</li>
        <li><strong>Vaquitas, personas y cobros:</strong> mientras existan. Al borrar un proyecto se borran sus personas, sus cobros y sus enlaces. Si se da de baja de un grupo con cuota mensual a alguien que todavía debe, se conserva su número de WhatsApp junto con sus cobros, para poder recordarle el pago. «Zona de peligro» borra todas las vaquitas, todas las personas y todos los cobros de tu cuenta, pero no borra las cuentas receptoras ni cancela los cobros ya enviados a pey.</li>
        <li><strong>Enlaces compartidos:</strong> hasta su fecha de caducidad o hasta que los revoques desde «Enlaces enviados».</li>
        <li><strong>Contadores de limitación de intentos:</strong> se guardan por ventanas de una hora; una fila vencida ya no se cuenta, pero permanece en la base de datos hasta que exista una limpieza (hoy no hay borrado automático de esas filas).</li>
        <li><strong>Tu cuenta de usuario:</strong> hoy <strong>no existe</strong> un botón para cerrar tu cuenta y borrar todos tus datos a la vez. Si quieres cerrar tu cuenta, escríbenos a <a className="link-btn" href={`mailto:${PRIVACY_CONTACT}`}>{PRIVACY_CONTACT}</a> pidiendo el cierre con el correo de tu cuenta y lo haremos a mano. El flujo automático de cierre de cuenta y purga de datos está pendiente de decisión del equipo y este aviso se actualizará cuando exista.</li>
      </ul>
      <p className="lead">No hay un archivo separado ni una retención legal adicional definida en la app: cuando borras algo con los flujos de arriba, se borra de la base de datos de la app.</p>

      <h2>Tus derechos (ARCO) y cómo ejercerlos</h2>
      <p className="lead">Puedes <strong>acceder</strong> a tus datos, <strong>rectificarlos</strong>, <strong>cancelarlos</strong> u <strong>oponerte</strong> a su uso, así como revocar tu consentimiento o limitar su uso y divulgación. Para ejercerlos, escribe a <a className="link-btn" href={`mailto:${PRIVACY_CONTACT}`}>{PRIVACY_CONTACT}</a> indicando tu nombre, el derecho que quieres ejercer y los datos de que se trata. Te responderemos en un máximo de 20 días hábiles y, si procede, lo haremos efectivo en los 15 días hábiles siguientes.</p>
      <p className="lead">Si consideras que tu derecho a la protección de datos fue vulnerado, puedes acudir a la autoridad competente en materia de protección de datos personales.</p>

      <h2>Cambios a este aviso</h2>
      <p className="lead">Si este aviso cambia, publicaremos la nueva versión en la app, con su fecha y su número de versión. Si el cambio es importante, te lo avisaremos en la app.</p>
    </section>
  );
}
