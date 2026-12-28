interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  alpha: number;
  decay: number;
  rotation: number;
  vRot: number;
  scale: number;
  kind: 'heart' | 'token' | 'spark';
  text?: string;
  color: string;
}

const TUTOR_WISHES = [
  '💙 Пусть все ПК в классе включаются с первого раза!',
  '⚡ +100 киберонов к карме тьютора!',
  '🎧 Пусть в наушниках всегда будет звук, а на проекторе — сигнал!',
  '🚀 Все ученики успели сохранить проект!',
  '🛡️ Wi-Fi стабильный, программы запускаются, группа в восторге!'
];

const CODE_TOKENS = ['</>', '{ }', '01', '✓', 'KIBER', '★'];

function getColors(isDark: boolean): string[] {
  return isDark
    ? ['#38BDF8', '#7DD3FC', '#60A5FA', '#34D399', '#FBBF24', '#EDF2F8']
    : ['#0284C7', '#0369A1', '#2563EB', '#059669', '#D97706', '#0F172A'];
}

function drawHeart(ctx: CanvasRenderingContext2D, size: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  const s = size * 0.55;
  ctx.moveTo(0, s * 0.4);
  ctx.bezierCurveTo(-s, -s * 0.4, -s * 1.15, s * 0.7, 0, s * 1.45);
  ctx.bezierCurveTo(s * 1.15, s * 0.7, s, -s * 0.4, 0, s * 0.4);
  ctx.fill();
}

let toastTimer: number | null = null;

function showEasterToast(message: string) {
  const toast = document.getElementById('copy-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  void toast.offsetWidth;
  toast.classList.add('is-visible');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
    window.setTimeout(() => {
      if (!toast.classList.contains('is-visible')) {
        toast.hidden = true;
      }
    }, 240);
  }, 2600);
}

export function initFooterEasterEgg(btn: HTMLButtonElement | null) {
  if (!btn) return;

  let clickCount = 0;
  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let particles: Particle[] = [];
  let rafId: number | null = null;

  function ensureCanvas() {
    if (canvas && ctx) return;
    canvas = document.createElement('canvas');
    canvas.className = 'easter-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function cleanupCanvas() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (canvas) {
      canvas.remove();
      canvas = null;
      ctx = null;
    }
    particles = [];
  }

  function animate() {
    rafId = null;
    if (!ctx || !canvas) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.vRot;
      p.alpha -= p.decay;

      if (p.alpha <= 0.02 || p.y > h + 40) {
        particles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.kind === 'heart') {
        drawHeart(ctx, 11 * p.scale, p.color);
      } else if (p.kind === 'token' && p.text) {
        ctx.font = `700 ${Math.round(12 * p.scale)}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, 0, 0);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.roundRect(-3.5 * p.scale, -2 * p.scale, 7 * p.scale, 4 * p.scale, 1.5);
        ctx.fill();
      }
      ctx.restore();
    }

    if (particles.length > 0) {
      rafId = requestAnimationFrame(animate);
    } else {
      cleanupCanvas();
    }
  }

  function spawnBurst(originX: number, originY: number, festive: boolean) {
    ensureCanvas();
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const colors = getColors(isDark);
    const total = festive ? 36 : 22;

    for (let i = 0; i < total; i++) {
      // Fan upward & outward in a pleasing fountain arc
      const angle = -Math.PI * 0.88 + Math.random() * Math.PI * 0.76;
      const speed = (festive ? 5.2 : 4.2) + Math.random() * (festive ? 5.0 : 3.8);
      const roll = Math.random();
      const kind: Particle['kind'] = roll < 0.34 ? 'heart' : roll < 0.64 ? 'token' : 'spark';

      particles.push({
        x: originX + (Math.random() - 0.5) * 16,
        y: originY + (Math.random() - 0.5) * 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.4,
        gravity: 0.16 + Math.random() * 0.06,
        drag: 0.982,
        alpha: 1,
        decay: 0.011 + Math.random() * 0.008,
        rotation: (Math.random() - 0.5) * 0.5,
        vRot: (Math.random() - 0.5) * 0.09,
        scale: 0.85 + Math.random() * 0.55,
        kind,
        text: kind === 'token' ? CODE_TOKENS[Math.floor(Math.random() * CODE_TOKENS.length)] : undefined,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }

    if (rafId === null) {
      animate();
    }
  }

  btn.addEventListener('click', () => {
    clickCount++;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isFestive = clickCount % 5 === 0;

    // Tactile heartbeat animation on the heart span
    const heart = btn.querySelector<HTMLElement>('.site-footer__heart');
    if (heart && !reduced) {
      heart.classList.remove('is-popping');
      void heart.offsetWidth;
      heart.classList.add('is-popping');
    }

    if (!reduced) {
      const targetRect = (heart || btn).getBoundingClientRect();
      spawnBurst(
        targetRect.left + targetRect.width * 0.5,
        targetRect.top + targetRect.height * 0.4,
        isFestive
      );
    }

    if (clickCount <= TUTOR_WISHES.length) {
      showEasterToast(TUTOR_WISHES[clickCount - 1]);
    } else if (isFestive) {
      showEasterToast(`🏆 Легендарный тьютор KIBERone! (${clickCount} кликов)`);
    } else {
      showEasterToast(TUTOR_WISHES[(clickCount - 1) % TUTOR_WISHES.length]);
    }
  });

  window.addEventListener('resize', () => {
    if (canvas) cleanupCanvas();
  });
}
