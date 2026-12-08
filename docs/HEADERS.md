# Cabeceras HTTP de seguridad — Cóbrate bonito (Sprint 1)

Mínimo del §12 "Cabeceras" del documento de producto (`C_brate_bonito.md`).

## Dónde viven

En `customHttp.yml` (raíz del repo), **no** en `amplify.yml` y **no** solo en consola.

| Mecanismo | Estado para este repo |
|---|---|
| `customHttp.yml` en la raíz del repo | ✅ Usado. Es el mecanismo por archivo que Amplify Hosting recomienda. Se aplica en cada despliegue y prevalece sobre lo configurado en consola. |
| Consola de Amplify (Hosting → Custom headers) | ✅ Alternativa válida, pero queda fuera del repo y no se versiona. Si alguien edita ahí, `customHttp.yml` lo sobrescribe al desplegar. |
| `customHeaders` dentro de `amplify.yml` | ❌ Mecanismo antiguo. La guía oficial de Amplify Hosting dice: *"We highly recommend migrating custom headers specified in this way out of the buildspec and the `amplify.yml` file"*. Por eso `amplify.yml` queda intacto. |
| Cabeceras desde el framework (p. ej. `next.config.js`) | ❌ No aplica: esta app es una SPA de Vite/React, no Next.js/Nuxt/Astro/SvelteKit. La página nueva de docs de AWS ("Set response headers", reescrita el 2026-12-02) describe el hosting nuevo de Amplify, no el Amplify Hosting clásico que usa este repo (despliegue Git con `amplify.yml` + backend Gen 2). |

Fuentes: guía oficial "Setting custom headers" de AWS Amplify Hosting
(`customHttp.yml` en la raíz del proyecto o consola; formato `customHeaders` con
`pattern`/`key`/`value`) y "Custom header YAML reference" (mismo formato).
El patrón `'**'` aplica las cabeceras a todas las rutas, como en el ejemplo de
cabeceras de seguridad de la propia guía.

## Cabeceras aplicadas (valores exactos del documento)

```http
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

## Lo que NO hay (a propósito)

- **Sin cabecera `Content-Security-Policy` de bloqueo.** El documento exige
  validar la política con `Report-Only` antes de bloquear. En este sprint la CSP
  solo existe como `<meta http-equiv="Content-Security-Policy-Report-Only">` en
  `index.html`. Cuando los reportes confirmen que no hay violaciones, se añadirá
  aquí la cabecera `Content-Security-Policy` con la misma política y se retirará
  el meta.
- **Sin `X-Frame-Options`.** El documento pide `frame-ancestors 'none'` (CSP),
  que es el mecanismo moderno y llegará con la cabecera CSP de bloqueo. Ojo: los
  navegadores ignoran `frame-ancestors` cuando la CSP viene en un `<meta>`, así
  que mientras la CSP sea solo meta, la app no tiene protección de framing por
  cabecera. Es una limitación conocida de este sprint, no un olvido.

## Verificación tras el despliegue

Las cabeceras solo surten efecto cuando Amplify despliega este archivo; no se
pueden comprobar en local sin desplegar. Tras el despliegue en `main`:

```bash
curl -I https://<dominio>/
# Debe mostrar las cuatro cabeceras de arriba.
```

También conviene abrir la app en el navegador con DevTools → Consola y revisar
que la CSP Report-Only no reporte violaciones en el flujo normal (inicio de
sesión, crear vaquita, inscripción pública, generar QR, compartir por WhatsApp).
Si aparecen violaciones, se ajusta la política del meta antes de promoverla a
bloqueo.


> Nota: la política CSP en modo solo-reporte (meta en `index.html`) que describe este documento **no se incluyó** en este cambio: sin un servidor que reciba reportes solo escribiría en la consola. Queda para cuando se decida promoverla a cabecera de bloqueo.
