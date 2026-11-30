# KipZone Landing

Sitio estático publicado en `kipzone.run` y servido por Cloudflare.

## Embudo de KipZone Pro (`/plan/`)

Lo abre el botón «Quiero mejorar mi marca» de la portada. Una pantalla por paso, con estilo de app de Apple (22 páginas):

1. Portada «Conquista tu ciudad corriendo».
2. Las 13 preguntas de «Mi objetivo» de la app, en el mismo orden y con las mismas opciones: objetivo, nivel, días que corres, minutos por semana, volumen semanal (opcional), tirada más larga (opcional), salidas por semana, días disponibles, día de la salida larga (entre los disponibles), duración (1 a 26 semanas), fecha de inicio, fecha de carrera y marca reciente (con el valor sugerido por nivel de la app).
3. Cuatro pantallas de confianza: el método (con fuentes), tu nivel (Inicio, Base, Método o Más volumen, con las reglas de la app), cómo funciona y prueba social.
4. «Tu plan»: la semana tipo armada con el motor de la app (`plan/engine.js`), con ritmos de umbral y suave.
5. «Guarda tu plan»: crea su cuenta de KipZone con Google o con correo y contraseña. La sesión anónima se convierte en esa cuenta sin cambiar de ID, así sus respuestas quedan en su cuenta; si el correo o el Google ya tenían cuenta, entra con ella. Es la misma cuenta con la que después entra a la app (RevenueCat usa ese mismo ID).
6. Pago o descarga:
   - Con `WEB_PURCHASE_LINK` configurado (al inicio de `plan/plan.js`) y cuenta creada: botón «Activar KipZone Pro» que abre el pago web de RevenueCat con el ID de la cuenta. Al pagar, RevenueCat debe volver a `kipzone.run/plan/?compra=ok`, que muestra «Ya eres KipZone Pro» y los botones de descarga.
   - Sin enlace configurado, o si elige «Prefiero pagar dentro de la app»: pantalla de descarga, y Pro se activa en la app.

Qué se edita al inicio de `plan/plan.js`, sin tocar lo demás:

- `PROOF`: números y testimonios **reales**. Hoy tiene dos reseñas (Coni y Matías, que probaron la app) y ningún número. Si no hubiera ninguno de los dos, la pantalla no se mostraría; con `/plan/?borrador` se ven los huecos que faltan.

Las respuestas se guardan 30 días en el navegador de cada persona (`kipzone-embudo-v2`); en `kipzone.run/plan/?ver=respuestas` se ven las de ese navegador.

### Respuestas en Firebase

Además se copian en Firestore, en `plan_funnel_responses/{uid}` (`plan/firebase-respuestas.js`):

- Cada visitante entra con una sesión **anónima** de Firebase (sin nombre, correo ni teléfono) y tiene un solo documento, que se actualiza a medida que avanza.
- Se guarda: respuestas, último paso, si llegó a la pantalla de descarga (`reachedPaywall`), qué tienda tocó, plataforma (ios/android/desktop), etiquetas `utm_*` del enlace y fechas.
- Solo desde la primera respuesta, con una espera de 1,5 s entre envíos. Si falla, el embudo sigue igual.

Para que funcione hay que hacer, fuera de este repo:

1. Consola de Firebase → Authentication → Método de acceso → activar **Anónimo**.
2. Copiar el bloque de `plan/firestore.plan-funnel.rules.proposed` en `firebase/firestore.rules` del repo `kipzone-app` y publicar las reglas **desde `main`**. Las reglas se probaron en el emulador: 22 casos (escribe solo su documento; no lee ni lista otros; no borra; rechaza campos y valores fuera de lista; una cuenta normal o una sesión anónima no ganan otros permisos).

Las respuestas se ven en la consola de Firebase → Firestore → `plan_funnel_responses`.

`plan/engine.js` calcula los ritmos con las fórmulas de la app (`kipzone-app`: `lib/zona_dorada/race_estimate.dart`). Si cambian allá, hay que cambiarlas aquí. `plan/assets/corredores.webp` viene de la rama `feat/cuestionario-plan-web`.

## Rutas para organizadores

- `/organizadores/`: portada y próximos eventos cargados mediante `publicEventsFeed`.
- `/eventos/detalle/?id=...`: ficha pública de un evento.
- `/eventos/inscripcion/?id=...`: acceso compatible a la inscripción web.
- `/organizadores/perfil/`: inicio de sesión y listado de eventos propios.
- `/organizadores/crear/`: creación de eventos en `run_events`.
- `/organizadores/editar/?id=...`: edición del documento original del evento.

Las páginas privadas usan Firebase Authentication y las reglas de Firestore para validar al propietario. La edición nunca reemplaza `ownerUid`, `creatorUid`, `uid`, `userRef`, participantes ni datos territoriales.

## Comprobaciones antes de publicar

```bash
node --check organizadores/firebase-client.js
node --check organizadores/firebase-events.js
node --check organizadores/perfil/dashboard.js
node --check organizadores/crear/create.js
node --check organizadores/editar/edit.js
node --check eventos/detalle/event-detail.js
node --check plan/engine.js
node --check plan/plan.js
git diff --check
```
