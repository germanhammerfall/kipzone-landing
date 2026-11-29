# KipZone Landing

Sitio estático publicado en `kipzone.run` y servido por Cloudflare.

## Embudo de KipZone Pro

- `/plan/`: preguntas tipo onboarding (objetivo, nivel, minutos, marca, días), vista previa de la semana con los ritmos calculados y pantalla de pago de KipZone Pro.
- `plan/engine.js` copia las reglas de la app (`kipzone-app`: `lib/zona_dorada/race_estimate.dart` y `lib/zona_dorada/training/level_plan.dart`). Si cambian en la app, hay que cambiarlas aquí.
- Hoy Pro solo se paga dentro de la app (App Store o Google Play): el botón final lleva a la tienda. Precios y una futura dirección de pago web se configuran en `CONFIG`, al inicio de `plan/plan.js`.
- Eventos de medición en `window.dataLayer`: `funnel_step`, `funnel_plan_shown`, `funnel_paywall_shown`, `funnel_store_click`.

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
