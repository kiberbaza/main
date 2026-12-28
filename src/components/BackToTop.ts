const SHOW_THRESHOLD_PX = 360;
const RING_RADIUS = 20;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function initBackToTop(btn: HTMLButtonElement | null, progressCircle: SVGCircleElement | null) {
  if (!btn || !progressCircle) return;

  progressCircle.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
  progressCircle.style.strokeDashoffset = `${RING_CIRCUMFERENCE}`;

  let ticking = false;
  let cachedMaxScroll = 1;
  let lastVisible: boolean | null = null;
  let lastOffset = '';

  function recalcMaxScroll() {
    cachedMaxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
  }

  function update() {
    ticking = false;
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    const progress = Math.min(1, Math.max(0, scrollTop / cachedMaxScroll));
    const shouldShow = scrollTop > SHOW_THRESHOLD_PX;

    if (shouldShow !== lastVisible) {
      lastVisible = shouldShow;
      btn!.hidden = !shouldShow;
    }

    if (shouldShow || lastOffset === '') {
      const offset = (RING_CIRCUMFERENCE * (1 - progress)).toFixed(2);
      if (offset !== lastOffset) {
        lastOffset = offset;
        progressCircle!.style.strokeDashoffset = offset;
      }
    }
  }

  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  function refresh() {
    recalcMaxScroll();
    update();
  }

  btn.addEventListener('click', () => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? 'auto' : 'smooth'
    });
  });

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', refresh, { passive: true });
  refresh();

  return { refresh };
}
