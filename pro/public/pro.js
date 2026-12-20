// Barra fija con «Comenzar prueba gratuita» en el teléfono: aparece cuando
// ningún otro botón de prueba ni el pie están en pantalla.
(() => {
  const bar = document.querySelector('.cta-sticky');
  const targets = [...document.querySelectorAll('.cta-xl, .site-footer')];
  if (!bar || !targets.length || !('IntersectionObserver' in window)) return;
  const visible = new Set(targets);
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
    bar.classList.toggle('is-visible', visible.size === 0);
  });
  targets.forEach((el) => io.observe(el));
})();
