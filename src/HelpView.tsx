// Help about CoDi and Pey (product doc §7.2/§7.4): what CoDi is, what Pey checks,
// how long the review takes (up to 5 business days) and what to do if it takes too long.
// Reached from "Más opciones" and from the AddAccount form; "Volver" goes to the
// "Más opciones" hub, and the bottom bar's "Atrás" returns to where the person came from.
import type { View } from './model';

export function HelpView({ onView }: { onView: (next: View) => void }) {
  return (
    <section className="stack">
      <h1>¿Qué es CoDi y qué revisa Pey?</h1>

      <h2 className="ask">¿Qué es CoDi?</h2>
      <p className="lead">CoDi (Cobro Digital) es el sistema del Banco de México para cobrar y pagar desde el celular. La persona que paga abre la app de su banco, elige CoDi y escanea un código o acepta la solicitud que le llega. El dinero llega directo a la cuenta que recibe, sin que nadie tenga que anotar la CLABE a mano.</p>

      <h2 className="ask">¿Qué revisa Pey?</h2>
      <p className="lead">Pey es quien registra la cuenta donde recibirás el dinero y la revisa antes de activarla. Verifica que la CLABE exista, que el nombre del titular coincida con el del banco y que la cuenta tenga CoDi habilitado.</p>

      <h2 className="ask">¿Cuánto tarda la revisión?</h2>
      <p className="lead">Casi siempre tarda unos minutos, pero Pey puede tardar hasta 5 días hábiles en activarla. No necesitas registrarla otra vez: la app la revisa sola durante 30 días y también puedes tocar «Revisar si ya está lista» en el detalle de la cuenta.</p>

      <h2 className="ask">Si tarda demasiado</h2>
      <ol className="steps-list">
        <li>Revisa que el nombre del titular sea exactamente el que aparece en tu banco.</li>
        <li>Revisa que la CLABE tenga 18 números y sea de la cuenta correcta.</li>
        <li>Revisa que la cuenta tenga CoDi habilitado en la app o en una sucursal de tu banco.</li>
        <li>Espera a que pasen los 5 días hábiles desde que la registraste.</li>
      </ol>
      <p className="lead">Si algo estaba mal, corrígelo eliminando la cuenta y agregándola de nuevo. Vuelve a registrarla solo si cambiaste la llave de Pey o si te lo indicaron.</p>
      <p className="lead">Si ya pasó el tiempo y todo está bien, avísanos: <a className="link-btn" href="mailto:maripily.pc@comunidad.unam.mx">escríbenos</a>.</p>

      <a className="link-btn" href="https://www.banxico.org.mx/sistemas-de-pago/codi-cobro-digital-banco-me.html" target="_blank" rel="noopener noreferrer">Qué es CoDi, en la página de Banxico</a>
      <button type="button" className="choice" onClick={() => onView({ id: 'more' })}>Volver a Más opciones</button>
    </section>
  );
}
