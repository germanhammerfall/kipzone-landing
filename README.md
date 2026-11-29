# KipZone Landing

Sitio estático publicado en `kipzone.run` y servido por Cloudflare.

## Embudo de KipZone Pro (`/plan/`)

Una pregunta por pantalla, con estilo de app de Apple:

1. Portada «Conquista tu ciudad corriendo».
2. Seis preguntas: objetivo, nivel, días por semana, carrera en mente, tiempo reciente (no se pregunta a quien está empezando) y qué le costaba de planes anteriores.
3. Pantallas de valor: el método noruego (con fuentes), cómo funciona (destaca lo que la persona marcó), prueba social y su punto de partida con ritmos.
4. Pantalla de pago de KipZone Pro. El pago se hace en la app, así que el botón lleva a la App Store o Google Play.

Qué se edita al inicio de `plan/plan.js`, sin tocar lo demás:

- `PRICES`: precios tal como se quieren mostrar. En `null` dice «Precio en la tienda».
- `PROOF`: números y testimonios **reales**. Vacío, la pantalla muestra un hueco amarillo marcado: llenarlo antes de publicar campañas.
- `CHECKOUT_URL`: si algún día hay pago web.

Las respuestas se guardan 30 días en el navegador de cada persona (`kipzone-embudo-v1`); en `kipzone.run/plan/?ver=respuestas` se ven las de ese navegador.

### Respuestas en Firebase

Además se copian en Firestore, en `plan_funnel_responses/{uid}` (`plan/firebase-respuestas.js`):

- Cada visitante entra con una sesión **anónima** de Firebase (sin nombre, correo ni teléfono) y tiene un solo documento, que se actualiza a medida que avanza.
- Se guarda: respuestas, último paso, si llegó al pago, si tocó la tienda, plataforma (ios/android/desktop), etiquetas `utm_*` del enlace y fechas.
- Solo desde la primera respuesta, con una espera de 1,5 s entre envíos. Si falla, el embudo sigue igual.

Para que funcione hay que hacer, fuera de este repo:

1. Consola de Firebase → Authentication → Método de acceso → activar **Anónimo**.
2. Copiar el bloque de `plan/firestore.plan-funnel.rules.proposed` en `firebase/firestore.rules` del repo `kipzone-app` y publicar las reglas **desde `main`**. Las reglas se probaron en el emulador: 18 casos (escribe solo su documento; no lee ni lista otros; no borra; rechaza campos y valores fuera de lista; una cuenta normal o una sesión anónima no ganan otros permisos).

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
