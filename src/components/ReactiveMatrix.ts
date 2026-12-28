const GRID_STEP = 28;
const REVEAL_RADIUS = 240;
const REVEAL_RADIUS_SQ = REVEAL_RADIUS * REVEAL_RADIUS;
const CLIP_RADIUS = REVEAL_RADIUS + 6;
const DISPLACE_RADIUS = 120;
const MAX_DISPLACE = 2.6;
const LERP_FACTOR = 0.12;
const TWO_PI = Math.PI * 2;

interface Palette {
  isDark: boolean;
  dotRgb: string;
  accentRgb: string;
  baseAlpha: number;
  glowPeakAlpha: number;
  accentDotPeakAlpha: number;
  baseDotStyle: string;
  baseCrossStyle: string;
}

function getPalette(): Palette {
  const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
  const dotRgb = isDark ? '215, 227, 244' : '15, 23, 42';
  const accentRgb = isDark ? '56, 189, 248' : '2, 132, 199';
  const baseAlpha = isDark ? 0.07 : 0.055;
  return {
    isDark,
    dotRgb,
    accentRgb,
    baseAlpha,
    glowPeakAlpha: isDark ? 0.085 : 0.05,
    accentDotPeakAlpha: isDark ? 0.56 : 0.38,
    baseDotStyle: `rgba(${dotRgb}, ${baseAlpha})`,
    baseCrossStyle: `rgba(${dotRgb}, ${(baseAlpha * 1.35).toFixed(3)})`
  };
}

export interface ReactiveMatrixController {
  setEnabled(enabled: boolean): void;
  destroy(): void;
}

