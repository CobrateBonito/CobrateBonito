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
- Aplicar los overrides de backend de la sección siguiente
  (`PreventUserExistenceErrors` y vigencias explícitas) y aportar la
  evidencia indicada ahí.
- Personalizar la recuperación en el Authenticator (mensaje genérico y
  reenvío con contador del §6); ver «Recuperación de contraseña: pendiente
  de interfaz» abajo.
- Rate limiting en inicio de sesión, recuperación y códigos (tarea del
  Sprint 3 fuera de los puntos 1 y 4): sigue pendiente.

## Actualización Sprint 3 (2026-12-07)

### Política de tokens adoptada

Valores que pide el doc §12, definidos como política de la app. Hoy son los
valores por defecto de Cognito; no se fijaron en código en este sprint porque
`defineAuth` no expone expiración de tokens y el override vive en
`amplify/backend.ts` (fuera del alcance de este cambio; ver «Pendiente de
backend» abajo). La política es la misma con o sin ese override: los valores
no cambian, solo quedan fijados explícitamente.

- Access token: 60 minutos.
- ID token: 60 minutos.
- Refresh token: 30 días.

Revocación (verificado contra la documentación de Amplify, no contra un
despliegue): `signOut({ global: true })` revoca los refresh tokens de todas
las sesiones del usuario. Los access e ID tokens ya emitidos siguen válidos
hasta que caduquen, como mucho una hora. No hay revocación de un access token
ya emitido.

Cambio de contraseña (nuevo en este sprint, `src/Security.tsx`):
`updatePassword` cambia la contraseña y después se llama a
`signOut({ global: true })`, así que cambiar la contraseña cierra todas las
sesiones, incluida la actual, y la persona vuelve a entrar con la contraseña
nueva. Amplify no expone cómo revocar solo las demás sesiones desde el
cliente; el cierre global es la única revocación disponible. Si el cierre
falla después de cambiar la contraseña, la app avisa y la persona puede
cerrar sesión a mano con «Cerrar sesión en todos los dispositivos», en la
misma pantalla.

### Overrides en `amplify/backend.ts` (aplicados en el Sprint 3)

Nada de esto se puede fijar en `amplify/auth/resource.ts`: `defineAuth` no
expone `PreventUserExistenceErrors`, expiración de tokens ni política de
contraseña. Todo va como override CDK sobre el cliente del user pool, en
`amplify/backend.ts`, junto al resto de overrides del archivo (ver la
documentación de Amplify, «Modify Amplify-generated Cognito resources with
CDK»). Código aplicado, después de `defineBackend` (verificar tras el
despliegue con `describe-user-pool-client`, que debe mostrar `ENABLED` y las
vigencias 60/60/30):

```ts
const { cfnUserPool, cfnUserPoolClient } = backend.auth.resources.cfnResources;
// Anti-enumeración (§6): con LEGACY, la recuperación devuelve
// UserNotFoundException cuando el correo no existe; con ENABLED devuelve
// la misma respuesta simulada que para una cuenta real.
cfnUserPoolClient.preventUserExistenceErrors = 'ENABLED';
// Política de tokens (§12), valores por defecto de Cognito fijados en código.
cfnUserPoolClient.accessTokenValidity = 60;
cfnUserPoolClient.idTokenValidity = 60;
cfnUserPoolClient.refreshTokenValidity = 30;
cfnUserPoolClient.tokenValidityUnits = { accessToken: 'minutes', idToken: 'minutes', refreshToken: 'days' };
// Política de contraseña (§5) fijada en código; hoy es el valor por defecto
// de Cognito y la app ya la refleja en la pantalla de cambio de contraseña.
cfnUserPool.policies = {
  passwordPolicy: {
    minimumLength: 8,
    requireLowercase: true,
    requireNumbers: true,
    requireSymbols: true,
    requireUppercase: true,
  },
};
```

Si el equipo prefiere no tocar `backend.ts`, la alternativa es la consola de
Cognito (User pool → App clients → el cliente de la app → Edit): poner
«Prevent user existence errors» en Enabled y las vigencias en 60 minutos /
60 minutos / 30 días. O por CLI, con los IDs reales del despliegue:

```sh
aws cognito-idp describe-user-pool-client --user-pool-id <USER_POOL_ID> --client-id <CLIENT_ID>
aws cognito-idp update-user-pool-client --user-pool-id <USER_POOL_ID> --client-id <CLIENT_ID> \
  --prevent-user-existence-errors ENABLED \
  --access-token-validity 60 --id-token-validity 60 --refresh-token-validity 30 \
  --token-validity-units AccessToken=minutes,IdToken=minutes,RefreshToken=days
```

Evidencia que debe aportar el equipo al aplicar el cambio: la salida de
`describe-user-pool-client` mostrando `"PreventUserExistenceErrors": "ENABLED"`
y las tres vigencias, o la captura de la consola con esos valores. Sin esa
evidencia, la recuperación anti-enumeración del §6 no está confirmada: con
LEGACY el Authenticator distingue una cuenta inexistente.

### Recuperación de contraseña: pendiente de interfaz

El flujo de recuperación sigue siendo el Authenticator por defecto
(`src/main.tsx` no se tocó en este sprint). Faltan dos piezas del §6:

- El mensaje genérico posterior al envío, siempre igual exista o no la
  cuenta: «Si existe una cuenta con ese correo, recibirás instrucciones para
  continuar».
- El botón de reenvío deshabilitado temporalmente con contador visible.

Ponerlas exige componentes propios de `ForgotPassword` y
`ConfirmResetPassword` en el Authenticator (reescribir esos dos pasos con
sus formularios, validación, errores y accesibilidad), no un ajuste de
textos: los slots `Header`/`Footer` no aparecen después del envío y
`formFields` no cubre el mensaje posterior ni el contador. Además el mensaje
genérico solo es verdad cuando `PreventUserExistenceErrors` está en ENABLED
(ver arriba). Queda como pendiente documentado, no como código a medias.

### Decisión pendiente: almacenamiento de tokens (BFF)

Sin cambio desde el Sprint 1 (ver «Decisión» arriba): sigue pendiente decidir
entre mantener `localStorage` + CSP estricta, cambiar el almacenamiento web o
pasar a cookies `HttpOnly` mediante BFF. Este sprint no decide el BFF.

## Verificación extra al guardar o eliminar una cuenta (step-up)

Antes de guardar o cambiar la cuenta que recibe el dinero, y antes de eliminarla, la app pide un código de 6 números que Cognito manda al correo de la cuenta y que el propio Cognito comprueba (`sendUserAttributeVerificationCode` + `confirmUserAttribute`). Vale 10 minutos, vive solo en memoria y, sin él, la acción no se ejecuta.

- **Es un código al correo, no el de la app de autenticación.** Amplify v6 no permite re-verificar TOTP fuera del inicio de sesión. Un paso futuro sería comprobarlo desde una función del backend con `VerifySoftwareToken`.
- **Por qué solo estas acciones:** cambiar la CLABE es lo que podría desviar el dinero. Enviar la cuenta a revisión no lleva código porque ocurre de inmediato al registrarla. El resto (cobrar, crear vaquitas, códigos) no lo pide: el correo por defecto de Cognito tiene un tope diario compartido con los códigos de registro y recuperación.
- **Pendiente:** si algún día se quiere ampliar, el candidato más claro es dar de baja a una persona.
