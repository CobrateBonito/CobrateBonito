# Cóbrate bonito

Vaquitas y cobros entre amigos, familia y grupos. Se junta el dinero de un gasto compartido, cada quien paga desde un enlace de WhatsApp con CoDi (a través de Pey) y recibe un comprobante para compartir.

La idea: **las finanzas pueden ser serias sin que la experiencia tenga que ser aburrida.** Neo brutalismo, caricatura y humor ligero, con los montos, fechas y estados siempre por delante.

## Qué hace hoy

| Parte | Estado |
| --- | --- |
| Crear una vaquita (pago único o tanda) | Hecho |
| Unirse desde un enlace público | Hecho |
| Cobro por código QR de CoDi y aviso de pago de Pey | Hecho en el código; falta probarlo en un despliegue propio |
| Aviso de pago y comprobante con el diseño nuevo | Hecho |
| Dashboard y detalle de vaquita según el brief | Pendiente |
| Recordatorios automáticos, notificaciones y logros | Pendiente (requiere backend) |

El brief de diseño marca el orden: aviso de pago, comprobante, dashboard, detalle y recordatorio.

## Correr en local

```bash
npm install
npm run dev     # y abrir http://localhost:5173/demo/index.html?v=home
npm test
```

La demostración usa datos inventados y no necesita servidor. Para compilar sin un backend desplegado hace falta un `amplify_outputs.json` con `{}` (no se sube al repositorio).

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md): piezas, datos y reglas del dinero.
- [Ambientes y despliegue](docs/AMBIENTES.md): cómo montar la app en AWS Amplify.

## Licencia

[MIT](LICENSE).
