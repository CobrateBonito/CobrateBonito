# Almacenamiento de tokens de autenticación

Hallazgo del Sprint 1 (2026-12-07). Fuente de verdad: doc de producto §12
"Tokens" y "Datos bancarios". Verificado solo por lectura de código; nada de
esto se ejecutó.

## Dónde se guardan hoy

Los tokens de autenticación (ID, acceso y refresco de Cognito) los guarda la
librería Amplify en el **almacenamiento web del navegador**, con su
configuración por defecto:

- `src/main.tsx` llama a `Amplify.configure(outputs)` sin opciones de
  librería: no hay `storage`, `tokenProvider` ni `libraryOptions` en ningún
  archivo de `src/` ni de `amplify/`. No existe ninguna configuración propia
  de almacenamiento de tokens.
- `amplify/auth/resource.ts` es solo `defineAuth({ loginWith: { email: true } })`;
  no define expiración, revocación ni almacenamiento.
- La documentación de Amplify Gen 2 ("Tokens and credentials") dice que el
  almacenamiento por defecto es `localStorage` y que los tokens persisten
  entre sesiones y pestañas del navegador. (No hay `node_modules` en este
  clon, así que el valor por defecto se confirmó contra la documentación de
  la librería, no contra el código instalado.)
- `amplify_outputs.json` no está en el clon (se genera al desplegar), por lo
  que su contenido no se pudo revisar; el almacenamiento es una opción de
  código, no parte de ese archivo, así que esto no cambia el hallazgo.

Consecuencia: cualquier JavaScript que corra en el origen de la app puede
leer los tokens desde `localStorage`. La mitigación que pide el doc §12 para
este caso (CSP estricta) llega en este mismo sprint: CSP en modo
`Report-Only` como meta en `index.html` y cabeceras de seguridad en
`customHttp.yml` (ver `docs/HEADERS.md`). La CSP de bloqueo, que es la que
realmente limita ese riesgo, queda pendiente de validar con Report-Only.

## Qué NO son tokens de autenticación

- `src/links.ts` y `src/groupLink.ts`: los "token" de los enlaces para
  compartir son códigos aleatorios guardados en la tabla `Share`. Son el
  secreto del enlace, no credenciales de sesión. Van en la URL por diseño.
- `localStorage` en `src/App.tsx` (`cb-manual-checks`): solo un contador de
  cuántas veces se tocó "Consultar estado" en cada cuenta.
- `localStorage` en `src/vaquitaScreen.tsx` (`cobrate:me`): nombre y teléfono
  que la persona escribió al apuntarse, para prellenar el formulario.
- No hay `sessionStorage` ni cookies en `src/` ni en `amplify/`.
- No se encontró ningún token de autenticación en URLs, logs ni analytics:
  el handler de Pey (`amplify/functions/pey/handler.ts`) registra solo la
  longitud de la llave (`keyLength`), nunca su valor.

## Decisión: sin cambio de código en este sprint

No se corrigió el almacenamiento porque ninguna opción pequeña y segura
resuelve lo que pide el doc §12:

1. **Mantener `localStorage` + CSP estricta** (lo que el doc pide si se usa
   almacenamiento web). La CSP es trabajo de `index.html` / hosting, fuera
   de este cambio; queda pendiente.
2. **Cambiar a `sessionStorage` o `CookieStorage`** mediante opciones de
   Amplify. Sigue siendo almacenamiento web legible por JavaScript (las
   cookies las pone JavaScript, no son `HttpOnly`), así que no cumple la
   preferencia del doc; además cambia la persistencia de la sesión y es una
   decisión de producto, no un arreglo silencioso.
3. **Cookies `HttpOnly; Secure; SameSite` mediante BFF** (lo que el doc
   prefiere cuando sea viable). Requiere una capa de backend nueva: fuera
   del alcance de este sprint.

## Pendiente

- Decidir entre las tres opciones con la usuaria / el equipo.
- Si se queda almacenamiento web, desplegar la CSP estricta del doc §12
  (con `Report-Only` antes de bloquear) y validar los encabezados en el
  despliegue.
- Confirmar en el despliegue real que las claves de Cognito en
  `localStorage` son las únicas credenciales persistentes (no se pudo
  verificar sin ejecutar la app).
