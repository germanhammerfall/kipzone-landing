const endpoint =
  "https://us-central1-red-social-1cn89d.cloudfunctions.net/garminOAuthCallback";
const statusElement = document.getElementById("estado");
const messages = {
  connected: "Tu cuenta está vinculada. Vuelve a KipZone para ver la conexión.",
  cancelled: "Autorización cancelada. Puedes volver a KipZone e intentarlo de nuevo.",
  already_linked: "Esta cuenta Garmin ya está vinculada a otro perfil de KipZone.",
  failed: "No pudimos completar la conexión. Vuelve a KipZone e inténtalo de nuevo.",
};

async function completeAuthorization() {
  const params = new URLSearchParams(window.location.search);
  window.history.replaceState(null, "", window.location.pathname);
  const state = params.get("state");
  const code = params.get("code");
  const error = params.get("error");
  if (!state || (!code && !error)) {
    statusElement.textContent = "Para vincular tu cuenta Garmin, abre KipZone y elige Conectar.";
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(error ? { state, error } : { state, code }),
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("Callback failed");
    const { status } = await response.json();
    statusElement.textContent = Object.prototype.hasOwnProperty.call(messages, status)
      ? messages[status]
      : messages.failed;
  } catch {
    statusElement.textContent = messages.failed;
  } finally {
    clearTimeout(timeout);
  }
}

void completeAuthorization();
