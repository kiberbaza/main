const SHOW_THRESHOLD_PX = 360;
const RING_RADIUS = 20;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function initBackToTop(btn: HTMLButtonElement | null, progressCircle: SVGCircleElement | null) {
  if (!btn || !progressCircle) return;

  progressCircle.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
  progressCircle.style.strokeDashoffset = `${RING_CIRCUMFERENCE}`;

  let ticking = false;

  function update() {
    ticking = false;
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));

    if (scrollTop > SHOW_THRESHOLD_PX) {
      btn!.hidden = false;
    } else {
      btn!.hidden = true;
    }

    const offset = RING_CIRCUMFERENCE * (1 - progress);
    progressCircle!.style.strokeDashoffset = `${offset.toFixed(2)}`;
  }

  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  btn.addEventListener('click', () => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? 'auto' : 'smooth'
    });
  });

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  update();

  return { refresh: update };
}
