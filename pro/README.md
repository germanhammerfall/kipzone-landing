# pro.kipzone.run

Sitio de **KipZone Pro**, la suscripción que se cobra con Paddle (vía RevenueCat).
Es el dominio que se envía a Paddle en *Website approval*: solo muestra la app,
KipZone Pro, sus precios, el plan/pago y las páginas legales. No tiene
organizadores, eventos, boletos ni canjes; eso sigue en `kipzone.run`.

La portada (`public/index.html` + `public/pro.css`) es propia de este sitio y
**no** es copia de `kipzone.run`: solo presenta el plan de entrenamiento de
KipZone Pro (cómo funciona, qué incluye, precio, preguntas frecuentes), con
capturas reales de la app en `public/assets/app/`. No muestra territorios,
rankings, arenas, Social Runs ni el arte «Street Run», porque Paddle revisa
este dominio y rechazó la versión que los mostraba (2026-12-19).

Las demás páginas sí son copia de `kipzone.run`: `/precios/`, `/suscripcion-web/`,
`/terms/`, `/privacy/`, `/reembolsos/`, `/delete-account/` y `/plan/`. Si cambias
una de ellas en la raíz del repo, cópiala también aquí. El sitio principal no
publica esta carpeta (`.assetsignore`).

- `plan/plan.js` dice «KipZone Pro» y «Mi entrenamiento» (no «Coaching»), vuelve
  a `pro.kipzone.run/plan/?compra=ok` y usa `plan/firebase-config.js`.

## Publicar

En Cloudflare: Workers & Pages → Create → Import a repository → este repo, con
**Root directory** `pro`. `wrangler.jsonc` crea el dominio `pro.kipzone.run`.

Antes de enviarlo a Paddle:

1. Firebase → Authentication → Settings → Authorized domains: agregar `pro.kipzone.run`.
2. RevenueCat → Web Purchase Link: URL de retorno `https://pro.kipzone.run/plan/?compra=ok`.
3. Paddle → Settings → Website approval: enviar `pro.kipzone.run`.
