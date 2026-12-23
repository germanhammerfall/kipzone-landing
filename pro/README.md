# pro.kipzone.run

Sitio de **KipZone Pro**, la suscripción que se cobra con Polar (polar.sh). Polar
aprobó la cuenta con este dominio el 2026-12-21 (Paddle lo había rechazado). Este sitio solo muestra la app,
KipZone Pro, sus precios, el plan/pago y las páginas legales. No tiene
organizadores, eventos, boletos ni canjes; eso sigue en `kipzone.run`.

La portada (`public/index.html` + `public/pro.css`) es propia de este sitio y
**no** es copia de `kipzone.run`: solo presenta el plan de entrenamiento de
KipZone Pro (cómo funciona, qué incluye, precio, preguntas frecuentes), con
capturas reales de la app en `public/assets/app/`. No muestra territorios,
rankings, arenas, Social Runs ni el arte «Street Run», porque Paddle revisa
este dominio y rechazó la versión que los mostraba (2026-12-19).

Las demás páginas sí son copia de `kipzone.run`: `/precios/`, `/suscripcion-web/`,
`/terms/`, `/privacy/`, `/reembolsos/`, `/delete-account/`. Si cambias
una de ellas en la raíz del repo, cópiala también aquí. El sitio principal no
publica esta carpeta (`.assetsignore`).

- El embudo se mantiene en `pro/public/plan/`. La ruta principal `/plan/` redirige a PRO salvo para consultar respuestas locales antiguas. No sobrescribir el embudo con la copia antigua.
- `plan/plan.js` dice «KipZone Pro» y «Mi entrenamiento» (no «Coaching»), vuelve
  a `pro.kipzone.run/plan/?compra=ok` y usa `plan/firebase-config.js`.

- Dentro de Instagram, Facebook o TikTok la cuenta se crea solo con el correo
  (`quick` en `plan/firebase-respuestas.js`) y Firebase envía el correo de
  restablecer contraseña para que la persona cree la suya.
- Ahí «Continuar con Apple» y «Continuar con Google» van y vuelven por la página
  de cada uno (`startAccess` en `plan/plan.js`). Están ocultos: se ven con
  `/plan/?google=1` hasta poner `ACCESO_EN_INSTAGRAM = true`. `worker.js` solo
  recibe la vuelta de Apple en `/plan/apple/`.

## Publicar

En Cloudflare: Workers & Pages → Create → Import a repository → este repo, con
**Root directory** `pro`. `wrangler.jsonc` crea el dominio `pro.kipzone.run`.

Cobro web con Polar:

1. Firebase → Authentication → Settings → Authorized domains: agregar `pro.kipzone.run`.
2. Polar → Catalog → Checkout Links: Success URL `https://pro.kipzone.run/plan/?compra=ok`.
3. Poner el link de Polar en `WEB_PURCHASE_LINK` de `public/plan/plan.js`, terminado en
   `?reference_id={uid}`.
4. Polar → Settings → Webhooks: apuntar a la función `polarWebhook` (repo kipzone-app),
   que activa «Kipzone Pro» en RevenueCat para el UID que llega en `reference_id`.

## Pendiente

- Códigos de referido en la bienvenida del club. Definir validación y beneficios antes de habilitarlos.
