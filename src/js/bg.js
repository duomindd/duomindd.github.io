// Main background: flicker-free, battery-friendly ASCII black hole
export function startMintBackground(canvas) {
  const ctx = canvas.getContext('2d');

  const CHARS = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
  const CHAR_LEN = CHARS.length;

  const PALETTE = new Array(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const v = Math.round(96 + 159 * Math.pow(t, 0.9));
    const a = (0.09 + t * 0.56).toFixed(3);
    PALETTE[i] = `rgba(${v},${v},${v},${a})`;
  }

  // Cap background ASCII ray-march at ~30fps: visually smooth, 50-75% less CPU/heat
  const FRAME_INTERVAL_MS = 32;

  let w = 0;
  let h = 0;
  let lastW = 0;
  let lastH = 0;
  let lastDpr = 0;
  let cachedSafeTop = 0;
  let cellW = 8.5;
  let cellH = 14.5;
  let fontSpec = '13px "Google Sans Code", "Consolas", monospace';
  let gridPoints = [];
  let rafId = null;
  let resizeRafId = null;
  let running = true;
  let orientationTimer = null;

  let lastT = performance.now();
  let lastDrawT = 0;
  let elapsed = 0;
  let diskSpin = 0;
  let currentFade = 0;

  const stackedQuery = window.matchMedia('(max-width: 860px), (max-aspect-ratio: 105/100) and (min-height: 501px)');
  const shortLandscapeQuery = window.matchMedia('(max-height: 500px) and (orientation: landscape)');

  function measureSafeTop() {
    const probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;top:0;left:0;height:env(safe-area-inset-top,0px);width:0;visibility:hidden;pointer-events:none;';
    document.body.appendChild(probe);
    cachedSafeTop = probe.offsetHeight || 0;
    probe.remove();
  }

  function getDockReserve() {
    const raw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dock-reserve'));
    if (Number.isFinite(raw) && raw > 0) return raw;
    const dock = document.querySelector('.spotify-bar');
    const dockHeight = dock && dock.offsetHeight > 0 ? dock.offsetHeight : (w <= 760 ? 150 : 80);
    return dockHeight + (w <= 760 ? 18 : 24);
  }

  function computeLayout() {
    const dockReserve = getDockReserve();
    const safeTop = cachedSafeTop;
    const safeH = Math.max(220, h - dockReserve - safeTop);
    const safeCenterY = safeTop + safeH * 0.5;
    const isShortLandscape = shortLandscapeQuery.matches;
    const isStacked = !isShortLandscape && stackedQuery.matches;

    let cx;
    let cy;
    let radiusPx;

    if (isStacked) {
      cx = w * 0.5;
      cy = safeCenterY;
      radiusPx = Math.min(w * 0.44, safeH * 0.36, 225);
    } else {
      const containerW = Math.min(w, isShortLandscape ? 1280 : 1480);
      const containerLeft = (w - containerW) * 0.5;
      const padX = isShortLandscape ? 28 : Math.min(128, Math.max(48, w * 0.08));
      const innerLeft = containerLeft + padX;
      const innerRight = containerLeft + containerW - padX;
      const innerW = Math.max(360, innerRight - innerLeft);

      radiusPx = Math.min(
        safeH * (isShortLandscape ? 0.42 : 0.37),
        innerW * (isShortLandscape ? 0.21 : 0.225),
        295
      );

      const visualHalfW = radiusPx * 0.96;
      cx = innerRight - visualHalfW;
      cy = safeCenterY;

      const leftEdgeGuard = innerLeft + Math.min(430, innerW * 0.46) + visualHalfW;
      if (cx < leftEdgeGuard) {
        cx = Math.min(innerRight - visualHalfW * 0.85, (innerLeft + innerRight) * 0.68);
      }
    }

    return { cx, cy, radiusPx, isStacked, isShortLandscape };
  }

  const ROLL = 0.35;
  const PITCH = 0.16;
  const cosP = Math.cos(PITCH);
  const sinP = Math.sin(PITCH);
  const cosR = Math.cos(ROLL);
  const sinR = Math.sin(ROLL);

  const CAM_DIST = 5.2;
  const FOCAL = 2.4;
  const RS = 0.35;
  const CAPTURE_R = 0.49;
  const DISK_INNER = 0.90;
  const DISK_OUTER = 2.38;
  const camY = CAM_DIST * sinP;
  const camZ = -CAM_DIST * cosP;

  function drawFrame() {
    if (w <= 0 || h <= 0) return;

    ctx.font = fontSpec;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.clearRect(0, 0, w, h);

    const fade = currentFade;
    if (fade <= 0.005) return;

    let lastColor = '';

    for (let i = 0; i < gridPoints.length; i++) {
      const pt = gridPoints[i];

      let dx = pt.nx;
      let dy = -pt.ny;
      let dz = FOCAL;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      dx *= invLen;
      dy *= invLen;
      dz *= invLen;

      const rx1 = dx * cosR - dy * sinR;
      const ry1 = dx * sinR + dy * cosR;
      const ry2 = ry1 * cosP - dz * sinP;
      const rz2 = ry1 * sinP + dz * cosP;

      let vx = rx1;
      let vy = ry2;
      let vz = rz2;

      let px = 0;
      let py = camY;
      let pz = camZ;

      const cx0 = py * vz - pz * vy;
      const cy0 = pz * vx - px * vz;
      const cz0 = px * vy - py * vx;
      const h2 = cx0 * cx0 + cy0 * cy0 + cz0 * cz0;

      let lum = 0;
      let captured = false;

      for (let step = 0; step < 46; step++) {
        const r2 = px * px + py * py + pz * pz;
        const r = Math.sqrt(r2);

        if (r < CAPTURE_R) {
          captured = true;
          break;
        }
        if (r > 7.0 && step > 12) break;

        const stepSize = Math.max(0.05, (r - 0.38) * 0.18);
        const bend = (-1.5 * RS * h2 * stepSize) / (r2 * r2 * r);
        vx += px * bend;
        vy += py * bend;
        vz += pz * bend;

        const invV = 1 / Math.sqrt(vx * vx + vy * vy + vz * vz);
        vx *= invV;
        vy *= invV;
        vz *= invV;

        const prevY = py;
        px += vx * stepSize;
        py += vy * stepSize;
        pz += vz * stepSize;

        if (prevY * py <= 0 && prevY !== py) {
          const frac = Math.abs(prevY) / (Math.abs(prevY) + Math.abs(py));
          const hitX = (px - vx * stepSize) + vx * stepSize * frac;
          const hitZ = (pz - vz * stepSize) + vz * stepSize * frac;
          const diskR = Math.sqrt(hitX * hitX + hitZ * hitZ);

          if (diskR >= DISK_INNER && diskR <= DISK_OUTER) {
            const angle = Math.atan2(hitZ, hitX);
            const orbitalAngle = angle - diskSpin * (1.15 / Math.pow(diskR, 0.45));

            const phase1 = orbitalAngle * 2.0 + 3.4 * Math.log(diskR);
            const phase2 = orbitalAngle * 3.0 - 2.1 * diskR + 0.8;
            const cutA = Math.pow(Math.abs(Math.sin(phase1)), 0.36);
            const cutB = 0.42 + 0.58 * Math.pow(Math.abs(Math.cos(phase2)), 0.42);
            const shearCuts = Math.min(1, cutA * cutB * 1.32);

            const filament = 0.76 + 0.24 * Math.sin(orbitalAngle * 5.0 + diskR * 7.5);
            const radialT = (diskR - DISK_INNER) / (DISK_OUTER - DISK_INNER);
            const innerFade = Math.min(1, (diskR - DISK_INNER) / 0.14);
            const outerFade = Math.pow(Math.max(0, 1 - radialT), 1.05);

            const tangentX = -hitZ / diskR;
            const tangentZ = hitX / diskR;
            const doppler = -(tangentX * vx + tangentZ * vz);
            const boost = 1 + doppler * 0.34;

            const hitIntensity = innerFade * outerFade * shearCuts * filament * boost * 1.05;
            lum += hitIntensity * (1 - Math.min(0.85, lum * 0.6));
          }
        }
      }

      if (!captured && pt.sr < 1.02) {
        const corona =
          Math.exp(-Math.pow(Math.max(0, pt.sr - 0.42) / 0.36, 2)) *
          0.2 *
          (1 - Math.pow(pt.sr / 1.02, 4));
        lum += corona;
      }

      if (lum <= 0.04) continue;

      const finalLum = Math.min(1, lum) * fade;
      if (finalLum <= 0.03) continue;

      const charIdx = Math.min(CHAR_LEN - 1, (finalLum * (CHAR_LEN - 1)) | 0);
      const ch = CHARS[charIdx];
      if (ch === ' ') continue;

      const colorIdx = Math.min(255, Math.max(0, (finalLum * 255) | 0));
      const color = PALETTE[colorIdx];
      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }
      ctx.fillText(ch, pt.px, pt.py);
    }
  }

  function buildGrid(remeasureSafe = false) {
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = Math.min(rawDpr, 1.75);
    const nextW = window.innerWidth;
    const nextH = window.innerHeight;

    if (remeasureSafe || cachedSafeTop === 0) {
      measureSafeTop();
    }

    if (nextW !== lastW || nextH !== lastH || dpr !== lastDpr) {
      w = nextW;
      h = nextH;
      lastW = nextW;
      lastH = nextH;
      lastDpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const { cx, cy, radiusPx, isStacked, isShortLandscape } = computeLayout();
    const compact = isStacked || isShortLandscape || w <= 760;

    cellW = compact ? 5.5 : 8.5;
    cellH = compact ? 9.5 : 14.5;
    fontSpec = compact
      ? '9px "Google Sans Code", "Consolas", monospace'
      : '13px "Google Sans Code", "Consolas", monospace';

    const cols = Math.floor(w / cellW);
    const rows = Math.floor(h / cellH);

    gridPoints = [];
    for (let r = 0; r < rows; r++) {
      const py = r * cellH + cellH * 0.5;
      const ny = (py - cy) / radiusPx;
      if (Math.abs(ny) > 1.25) continue;

      for (let c = 0; c < cols; c++) {
        const px = c * cellW + cellW * 0.5;
        const nx = (px - cx) / radiusPx;
        const sr = Math.sqrt(nx * nx + ny * ny);
        if (sr > 1.22) continue;

        gridPoints.push({ px, py, nx, ny, sr });
      }
    }

    drawFrame();
  }

  function handleResize() {
    if (resizeRafId !== null) return;
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = null;
      if (running) buildGrid(true);
    });
  }

  function handleOrientation() {
    clearTimeout(orientationTimer);
    orientationTimer = setTimeout(() => {
      if (running) buildGrid(true);
    }, 120);
  }

  buildGrid(true);
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleOrientation);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (running) buildGrid(false);
    });
  }

  function loop(now) {
    if (!running) return;

    if (document.hidden) {
      rafId = requestAnimationFrame(loop);
      lastT = now;
      return;
    }

    if (now - lastDrawT >= FRAME_INTERVAL_MS) {
      const dt = Math.min(0.08, (now - lastT) * 0.001);
      lastT = now;
      lastDrawT = now;
      elapsed += dt;
      diskSpin += dt * 0.72;

      const fadeIn = Math.min(1, elapsed / 1.4);
      currentFade = fadeIn * fadeIn * (3 - 2 * fadeIn);

      drawFrame();
    }

    rafId = requestAnimationFrame(loop);
  }

  rafId = requestAnimationFrame(loop);

  return {
    refresh: () => buildGrid(false),
    destroy() {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleOrientation);
      clearTimeout(orientationTimer);
    }
  };
}