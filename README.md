# Cóbrate bonito

Vaquitas y cobros entre amigos, familia y grupos. Se junta el dinero de un gasto compartido, cada quien paga desde un enlace de WhatsApp con CoDi (a través de Pey) y recibe un comprobante para compartir.

La idea: **las finanzas pueden ser serias sin que la experiencia tenga que ser aburrida.** Neo brutalismo, caricatura y humor ligero, con los montos, fechas y estados siempre por delante.

App en producción: <https://cobratebonito.misspili.com.mx/>

## Así se ve

Capturas de la demostración (datos inventados, ancho de celular).

| Tus proyectos | Inicio del proyecto | La vaquita |
| :---: | :---: | :---: |
| ![Lista de proyectos](docs/capturas/01-proyectos.png) | ![Inicio de un proyecto](docs/capturas/02-inicio.png) | ![Detalle de la vaquita](docs/capturas/03-vaquita.png) |
| **Cobrar con código QR** | **Comprobante** | **Reporte del mes** |
| ![Código QR de CoDi](docs/capturas/04-codigo-qr.png) | ![Comprobante de pago](docs/capturas/05-comprobante.png) | ![Reporte del mes](docs/capturas/06-reporte.png) |
| **Inscripción por QR** | **Agregar personas** | |
| ![Código para apuntarse](docs/capturas/07-inscripcion.png) | ![Agregar una persona](docs/capturas/08-agregar-persona.png) | |

### Vista guiada

La misma app con letra grande, voz y un paso a la vez ([detalle](docs/VISTA-GUIADA.md)).

| Inicio | ¿A quién le cobras? | Quién falta |
| :---: | :---: | :---: |
| ![Inicio en vista guiada](docs/capturas/09-guiada-inicio.png) | ![Elegir a quién cobrar en vista guiada](docs/capturas/10-guiada-cobrar.png) | ![Reporte del mes en vista guiada](docs/capturas/11-guiada-quien-falta.png) |

## Qué hace hoy

| Parte | Estado |
| --- | --- |
| Crear una vaquita (pago único, paguitos o con inscripción abierta por tiempo) | Hecho |
| Varios proyectos por cuenta; archivar (reversible) o borrar un proyecto | Hecho |
| Inscripción pública por enlace o QR; el organizador decide si se muestran los nombres de quienes ya se apuntaron (apagado por defecto) | Hecho |
| Agregar personas a mano, o traerlas de otras vaquitas | Hecho |
| Cobro por código QR de CoDi y aviso de pago firmado de Pey | Hecho y en producción |
| Efectivo: anotarlo y quitarlo con motivo, con historial | Hecho |
| Enlaces de WhatsApp, comprobantes y llaveros NFC | Hecho |
| Reporte mensual y descarga para Excel (con las celdas protegidas contra fórmulas) | Hecho |
| WhatsApp de cada persona oculto salvo los últimos 4 dígitos; «Mostrar» lo revela 30 segundos | Hecho |
| Verificación en dos pasos opcional con app de autenticación | Hecho |
| Cabeceras HTTP de seguridad (HSTS, nosniff, Referrer-Policy, Permissions-Policy) | Hecho |
| Captcha en el registro | Pendiente |
| CSP de bloqueo (hoy no hay política) | Pendiente |
| Recordatorios automáticos, notificaciones y logros | Pendiente (requiere backend) |

## Reportar una vulnerabilidad

Si encuentras un problema de seguridad en la app, avísanos por correo a
[maripily.pc@comunidad.unam.mx](mailto:maripily.pc@comunidad.unam.mx) y danos tiempo de corregirlo antes de publicarlo. Describe
qué encontraste, dónde y cómo reproducirlo, sin incluir datos reales de
otras personas. También está publicado en
[`/.well-known/security.txt`](https://cobratebonito.misspili.com.mx/.well-known/security.txt)
(RFC 9116). El aviso de privacidad está dentro de la app, en
*Más opciones → Aviso de privacidad*.

## Correr en local

```bash
npm install
npm run dev     # y abrir http://localhost:5173/demo/pantallas.html?v=home
npm test
```

La demostración usa datos inventados y no necesita servidor. Cambia `v=` para ver otra pantalla (`projects`, `vaquita`, `qr`, `receipt`, `report`, `reg-qr`, `add-person`, `security`…; la lista completa está en `demo/main.tsx`). La página de presentación vive aparte, en `/demo/`.

Para compilar (`npm run build`) sin un backend desplegado hace falta un `amplify_outputs.json` con `{}` (no se sube al repositorio). `tsc -b` solo marcará los errores esperados de ese archivo.

## Cómo se trabaja

Rama nueva desde `main`, commit, push y pull request. Al fusionar a `main`, Amplify despliega solo (interfaz y backend). Las pruebas de la lógica (`npm test`) cubren montos, cobros, reportes, enlaces y reglas de la vaquita; la lógica pura vive en `src/` y la comparten la app, las funciones y las pruebas.

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md): piezas, datos y reglas del dinero.
- [Ambientes y despliegue](docs/AMBIENTES.md): cómo montar la app en AWS Amplify.
- [Cabeceras HTTP](docs/HEADERS.md): qué cabeceras se envían y cómo comprobarlas.
- [Tokens de sesión](docs/TOKENS.md): dónde se guardan y qué decisión sigue abierta.

## Licencia

[MIT](LICENSE).

Los dos íconos de la cabecera («Escuchar» y «Activar voz») son de [Lucide](https://lucide.dev), también MIT, y no piden atribución. Flaticon respondió 403 al pedir el SVG sin iniciar sesión, así que no se usó. Origen de cada trazo:

- Repetir: [`rotate-ccw`](https://raw.githubusercontent.com/lucide-icons/lucide/main/icons/rotate-ccw.svg)
- Voz: [`speech`](https://raw.githubusercontent.com/lucide-icons/lucide/main/icons/speech.svg)
