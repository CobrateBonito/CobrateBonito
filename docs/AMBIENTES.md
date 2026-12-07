# Ambientes: desarrollo, QA y producción

## La idea en una frase

Un ambiente es **otra copia completa y separada** (su propia dirección web, sus propios usuarios y su propia base de datos) para poder probar sin riesgo de romper ni ensuciar la real.

| Ambiente | Rama de Git | Para qué sirve | Quién lo usa | Datos |
|---|---|---|---|---|
| **Desarrollo** | `dev` | Probar rápido una función nueva, aunque falle | Quien programa | De mentira; se pueden borrar |
| **QA** (pruebas) | `qa` | Revisar con calma que lo nuevo funciona **antes** de publicarlo | Quien prueba (tú, con un celular) | De mentira, parecidos a los reales |
| **Producción** | `main` | La app real | Las personas | Reales. **No se toca para probar** |

La regla de oro: **los cambios solo avanzan en un sentido** y cada paso es una prueba.

```
rama de trabajo ──▶ dev ──▶ qa ──▶ main
 (feature/lo-nuevo)  prueba   prueba   los usan
                     rápida   a fondo  de verdad
```

## Cómo funciona (por qué no hay que construir nada raro)

La app está en **AWS Amplify Gen 2**, que ya trae esto resuelto: **cada rama de Git que conectas a Amplify recibe su propio "backend" completo** (acceso con Cognito, datos en DynamoDB, las cuatro funciones, el almacén de fotos). El archivo `amplify.yml` ya lo dice:

```
npx ampx pipeline-deploy --branch $AWS_BRANCH --app-id $AWS_APP_ID
```

`$AWS_BRANCH` es el nombre de la rama que se está desplegando. Si es `main`, actualiza producción; si es `dev`, crea/actualiza **otro** backend distinto. Es decir: **no hay que cambiar la forma de desplegar; solo conectar las ramas.** Amplify le da a cada una su dirección:

- producción: `https://main.<appId>.amplifyapp.com`
- desarrollo: `https://dev.<appId>.amplifyapp.com`
- QA: `https://qa.<appId>.amplifyapp.com`

Qué quedó **separado** entre ambientes: usuarios que inician sesión, personas, cobros, fotos, funciones y sus direcciones públicas.
Qué **se comparte** (cuidado): la configuración de la app en la consola de Amplify, como las reglas de reenvío y, si no se separan, los secretos de Pey.

## Lo que hay que hacer en la consola de AWS (una sola vez)

Primero: Amplify → **Create new app** → GitHub → este repositorio → rama a publicar. Es una app nueva, con su propio `appId`, usuarios y datos. `amplify.yml` ya trae los comandos. Antes del primer despliegue hay que crear los secretos del paso 1.

**Paso 0 – Las ramas.** `dev` y `qa` deben existir en GitHub (nacen de `main`). Con ellas ya creadas:

**Paso 1 – Secretos, ANTES de conectar la rama (el paso más importante).** Amplify → la app → **Hosting → Secret management → Manage secrets**. Un secreto puede ser de **una rama** o de **todas las ramas**, y una rama sin valor propio **hereda el de todas las ramas**.

- **Revisa primero el alcance de `PEY_API_KEY` y `PEY_WEBHOOK_SECRET`.** Si hoy están como *All branches*, dev y qa **heredarían la llave real de Pey y podrían cobrar dinero de verdad**, y además el despliegue no fallaría ni avisaría. En ese caso: deja el valor real solo para la rama `main`, y crea valores propios para `dev` y `qa` **antes** de conectarlas.
- **dev y qa:** un texto cualquiera, por ejemplo `sin-pey`. La app funciona entera menos pedir cobros por CoDi (muestra el error claro de siempre). Así **es imposible mover dinero** desde ahí. (Si el secreto no existiera para la rama, entonces sí falla el primer despliegue.)
- **Pey no tiene entorno de pruebas aparte** (ver `docs/ARQUITECTURA.md`): cualquier llave real, aunque se use con la CLABE de prueba, sale de la **misma cuenta de Pey de producción** y mueve dinero real que CoDi no deshace. Por eso lo recomendado es dejar qa también sin Pey real.