export function initReactiveMatrix(canvas: HTMLCanvasElement): ReactiveMatrixController {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) {
    return { setEnabled: () => {}, destroy: () => {} };
  }

  // Offscreen static base-grid cache: pre-renders all resting dots & crosshairs in 2 batched paths
  // so idle frames and regions outside REVEAL_RADIUS use a single GPU blit with zero per-dot JS loops.
  const baseCanvas = document.createElement('canvas');
  const baseCtx = baseCanvas.getContext('2d', { alpha: true });

  const reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const noHoverMq = window.matchMedia('(hover: none)');

  let width = 0;
  let height = 0;
  let dpr = 1;
  let offsetX = 0;
  let offsetY = 0;
  let cols = 0;
  let rows = 0;
  let palette = getPalette();

  let targetX = -9999;
  let targetY = -9999;
  let curX = -9999;
  let curY = -9999;
  let pointerInside = false;
  let activeStrength = 0;
  let targetStrength = 0;
  let rafId: number | null = null;
  let resizeRafId: number | null = null;
  let isStaticMode = reducedMotionMq.matches || noHoverMq.matches;
  let isEnabled = false;
  let listenersAttached = false;

  function stopAnimation() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function rebuildStaticCache() {
    if (!baseCtx || width <= 0 || height <= 0) return;
    baseCanvas.width = canvas.width;
    baseCanvas.height = canvas.height;
    baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    baseCtx.clearRect(0, 0, width, height);

    // 1. Batch ALL resting dots in a single Canvas2D path
    baseCtx.fillStyle = palette.baseDotStyle;
    baseCtx.beginPath();
    for (let r = 0; r < rows; r++) {
      const gy = offsetY + r * GRID_STEP;
      const isCrossRow = (r & 3) === 0;
      for (let c = 0; c < cols; c++) {
        if (isCrossRow && (c & 3) === 0) continue;
        const gx = offsetX + c * GRID_STEP;
        baseCtx.moveTo(gx + 1, gy);
        baseCtx.arc(gx, gy, 1, 0, TWO_PI);
      }
    }
    baseCtx.fill();

    // 2. Batch ALL resting crosshairs in a single Canvas2D path
    baseCtx.strokeStyle = palette.baseCrossStyle;
    baseCtx.lineWidth = 1;
    baseCtx.beginPath();
    for (let r = 0; r < rows; r += 4) {
      const gy = offsetY + r * GRID_STEP;
      for (let c = 0; c < cols; c += 4) {
        const gx = offsetX + c * GRID_STEP;
        baseCtx.moveTo(gx - 3, gy);
        baseCtx.lineTo(gx + 3, gy);
        baseCtx.moveTo(gx, gy - 3);
        baseCtx.lineTo(gx, gy + 3);
      }
    }
    baseCtx.stroke();
  }

  function resize() {
    if (!isEnabled) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    offsetX = ((width % GRID_STEP) * 0.5) | 0;
    offsetY = ((height % GRID_STEP) * 0.5) | 0;
    cols = Math.ceil(width / GRID_STEP) + 1;
    rows = Math.ceil(height / GRID_STEP) + 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    rebuildStaticCache();
    drawFrame();
  }

  function onResize() {
    if (!isEnabled || resizeRafId !== null) return;
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = null;
      resize();
    });
  }

  function drawFrame() {
    if (!isEnabled || width <= 0 || height <= 0) return;
    ctx!.clearRect(0, 0, width, height);

    const hasCursor = !isStaticMode && activeStrength > 0.004;

    if (!hasCursor) {
      if (baseCtx) {
        ctx!.drawImage(baseCanvas, 0, 0, width, height);
      }
      return;
    }

    // 1. Subtle radial cursor glow
    const glow = ctx!.createRadialGradient(curX, curY, 0, curX, curY, REVEAL_RADIUS);
    glow.addColorStop(0, `rgba(${palette.accentRgb}, ${(palette.glowPeakAlpha * activeStrength).toFixed(4)})`);
    glow.addColorStop(0.55, `rgba(${palette.accentRgb}, ${(palette.glowPeakAlpha * 0.35 * activeStrength).toFixed(4)})`);
    glow.addColorStop(1, `rgba(${palette.accentRgb}, 0)`);
    ctx!.fillStyle = glow;
    ctx!.fillRect(
      Math.max(0, curX - REVEAL_RADIUS),
      Math.max(0, curY - REVEAL_RADIUS),
      REVEAL_RADIUS * 2,
      REVEAL_RADIUS * 2
    );

    // 2. Single GPU blit of cached static grid OUTSIDE the cursor circle (pixel-exact!)
    if (baseCtx) {
      ctx!.save();
      ctx!.beginPath();
      ctx!.rect(0, 0, width, height);
      ctx!.arc(curX, curY, CLIP_RADIUS, 0, TWO_PI, true);
      ctx!.clip();
      ctx!.drawImage(baseCanvas, 0, 0, width, height);
      ctx!.restore();
    }

    // 3. Draw ONLY the grid cells inside the clipped cursor circle (~250 points instead of 1400-2700!)
    const minCol = Math.max(0, Math.floor((curX - CLIP_RADIUS - offsetX) / GRID_STEP));
    const maxCol = Math.min(cols - 1, Math.ceil((curX + CLIP_RADIUS - offsetX) / GRID_STEP));
    const minRow = Math.max(0, Math.floor((curY - CLIP_RADIUS - offsetY) / GRID_STEP));
    const maxRow = Math.min(rows - 1, Math.ceil((curY + CLIP_RADIUS - offsetY) / GRID_STEP));
    const clipRadSq = CLIP_RADIUS * CLIP_RADIUS;

    ctx!.save();
    ctx!.beginPath();
    ctx!.arc(curX, curY, CLIP_RADIUS, 0, TWO_PI);
    ctx!.clip();

    // Batch unaffected corner points inside the bounding box
    const unaffectedDots: number[] = [];
    const unaffectedCross: number[] = [];

    for (let r = minRow; r <= maxRow; r++) {
      const gy = offsetY + r * GRID_STEP;
      const dy = gy - curY;
      const dySq = dy * dy;
      const isCrossRow = (r & 3) === 0;

      for (let c = minCol; c <= maxCol; c++) {
        const gx = offsetX + c * GRID_STEP;
        const dx = gx - curX;
        const distSq = dx * dx + dySq;
        if (distSq > clipRadSq) continue;

        const isCrosshair = isCrossRow && (c & 3) === 0;

        if (distSq >= REVEAL_RADIUS_SQ) {
          if (isCrosshair) unaffectedCross.push(gx, gy);
          else unaffectedDots.push(gx, gy);
          continue;
        }

        const dist = Math.sqrt(distSq);
        const norm = 1 - dist / REVEAL_RADIUS;
        const influence = norm * norm * activeStrength;

        let drawX = gx;
        let drawY = gy;
        if (dist > 0.5 && dist < DISPLACE_RADIUS) {
          const pushNorm = 1 - dist / DISPLACE_RADIUS;
          const push = pushNorm * pushNorm * MAX_DISPLACE * activeStrength;
          drawX += (dx / dist) * push;
          drawY += (dy / dist) * push;
        }

        if (influence <= 0.02) {
          if (isCrosshair) unaffectedCross.push(drawX, drawY);
          else unaffectedDots.push(drawX, drawY);
          continue;
        }

        const alpha = (palette.baseAlpha + influence * palette.accentDotPeakAlpha).toFixed(3);
        if (isCrosshair) {
          const arm = 3 + influence * 1.4;
          ctx!.strokeStyle = `rgba(${palette.accentRgb}, ${alpha})`;
          ctx!.lineWidth = 1;
          ctx!.beginPath();
          ctx!.moveTo(drawX - arm, drawY);
          ctx!.lineTo(drawX + arm, drawY);
          ctx!.moveTo(drawX, drawY - arm);
          ctx!.lineTo(drawX, drawY + arm);
          ctx!.stroke();
        } else {
          const radius = 1 + influence * 0.65;
          ctx!.fillStyle = `rgba(${palette.accentRgb}, ${alpha})`;
          ctx!.beginPath();
          ctx!.arc(drawX, drawY, radius, 0, TWO_PI);
          ctx!.fill();
        }
      }
    }

    if (unaffectedDots.length > 0) {
      ctx!.fillStyle = palette.baseDotStyle;
      ctx!.beginPath();
      for (let i = 0; i < unaffectedDots.length; i += 2) {
        const x = unaffectedDots[i];
        const y = unaffectedDots[i + 1];
        ctx!.moveTo(x + 1, y);
        ctx!.arc(x, y, 1, 0, TWO_PI);
      }
      ctx!.fill();
    }

    if (unaffectedCross.length > 0) {
      ctx!.strokeStyle = palette.baseCrossStyle;
      ctx!.lineWidth = 1;
      ctx!.beginPath();
      for (let i = 0; i < unaffectedCross.length; i += 2) {
        const x = unaffectedCross[i];
        const y = unaffectedCross[i + 1];
        ctx!.moveTo(x - 3, y);
        ctx!.lineTo(x + 3, y);
        ctx!.moveTo(x, y - 3);
        ctx!.lineTo(x, y + 3);
      }
      ctx!.stroke();
    }

    ctx!.restore();
  }

  function step() {
    rafId = null;
    if (!isEnabled || isStaticMode || document.hidden) return;

    curX += (targetX - curX) * LERP_FACTOR;
    curY += (targetY - curY) * LERP_FACTOR;
    activeStrength += (targetStrength - activeStrength) * LERP_FACTOR;

    drawFrame();

    const posDelta = Math.abs(targetX - curX) + Math.abs(targetY - curY);
    const strDelta = Math.abs(targetStrength - activeStrength);
    if (posDelta > 0.12 || strDelta > 0.004) {
      rafId = requestAnimationFrame(step);
    } else {
      curX = targetX;
      curY = targetY;
      activeStrength = targetStrength;
      drawFrame();
    }
  }

  function schedule() {
    if (!isEnabled || isStaticMode || document.hidden || rafId !== null) return;
    rafId = requestAnimationFrame(step);
  }

  function onPointerMove(e: PointerEvent) {
    if (!isEnabled || isStaticMode || e.pointerType === 'touch') return;
    if (!pointerInside) {
      curX = e.clientX;
      curY = e.clientY;
    }
    pointerInside = true;
    targetX = e.clientX;
    targetY = e.clientY;
    targetStrength = 1;
    schedule();
  }

  function onPointerLeave() {
    if (!isEnabled || isStaticMode) return;
    pointerInside = false;
    targetStrength = 0;
    schedule();
  }

  function onVisibilityChange() {
    if (document.hidden) {
      stopAnimation();
    }
  }

  function onMediaChange() {
    isStaticMode = reducedMotionMq.matches || noHoverMq.matches;
    if (isStaticMode) {
      stopAnimation();
      activeStrength = 0;
      targetStrength = 0;
    }
    drawFrame();
  }

  function attachListeners() {
    if (listenersAttached) return;
    listenersAttached = true;
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('blur', onPointerLeave, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  function detachListeners() {
    if (!listenersAttached) return;
    listenersAttached = false;
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('blur', onPointerLeave);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  }

  const themeObserver = new MutationObserver(() => {
    palette = getPalette();
    if (isEnabled) {
      rebuildStaticCache();
      drawFrame();
    }
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  });

  reducedMotionMq.addEventListener('change', onMediaChange);
  noHoverMq.addEventListener('change', onMediaChange);

  function setEnabled(enabled: boolean) {
    if (enabled === isEnabled) return;
    isEnabled = enabled;
    if (enabled) {
      canvas.hidden = false;
      palette = getPalette();
      attachListeners();
      resize();
    } else {
      stopAnimation();
      if (resizeRafId !== null) {
        cancelAnimationFrame(resizeRafId);
        resizeRafId = null;
      }
      detachListeners();
      pointerInside = false;
      activeStrength = 0;
      targetStrength = 0;
      ctx!.clearRect(0, 0, width, height);
      canvas.hidden = true;
    }
  }

  function destroy() {
    setEnabled(false);
    themeObserver.disconnect();
    reducedMotionMq.removeEventListener('change', onMediaChange);
    noHoverMq.removeEventListener('change', onMediaChange);
  }

  return { setEnabled, destroy };
}
