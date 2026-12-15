# Vista guiada — Cóbrate bonito (Sprint 5)

Una sola app, dos vistas. La **vista completa** es la de siempre. La **vista
guiada** es la misma app con presentación reducida: letra grande, botones
grandes, una acción por pantalla y sin las pantallas de configuración. **No
cambia ningún dato ni ninguna lógica de cobro**: solo cómo se ve.

## Cómo se cambia de vista

- Interruptor «Vista guiada» en la cabecera de todas las pantallas (menos la guía
  inicial). Si se activa desde una pantalla de configuración, lleva al inicio.
- Al activarlo, la pantalla cambia sin recargar; al recargar o cerrar y abrir,
  sigue activado (se guarda en `cb-vista`).
- La primera vez que se entra a la app aparece la **guía** (3 pasos): qué se
  puede hacer y elegir **libre** (vista completa, voz apagada) o **guiada**
  (vista guiada, voz encendida). La elección se guarda en
  `cb-bienvenida` + `cb-vista` y la guía ya no vuelve a aparecer.
- El botón **«?»** de la cabecera reabre la guía en modo repaso; «Atrás» (en la
  barra) retrocede paso a paso y, desde el primero, regresa a donde se estaba.
  «Listo», al final, guarda la elección y también regresa.

## Voz y «Ver mejor»

- Cabecera, **solo en la vista guiada**: **Escuchar** (lee la pantalla actual) y
  **Activar voz / Apagar voz** (interruptor; en iPhone la voz arranca desde el
  tap). Al volver a la vista completa la voz se apaga.
- **Más → Ver mejor**: voz, letra grande, colores fuertes y sonido (4
  interruptores). Se guarda en `cb-a11y`.
- La voz guía lee cada pantalla según su `data-guion`. Las pantallas del
  recorrido (inicio → quién → cómo paga → código → esperando → ya pagó) y el
  reporte tienen su texto; las pantallas «Mandar el código» y «Comprobante»
  todavía no llevan `data-guion` (sus archivos no se tocaron en este sprint),
  así que ahí la voz dice la frase genérica.

## Textos BORRADOR (pendientes de aprobación de Miss)

- Los 3 pasos de la guía inicial (`src/Onboarding.tsx`).
- Dos frases de la voz guía nuevas en este sprint: `cobros` (los cobros de
  una persona) y `cobrar-efectivo` (confirmar el efectivo), en `src/guion.ts`.

## Lista de verificación manual (en dispositivo)

Lo que sigue **no se puede verificar sin correr la app**; la verificación
estática de este paquete solo comprueba que los archivos parsean y que los
tests existen. La verificación real es el build de Amplify + `npm test` +
esta lista en un iPhone o Android real.

| # | Qué comprobar | Cómo |
|---|---|---|
| CA-05 | Todo texto de la vista guiada mide 20 px o más; el monto principal, 40 px o más. | Medir con el inspector. El monto da 52 px; `.st`, `.hint`, `.choice small`, `.overline`, `.field`, `.tech`, `.dock-btn` y `.lead` tienen regla explícita. |
| CA-06 | Todo botón mide 56 px o más de alto; el principal, 72 px o más. | Medir con el inspector. Con la escala: botones 70 px, principal 80 px. El botón «?» mide 56 px en vista guiada (44 px en completa). |
| CA-07 | El contraste del texto es 7:1 o más. | Calculadora de contraste. `.st-wait` (blanco sobre `#2440B0`, 8.62:1) y rojos (`#8F1D16`, 8.92:1) ya re-teñidos. |
| CA-08 | No hay desplazamiento horizontal a 320 px de ancho, ni con texto al 200 %. | Ventana de 320 px; zoom al 200 %. `.amount` lleva `overflow-wrap: break-word`. |
| CA-12 | La vista completa se ve **igual que antes** de agregar la vista guiada. | Comparar capturas antes y después de las pantallas completas. Es el riesgo mayor del sprint. |
| CA-13 | El interruptor funciona con teclado y anuncia su estado a un lector de pantalla. | Tab hasta el interruptor, Enter/Espacio; lector de pantalla. Es un `<button>` con `role="switch"`, `aria-checked` y el mensaje por `role="status"`. |
| CA-14 | No hay textos en inglés ni mensajes nativos del navegador en la vista guiada. | Revisión visual. Las pantallas del alcance no tienen entradas de texto. |
| CA-15 | Al primer inicio se muestra la guía; la elección persiste y no vuelve a aparecer. | Borrar `cb-bienvenida`, entrar: se ve la guía. Elegir guiada → vista guiada + voz encendida; elegir libre → vista completa. Cerrar y volver: ya no aparece. |
| CA-16 | El botón «?» abre la guía en cualquier pantalla, y «Atrás» o «Listo» regresan a donde se estaba. | Tocar «?» en inicio, en «¿Quién paga?» y en el reporte; «Atrás» en el primer paso regresa a la misma pantalla. |
| CA-17 | La voz guía lee la pantalla actual con «Escuchar»; «Ver mejor» prende y apaga voz, letra, colores y sonido; la voz sigue tras el tap en iPhone. | **En un iPhone real**: activar la voz y recorrer inicio → quién → cómo paga → código → ya pagó; cada pantalla se escucha. «Ver mejor» refleja los 4 interruptores. |
| CA-11 | En un cobro CoDi, la pantalla pasa de «Esperando el pago» a «Ya pagó» **sin recargar**, en ambas vistas. | Cobro real de $0.01 en producción con cuenta Pey ACTIVA. El cambio es por sondeo cada 8 s: esperar a que cambie sola. Si no hay cuenta Pey activa, el alta puede tardar hasta 5 días hábiles. |

## Lo que se verificó sin correr la app

- Parse (transpilación) de todos los archivos `.ts`/`.tsx` cambiados.
- `package.json` es JSON válido y la lista de `npm test` incluye
  `tests/vista.test.ts` y `tests/guion.test.ts`.
- Conteo estático de tests (ver README del paquete).
- Que no queden marcadores de conflicto y que el árbol esté limpio.

## Configurar con ayuda

Sin cuenta, proyecto o personas, la vista guiada no tiene cómo darlos de alta. Muestra «Configurar con ayuda»: abre el flujo completo directo en lo que falta, con un aviso fijo «Ya terminamos» que regresa a la vista guiada. La vista completa no se guarda durante la ayuda.

Verificación manual: con una cuenta nueva y la guía en «Guiada», tocar «Configurar con ayuda», crear cuenta, proyecto y persona, y tocar «Ya terminamos». Debe quedar en el inicio de la vista guiada con «Cobrar» y «Ver quién falta».
