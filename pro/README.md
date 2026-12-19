# pro.kipzone.run

Sitio de **KipZone Pro**, la suscripción que se cobra con Paddle (vía RevenueCat).
Es el dominio que se envía a Paddle en *Website approval*: solo muestra la app,
KipZone Pro, sus precios, el plan/pago y las páginas legales. No tiene
organizadores, eventos, boletos ni canjes; eso sigue en `kipzone.run`.

`public/` es una copia de la portada y de estas páginas de `kipzone.run`:
`/precios/`, `/suscripcion-web/`, `/terms/`, `/privacy/`, `/reembolsos/`,
`/delete-account/` y `/plan/`. Si cambias una de ellas en la raíz del repo,
cópiala también aquí. El sitio principal no publica esta carpeta (`.assetsignore`).

Diferencias con la portada de `kipzone.run`:

- Sin el botón **Organizadores** ni **Encontrar eventos**; se agrega **Precios** al menú.
- Vocabulario: «captura» en vez de «roba», «tribu» en vez de «pandilla»,
  «Runner de la calle» en vez de «Soldado de la calle», «te la gane» en vez de «te la quite».
- El botón del plan dice «Crear mi plan» y muestra el precio, porque la compra en la
  web no trae prueba gratis (ver `/precios/`).
- `plan/plan.js` vuelve a `pro.kipzone.run/plan/?compra=ok` y usa `plan/firebase-config.js`.

## Publicar

En Cloudflare: Workers & Pages → Create → Import a repository → este repo, con
**Root directory** `pro`. `wrangler.jsonc` crea el dominio `pro.kipzone.run`.

Antes de enviarlo a Paddle:

1. Firebase → Authentication → Settings → Authorized domains: agregar `pro.kipzone.run`.
2. RevenueCat → Web Purchase Link: URL de retorno `https://pro.kipzone.run/plan/?compra=ok`.
3. Paddle → Settings → Website approval: enviar `pro.kipzone.run`.
