(() => {
  const section = document.querySelector('[data-benefits]');
  if (!section) return;

  const buttons = [...section.querySelectorAll('.benefits-option')];
  const figures = [...section.querySelectorAll('.benefits-figure')];
  const bars = [...section.querySelectorAll('.benefits-track span')];
  const playback = section.querySelector('.benefits-playback');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 6500;

  let active = 0;
  let elapsed = 0;
  let lastFrame = 0;
  let frameId = 0;
  let inView = false;
  let playing = !reducedMotion.matches;

  function show(index) {
    active = index;
    elapsed = 0;
    lastFrame = 0;
    buttons.forEach((button, i) => {
      const selected = i === index;
      button.setAttribute('aria-pressed', String(selected));
      figures[i].hidden = !selected;
      bars[i].style.setProperty('--benefit-progress', '0');
    });
  }

  function syncPlayback() {
    playback.textContent = playing
      ? (playback.dataset.labelPause || 'Pausar rotación')
      : (playback.dataset.labelPlay || 'Reanudar rotación');
    const shouldRun = playing && inView && !document.hidden;
    if (shouldRun && !frameId) {
      frameId = requestAnimationFrame(advance);
    } else if (!shouldRun && frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
      lastFrame = 0;
    }
  }

  function advance(now) {
    if (lastFrame) elapsed += now - lastFrame;
    if (elapsed >= duration) show((active + 1) % figures.length);
    bars[active].style.setProperty('--benefit-progress', String(elapsed / duration));
    lastFrame = now;
    frameId = requestAnimationFrame(advance);
  }

  buttons.forEach((button, i) => {
    button.disabled = false;
    button.addEventListener('click', () => show(i));
  });

  playback.hidden = false;
  playback.addEventListener('click', () => {
    playing = !playing;
    syncPlayback();
  });
  document.addEventListener('visibilitychange', syncPlayback);
  reducedMotion.addEventListener('change', event => {
    playing = !event.matches;
    syncPlayback();
  });

  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= .24;
    if (inView) figures.forEach(figure => { figure.querySelector('img').loading = 'eager'; });
    syncPlayback();
  }, { threshold: .24 });
  observer.observe(section);
  syncPlayback();
})();