**Secreto `ALLOWED_CLABES` (en cada rama, ANTES de desplegar).** Qué CLABEs se pueden registrar: una lista separada por comas (solo esas), o `*` para registro abierto (cualquier CLABE válida, con su dígito verificador correcto, que su dueño dé de alta). En `dev` y `qa`, la de prueba que publica Pey o un texto como `sin-cuentas`. Si falta, el despliegue falla.

**Paso 2 – Conectar la rama.** Amplify → la app → **Hosting → Branches → Add branch** (o *Connect branch*) → elegir `dev` → *Save and deploy*. Repetir con `qa`. Tardan ~10 minutos cada una. Al terminar, cada rama muestra su dirección.

**Paso 3 – Protegerlas.** **Hosting → Access control**: poner usuario y contraseña a `dev` y `qa` (que no las vea cualquiera, y que Google no las indexe). Ojo: la página pública de inscripción por QR (`/?i=`) también pedirá esa contraseña a quien pruebe desde otro celular; las funciones públicas (webhook, enlaces de compartir) no se ven afectadas.

**Paso 4 – Usuarios.** Cada ambiente empieza **vacío**. El registro es abierto: cada persona crea su cuenta con correo y contraseña y la confirma con un código que llega por correo (Cognito con su envío de correo predeterminado manda hasta 50 al día; si crece, conviene conectar Amazon SES). También se puede crear un usuario a mano en la consola de Cognito. Las cuentas de producción no existen en `dev` ni `qa`.

**Paso 5 – Pey en qa (opcional, no recomendado todavía).** Antes de hacer nada, **confirma con Pey que una cuenta admite varios webhooks**: si solo admite una URL, registrar la de qa **reemplaza la de producción** y `main` deja de recibir los avisos de pago. Si admite varios, registra la URL de ese ambiente (sale en su `amplify_outputs.json` como `custom.peyWebhookUrl`), guarda el `whsec_…` nuevo en el secreto de la rama qa y haz *Redeploy this version*. Mientras no esté confirmado, deja qa con el valor de mentira.

**Recomendado en GitHub** (Settings → Branches): proteger `main` para que solo reciba cambios por *pull request* con el CI en verde.

## Cómo se trabaja a diario

1. Crear una rama de trabajo desde `dev`: `git checkout dev && git checkout -b feature/lo-nuevo`.
2. Abrir *pull request* hacia `dev`. Con el CI en verde, mezclar. En ~10 min se ve en la dirección de dev.
3. Cuando esté bien, *pull request* de `dev` a `qa`. Probar en un celular, de principio a fin (inscripción por QR, cobro, comprobante, baja).
4. Si QA pasa, *pull request* de `qa` a `main`. Producción se actualiza sola.
5. Si algo sale mal en producción: en Amplify → rama `main` → versión anterior → **Redeploy this version**.

## Qué no cubre esto (para que no haya sorpresas)

- **Los datos no se copian** de producción a dev/qa, a propósito (hay teléfonos y CLABEs reales).
- **Una migración de datos** nueva se prueba primero en dev/qa; los datos de ahí son de mentira, así que es seguro experimentar.
- **Costo:** cada ambiente agrega Lambda, DynamoDB y Cognito, que cobran por uso; sin tráfico el costo es casi cero. El aviso de presupuesto mensual de la cuenta sigue cubriendo todo.
- **Dominio propio** para dev/qa: no está configurado; usan `*.amplifyapp.com`. Si algún día lo agregas (por ejemplo `dev.tu-dominio`), pon esa dirección en la variable de entorno `CORS_EXTRA_ORIGINS` de esa rama (Hosting → Environment variables) y vuelve a desplegar, o la inscripción por QR fallará por CORS.
