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

- **Sin `Content-Security-Policy`.** Hoy no hay ninguna política CSP: ni de bloqueo ni en modo
  solo-reporte (sin un servidor que reciba los reportes, `Report-Only` solo escribiría en la
  consola). Queda pendiente decidirla, probarla en el navegador y publicarla como cabecera aquí.
- **Sin `X-Frame-Options`.** El documento pide `frame-ancestors 'none'` (CSP), que es el mecanismo
  moderno y llegará con la CSP. Mientras no exista, la app no tiene protección contra framing por
  cabecera. Es una limitación conocida, no un olvido.

## Verificación tras el despliegue

Las cabeceras solo surten efecto cuando Amplify despliega este archivo; no se
pueden comprobar en local sin desplegar. Tras el despliegue en `main`:

```bash
curl -I https://<dominio>/
# Debe mostrar las cuatro cabeceras de arriba.
```
