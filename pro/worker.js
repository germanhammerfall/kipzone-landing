// Este Worker hace dos cosas: decir el país de la visita (/plan/pais/) y
// recibir la vuelta de «Continuar con Apple».
// Apple responde con un formulario (POST) y los archivos estáticos no pueden
// leerlo. Lo pasa a /plan/google/, que lo guarda en la pestaña; plan.js
// comprueba el permiso (state y nonce) antes de usarlo. No registra nada.
const APPLE_PATH = '/plan/apple/';
// País de la visita (según Cloudflare), para mostrar el precio en la misma
// moneda que después cobra Polar. Solo devuelve el código del país.
const COUNTRY_PATH = '/plan/pais/';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === COUNTRY_PATH) {
      const country = (request.cf && request.cf.country) || '';
      return new Response(JSON.stringify({ country }), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }
    if (url.pathname !== APPLE_PATH) return env.ASSETS.fetch(request);
    const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
    let hash = '';
    if (request.method === 'POST') {
      const reply = new URLSearchParams();
      try {
        const form = await request.formData();
        for (const key of ['state', 'id_token', 'error']) {
          const value = form.get(key);
          if (typeof value === 'string' && value.length < 8000) reply.set(key, value);
        }
      } catch {
        // Respuesta ilegible: vuelve sin permiso y la persona usa su correo.
      }
      hash = `#${reply}`;
    }
    return new Response(null, { status: 303, headers: { ...headers, Location: `/plan/google/${hash}` } });
  },
};
