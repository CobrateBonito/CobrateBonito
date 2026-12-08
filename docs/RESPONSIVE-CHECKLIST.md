# Checklist responsive — Sprint 4 (puntos 2 y 3)

Lista de verificación registrada para la revisión móvil / tablet / escritorio de
Cóbrate bonito. La verificación en dispositivo la hace el equipo / Miss, no un
agente: esta lista es lo que hay que mirar en cada pantalla y en cada tamaño.

Cómo verificar: abre la app en el tamaño indicado, recorre la pantalla de arriba
a abajo y marca cada casilla solo si no hay desbordamiento horizontal, texto
cortado ni botones fuera de la pantalla. En zoom 200 % usa el zoom del navegador
sobre la ventana de escritorio.

## Tamaños

- **320 px**: la pantalla más angosta (A11y-01 del doc §13).
- **~768 px**: tablet; el breakpoint nuevo de 640 px ya ensancha la columna.
- **Escritorio ≥ 900 px**: el breakpoint de 900 px ya ensancha la columna.
- **Zoom 200 %**: sobre escritorio; equivale a una ventana efectiva de ~640 px.

## Pantallas prioritarias

### ReportView («Reporte del mes»)

- [ ] 320 px: los montos «recibido de esperado» por persona no se desbordan
      (`.person-amt` ya no tiene `white-space: nowrap`).
- [ ] 320 px: la etiqueta de estado («Falta …» / «Pagado») no empuja el monto
      fuera de la tarjeta.
- [ ] ~768 px: las filas de personas usan el ancho sin dejar huecos raros.
- [ ] Zoom 200 %: el resumen (Esperado / Recibido / Falta) se lee completo.

### VaquitaBoard

- [ ] 320 px: el monto total (`.amount`, 2.6 rem) no se sale de su tarjeta
      amarilla (ahora tiene `overflow-wrap`).
- [ ] 320 px: la vista previa del reparto (`.eq`) no se desborda.
- [ ] ~768 px: el tablero y los botones del dock se ven equilibrados.
- [ ] Zoom 200 %: se puede crear y revisar la vaquita sin desplazamiento
      horizontal.

### ChargeStep / QrStep

- [ ] 320 px: el monto del cobro (`.amount`) cabe en su tarjeta.
- [ ] 320 px: el código QR (`.shot.qr`) cabe y se ve completo.
- [ ] ~768 px: el QR no queda diminuto ni descentrado.
- [ ] Zoom 200 %: el QR sigue siendo escaneable y el botón de compartir
      queda visible.

### AddAccount / AccountStep («Cuenta que recibe»)

- [ ] 320 px: el título «Configura dónde recibirás el dinero» y la ayuda de
      privacidad de la CLABE se leen sin cortes.
- [ ] 320 px: el enlace «¿Qué es CoDi y qué revisa Pey?» abre la ayuda.
- [ ] Cuenta en revisión: la expectativa «hasta 5 días hábiles» se ve desde
      el principio, sin tener que tocar «Revisar si ya está lista».
- [ ] Cuenta con error: la guía («Qué revisar») se lee completa y el enlace
      de contacto está presente.
- [ ] Zoom 200 %: el formulario se completa con teclado sin que el dock tape
      el botón «Guardar».

### RegQr

- [ ] 320 px: el QR de registro cabe en pantalla.
- [ ] Zoom 200 %: el QR y sus instrucciones se leen sin desplazamiento
      horizontal.

### Inscripcion

- [ ] 320 px: la ecuación del reparto (`.eq`) no se desborda.
- [ ] ~768 px: la lista de personas inscritas se ve completa.
- [ ] Zoom 200 %: los botones de aprobar / dar lugar siguen alcanzables.

### Security

- [ ] 320 px: el QR de verificación en dos pasos (TOTP, 240 px) cabe en
      pantalla (ahora tiene regla `.qr` con `max-width: 100 %`).
- [ ] 320 px: la clave manual (texto largo sin espacios) no se desborda.
- [ ] Zoom 200 %: el campo de 6 números y el botón «Confirmar y activar»
      quedan visibles.

### StepUpDialog

- [ ] 320 px: el diálogo cabe y sus botones no se cortan.
- [ ] Zoom 200 %: el diálogo se puede completar con teclado.

### Página pública de pago

- [ ] 320 px: el monto y el código para pagar se ven completos.
- [ ] ~768 px: la página no queda con una columna estrecha en el centro.
- [ ] Zoom 200 %: se puede pagar sin desplazamiento horizontal.

## Notas

- El contraste de `.st-wait` y el tamaño de `.step` no se tocaron: son de otro
  trabajador del sprint.
- El aviso de «hasta 5 días hábiles» en el flujo de creación de vaquita
  (`vaquitaScreen.tsx`) sigue apareciendo solo tras 3 toques manuales: ese
  archivo es de otro cambio y quedó pendiente.
- Lo responsive real en dispositivo (desbordamientos que solo se ven al
  tocar, zoom del sistema, teclados móviles) no se puede verificar con lectura
  de código: esta lista es para hacerlo a mano.
