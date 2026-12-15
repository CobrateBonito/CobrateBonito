// Términos y condiciones dentro de la app. El mismo texto está en public/demo/index.html: si cambia uno, cambia el otro.
import { Title } from './ui';

export function TermsView() {
  return (
    <section className="stack">
      <Title kicker="Cóbrate bonito">Términos y condiciones</Title>
      <p className="hint">Versión preliminar · 7 de diciembre de 2026</p>
      <p className="lead">Las reglas para usar Cóbrate bonito, escritas en el mismo tono claro de la app: sin letra chica escondida.</p>

      <p className="lead"><strong>Documento preliminar.</strong> Cóbrate bonito es un proyecto del equipo Las Ada Lovelace, desarrollado para el Hackatón México 2026. Estos términos son una versión inicial, tomada como referencia de la estructura de los <a className="link-btn" href="https://pey.mx/legal/terminos-generales" target="_blank" rel="noopener noreferrer">términos generales de pey</a>, y pueden cambiar conforme el proyecto avance. Te recomendamos consultarlos periódicamente.</p>

      <h2>1. Qué es Cóbrate bonito</h2>
      <p className="lead">Cóbrate bonito es un servicio exclusivamente tecnológico para organizar vaquitas: repartir un gasto entre varias personas, compartir el cobro con un enlace o un QR y dar seguimiento a quién ya pagó. Los pagos se hacen con CoDi, a través de pey, y se liquidan directamente entre las instituciones bancarias de quien paga y de quien recibe, usando la infraestructura de Banco de México (CoDi y SPEI).</p>
      <p className="lead"><strong>Cóbrate bonito no recibe, custodia ni administra fondos y no es una institución financiera.</strong> El dinero nunca pasa por la app: va de la cuenta de quien paga a la cuenta receptora que la persona organizadora registró y validó.</p>

      <h2>2. Aceptación</h2>
      <p className="lead">Al crear una cuenta o usar la app, aceptas estos términos y el aviso de privacidad de la app. Si no estás de acuerdo, no uses el servicio.</p>

      <h2>3. Quién puede usarlo</h2>
      <p className="lead">Personas mayores de 18 años, con datos verdaderos. Eres responsable de que la información que registras —incluida tu CLABE— sea correcta: la app valida tu cuenta receptora antes de que puedas cobrar, y un error en esos datos puede impedir o desviar un cobro.</p>

      <h2>4. Tu cuenta y tu cuenta receptora</h2>
      <p className="lead">Eres responsable de mantener la confidencialidad de tus credenciales y de toda la actividad realizada desde tu cuenta. Tu CLABE se muestra siempre enmascarada dentro de la app y solo se comparte lo necesario para procesar cada cobro.</p>

      <h2>5. Cómo funciona una vaquita</h2>
      <ul className="prose-list">
        <li>Defines el gasto: nombre, total y cómo se reparte. Antes de crearla, la app te muestra el cálculo por persona para que lo revises.</li>
        <li>Compartes el enlace o el QR. Quien se apunta acepta pagar la parte que le toca.</li>
        <li>Cada pago lo aprueba quien paga en la app de su propio banco; sin esa aprobación no se mueve dinero.</li>
        <li>El seguimiento muestra el estado de cada persona (pendiente, pagado) para todo el grupo, y los recordatorios se envían en tono amable, con un toque, desde la pantalla de seguimiento.</li>
      </ul>

      <h2>6. Uso permitido</h2>
      <p className="lead">Solo puedes cobrarle a personas con quienes tienes una relación que lo justifique: amigos, familia o un grupo con un gasto compartido real. Queda prohibido usar Cóbrate bonito para enviar solicitudes no deseadas, engañar, acosar, cometer fraude, lavar dinero o cualquier fin ilícito. Podemos suspender o cerrar cuentas que lo hagan y avisar a las autoridades cuando la ley lo pida.</p>

      <h2>7. Datos de otras personas</h2>
      <p className="lead">Al agregar a alguien a una vaquita o compartirle un cobro, declaras que tienes derecho a compartir sus datos para ese fin, en los términos del aviso de privacidad.</p>

      <h2>8. Devoluciones y aclaraciones</h2>
      <p className="lead">Las transferencias CoDi liquidadas no se revierten desde la app: si un pago salió mal o sobra dinero, la devolución se acuerda entre las personas de la vaquita y las aclaraciones sobre la transferencia se tramitan con el banco de quien pagó.</p>

      <h2>9. Responsabilidad</h2>
      <p className="lead">Cóbrate bonito es un proyecto en etapa temprana y se ofrece tal como está. No respondemos por fallas, retrasos o rechazos de pey, de CoDi, de Banco de México, de los bancos participantes ni de la conexión a internet. Nada en estos términos limita los derechos que te da la Ley Federal de Protección al Consumidor.</p>

      <h2>10. Propiedad intelectual</h2>
      <p className="lead">La marca, el diseño, los íconos y el software de Cóbrate bonito son del equipo Las Ada Lovelace. CoDi® es una marca de Banco de México; pey® es marca de sus titulares. Las demás marcas pertenecen a sus dueños.</p>

      <h2>11. Cambios</h2>
      <p className="lead">Podemos cambiar estos términos. La versión vigente se publica en la app, con su fecha; si el cambio es importante, te lo avisaremos en la app y te pediremos aceptarlo de nuevo.</p>

      <h2>12. Ley aplicable</h2>
      <p className="lead">Estos términos se rigen por las leyes federales de México. Para cualquier controversia podrás acudir a la Procuraduría Federal del Consumidor o a los tribunales competentes.</p>
    </section>
  );
}
