# Pruebas manuales de autenticación y autorización

Casos que necesitan el backend desplegado (y, para algunos, dos usuarios reales), por eso no son pruebas automáticas. Vienen de la propuesta del Sprint 3. Para correrlos: despliega, crea dos usuarios A y B en Cognito y entra con cada uno.

## Recuperación de contraseña (Auth-03)

- **usuario existente: recibe el código y puede continuar al paso 2.** QA: pedir el código con un correo real; llega el correo y la pantalla avanza a «Escribe el código de verificación».
- **usuario inexistente (example.invalid): mismo mensaje genérico, sin revelar que no existe.** QA: pedir el código con un correo que no existe. El mensaje posterior debe ser exactamente el mismo que para una cuenta real: «Si existe una cuenta con ese correo, recibirás instrucciones para continuar». Sin esa igualdad, la enumeración sigue abierta. Requisito previo: PreventUserExistenceErrors en ENABLED (ver docs/TOKENS.md); con LEGACY Cognito devuelve UserNotFoundException.
- **código incorrecto: mensaje claro sin revelar información interna.** QA: confirmar con un código distinto al enviado; el error no debe decir si el código existe, a quién pertenece ni cuánto falta para caducar.
- **código expirado: mensaje claro sin revelar información interna.** QA: confirmar con un código ya caducado; mismo trato que el código incorrecto, sin detalles internos.
- **reenvío: Cognito limita los reenvíos.** QA: pulsar «Reenviar código» varias veces seguidas; a partir del límite aparece «Espera unos minutos antes de pedir otro código».
- **rate limiting: varios intentos seguidos quedan limitados.** QA: pedir códigos repetidamente para el mismo correo; a partir del límite el backend responde con error de límite, sin distinguir si la cuenta existe. El rate limiting es tarea del Sprint 3 fuera de los puntos 1 y 4: sigue pendiente.

## Sesión (Auth-04)

- **logout: cerrar sesión borra la sesión local.** QA: entrar, salir con «Salir» y comprobar que la app vuelve al acceso y que no queda sesión activa (fetchAuthSession falla).
- **refresh tras logout: el refresh token ya no sirve.** QA: tras un cierre global, intentar renovar la sesión con el refresh token anterior debe fallar (revocado por el cierre global).
- **access token expirado: la app lo renueva o pide entrar de nuevo.** QA: con el access token caducado (60 min por la política de docs/TOKENS.md), la siguiente llamada renueva con el refresh token si sigue válido, o lleva al acceso si también caducó.
- **dos sesiones concurrentes: ambas funcionan hasta que una cierra en global.** QA: entrar en dos navegadores/dispositivos; las dos sesiones sirven. Cerrar en global desde una: la otra pierde el refresh (su siguiente renovación falla) y su access token deja de servir como mucho una hora después, al caducar.
- **cambio de contraseña con sesión paralela: la otra sesión se revoca.** QA: con dos sesiones abiertas, cambiar la contraseña desde una (Seguridad → Cambiar contraseña). La sesión que cambió cierra y vuelve al acceso; la sesión paralela pierde el refresh (revocado) y su access token deja de servir como mucho una hora después. La contraseña anterior ya no entra.

## Autorización A/B (Auth-05)

- **Auth-05 <modelo>: user A cannot get, list, create, update or delete B's rows.** Setup: A and B each own one row of this model (created signed in as themselves). As A: get(B row) -> null / error; list() -> no B row; create(row with owner = B sub) -> the stored owner is A, never B; update(B row) -> error; delete(B row) -> error. As B: the same row is fully visible, to prove the row exists and the difference is authorization, not absence.
- **Auth-05 owner sent by the client is ignored.** As A, create a Person with owner set to B's sub (and a Charge with owner = B's sub). Read the stored rows back: owner must be A's sub in both. AppSync derives the owner from the token; a client-sent owner must never win.
- **Auth-05 secondary indexes do not leak across owners.** listProjectByToken with B's project token, as A -> no rows. Person tel index queried with B's telephone, as A -> no rows. Charge transactionId index queried with B's transactionId, as A -> no rows. Same three queries as B -> the rows, to prove they exist.
- **Auth-05 peyAction refuses someone else rows.** As A, call peyAction on B's rows and expect the generic "not found" error in every case: requestCodi, requestQr, checkCharge and refreshAccount on B's Charge; registerAccount and refreshAccount on B's Account. No Pey call happens: the handler refuses before reaching Pey. The error must not say whose the row is.
- **Auth-05 peyAction rate limit answers generic after the budget is spent.** As A, call peyAction checkClabe 20 times (limit: 20/h per owner, docs/RATE-LIMITS.md). The 21st call must fail with the generic message "Demasiados intentos. Inténtalo más tarde." and nothing about which limit or how many attempts are left. checkClabe never calls Pey, so this test costs nothing.
- **Auth-05 a revoked GROUP link answers like a dead link.** As the owner, set Share.revokedAt to now on a GROUP share (no UI yet: data client or AppSync console). Open the group page anonymously: it must answer the expired-link page, exactly like an expired link, and list no names.
- **Auth-05 the public share page stops answering after its budget.** GET the same share link 200 times anonymously (limit: 200/h per link, docs/RATE-LIMITS.md). The 201st answer must be the expired-link page. Count link previews too: WhatsApp fetches the page and the image when the link is shared.

Modelos para el caso A/B: Account, Person, Project, Share, Charge.
