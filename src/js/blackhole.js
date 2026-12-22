export function startBlackholeAnimation(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });

  const CHARS = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
  const CHAR_LEN = CHARS.length;
  const MATRIX_CHARS = "0123456789ABCDEFabcdef.:,;!?@#$%&*+-=<>~^|/\\[]{}";
  const MATRIX_LEN = MATRIX_CHARS.length;

  const PALETTE = new Array(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const v = Math.round(14 + 215 * Math.pow(t, 0.9));
    PALETTE[i] = `rgb(${v},${v},${v})`;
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

  const FORM_DURATION = 3.2;
  const REVEAL_AT = 0.85;
  const BG_FADE_START = 0.78;
  const BG_FADE_END = 1.65;
  const SHATTER_MAX_DURATION = 4.2;

  let width = 0;
  let height = 0;
  let cellW = 8;
  let cellH = 14;
  let fontSpec = '13px "Google Sans Code", "Consolas", monospace';
  let gridPoints = [];
  let shards = [];
  let lastFramePoints = [];
  let rafId = null;
  let running = true;

  let state = 'forming';
  let elapsed = 0;
  let diskSpin = 0;
  let shatterTime = 0;
  let onReveal = null;
  let onComplete = null;
  let profileStarted = false;
  let completed = false;
  let lastTimestamp = performance.now();
  let orientationTimer = null;

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function buildGrid() {
    // Do not wipe canvas or remap coordinates mid-shatter (mobile address bar safe)
    if (state === 'shattering') return;

    const rawDpr = window.devicePixelRatio || 1;
    const dpr = Math.min(rawDpr, 1.75);

    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isMobile = width <= 640;
    cellW = isMobile ? 6 : 8;
    cellH = isMobile ? 10.5 : 14;

    fontSpec = isMobile
      ? '9.5px "Google Sans Code", "Consolas", monospace'
      : '13px "Google Sans Code", "Consolas", monospace';
    ctx.font = fontSpec;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const cols = Math.floor(width / cellW);
    const rows = Math.floor(height / cellH);
    const radiusPx = Math.min(width, height) * (isMobile ? 0.42 : 0.35);

    gridPoints = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = c * cellW + cellW * 0.5;
        const py = r * cellH + cellH * 0.5;
        const nx = (px - width * 0.5) / radiusPx;
        const ny = (py - height * 0.5) / radiusPx;
        const screenR = Math.sqrt(nx * nx + ny * ny);
        if (screenR > 1.25) continue;
        gridPoints.push({ px, py, nx, ny, screenR });
      }
    }
  }

  function handleOrientation() {
    clearTimeout(orientationTimer);
    orientationTimer = setTimeout(buildGrid, 100);
  }

  function buildShatterShards() {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxReach = Math.hypot(cx, cy);
    const total = lastFramePoints.length;
    const maxLongTrails = width <= 640 ? 220 : 420;
    const trailStride = total > 0 ? Math.max(1, Math.floor(total / maxLongTrails)) : 1;

    shards = new Array(total);
    for (let i = 0; i < total; i++) {
      const fp = lastFramePoints[i];
      const dx = fp.px - cx;
      const dy = fp.py - cy;
      const dist = Math.hypot(dx, dy) || 1;

      const baseAngle = dist < 18
        ? Math.random() * Math.PI * 2
        : Math.atan2(dy, dx);
      const scatterAngle = baseAngle + (Math.random() - 0.5) * 0.85;
      const burstDrag = 3.2 + Math.random() * 1.1;
      const targetTravel = maxReach * (0.18 + Math.random() * 1.02);
      const burstSpeed = targetTravel * burstDrag;

      const swirl = (Math.random() - 0.5) * 180;
      const tx = -Math.sin(scatterAngle) * swirl;
      const ty = Math.cos(scatterAngle) * swirl;

      const isLongTrail = (i % trailStride === 0);
      const trailLen = isLongTrail
        ? 4 + ((Math.random() * 3) | 0)
        : (Math.random() < 0.25 ? 2 : 0);

      shards[i] = {
        x: fp.px,
        y: fp.py,
        vx: Math.cos(scatterAngle) * burstSpeed + tx,
        vy: Math.sin(scatterAngle) * burstSpeed + ty,
        burstDrag,
        originCh: fp.ch,
        color: fp.color,
        baseAlpha: Math.max(0.35, fp.alpha),
        fallStart: 0.42 + Math.random() * 0.34,
        fallSpeed: 62 + Math.random() * 120,
        mutateRate: 4.5 + Math.random() * 7.5,
        mutateSeed: Math.floor(Math.random() * MATRIX_LEN),
        maxLife: 2.35 + Math.random() * 1.75,
        trailLen,
        gridBias: 0.55 + Math.random() * 0.45
      };
    }
  }

  function renderBlackhole(scale, globalFade, drawToCanvas = true) {
    const invScale = 1 / scale;
    let lastColor = '';

    ctx.font = fontSpec;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lastFramePoints = [];

    for (let i = 0; i < gridPoints.length; i++) {
      const pt = gridPoints[i];
      const sx = pt.nx * invScale;
      const sy = pt.ny * invScale;
      const sr = pt.screenR * invScale;

      if (sr > 1.2) continue;

      let dx = sx;
      let dy = -sy;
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

      for (let step = 0; step < 56; step++) {
        const r2 = px * px + py * py + pz * pz;
        const r = Math.sqrt(r2);

        if (r < CAPTURE_R) {
          captured = true;
          break;
        }
        if (r > 7.2 && step > 14) break;

        const stepSize = Math.max(0.04, (r - 0.38) * 0.16);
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

      if (!captured && sr < 1.02) {
        const corona =
          Math.exp(-Math.pow(Math.max(0, sr - 0.42) / 0.36, 2)) *
          0.22 *
          (1 - Math.pow(sr / 1.02, 4));
        lum += corona;
      }

      if (lum <= 0.03) continue;

      const finalLum = Math.min(1, lum) * globalFade;
      if (finalLum <= 0.025) continue;

      const charIdx = Math.min(CHAR_LEN - 1, (finalLum * (CHAR_LEN - 1)) | 0);
      const ch = CHARS[charIdx];
      if (ch === ' ') continue;

      const colorIdx = Math.min(255, Math.max(0, (Math.pow(finalLum, 0.9) * 255) | 0));
      const color = PALETTE[colorIdx];

      if (drawToCanvas) {
        if (color !== lastColor) {
          ctx.fillStyle = color;
          lastColor = color;
        }
        ctx.fillText(ch, pt.px, pt.py);
      }

      lastFramePoints.push({ px: pt.px, py: pt.py, ch, color, alpha: Math.min(1, lum * 1.15) });
    }
  }

  function renderShatter(dt) {
    shatterTime += dt;

    const bgAlpha = 1 - smoothstep(BG_FADE_START, BG_FADE_END, shatterTime);
    ctx.clearRect(0, 0, width, height);
    if (bgAlpha > 0.005) {
      ctx.globalAlpha = bgAlpha;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
    }

    if (!profileStarted && shatterTime >= REVEAL_AT) {
      profileStarted = true;
      if (onReveal) onReveal();
    }

    ctx.font = fontSpec;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let lastColor = '';
    let aliveCount = 0;

    for (let i = 0; i < shards.length; i++) {
      const sh = shards[i];
      if (shatterTime >= sh.maxLife) continue;

      const burstDamp = Math.exp(-sh.burstDrag * dt);
      const fallBlend = smoothstep(sh.fallStart, sh.fallStart + 0.42, shatterTime);

      if (fallBlend < 1) {
        sh.vx *= burstDamp;
        sh.vy *= burstDamp;
      }

      if (fallBlend > 0) {
        sh.vx *= Math.exp(-6.5 * fallBlend * dt);
        sh.vy += (sh.fallSpeed - sh.vy) * Math.min(1, (2.8 + 3.2 * fallBlend) * dt);

        const snappedCol = Math.round((sh.x - cellW * 0.5) / cellW) * cellW + cellW * 0.5;
        sh.x += (snappedCol - sh.x) * Math.min(1, fallBlend * sh.gridBias * 3.5 * dt);
      }

      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;

      if (sh.y - sh.trailLen * cellH > height + 20) continue;

      const lifeP = shatterTime / sh.maxLife;
      const fadeIn = lifeP < 0.72 ? 1 : Math.pow(Math.max(0, 1 - (lifeP - 0.72) / 0.28), 1.35);
      const alpha = sh.baseAlpha * fadeIn;
      if (alpha < 0.02) continue;

      aliveCount++;

      const isMatrixMode = shatterTime >= sh.fallStart - 0.08;
      const tick = Math.floor(shatterTime * sh.mutateRate) + sh.mutateSeed;
      const headChar = isMatrixMode ? MATRIX_CHARS[tick % MATRIX_LEN] : sh.originCh;

      if (sh.x >= -cellW && sh.x <= width + cellW && sh.y >= -cellH && sh.y <= height + cellH) {
        const headColor = isMatrixMode ? '#f2f2f2' : sh.color;
        if (headColor !== lastColor) {
          ctx.fillStyle = headColor;
          lastColor = headColor;
        }
        ctx.globalAlpha = Math.min(1, alpha * (isMatrixMode ? 0.95 : 1));
        ctx.fillText(headChar, sh.x, sh.y);
      }

      if (isMatrixMode && sh.trailLen > 0 && fallBlend > 0.15) {
        const trailFade = smoothstep(0.15, 0.75, fallBlend);
        for (let t = 1; t <= sh.trailLen; t++) {
          const ty = sh.y - t * cellH;
          if (ty < -cellH || ty > height + cellH) continue;
          const tailRatio = 1 - t / (sh.trailLen + 1);
          const ta = alpha * trailFade * Math.pow(tailRatio, 1.35) * 0.62;
          if (ta < 0.025) break;

          const tailColor = t <= 2 ? '#c4c4c4' : '#828282';
          if (tailColor !== lastColor) {
            ctx.fillStyle = tailColor;
            lastColor = tailColor;
          }
          ctx.globalAlpha = ta;
          ctx.fillText(MATRIX_CHARS[(tick + t * 7) % MATRIX_LEN], sh.x, ty);
        }
      }
    }

    ctx.globalAlpha = 1;

    if (!completed && (aliveCount === 0 || shatterTime >= SHATTER_MAX_DURATION)) {
      completed = true;
      running = false;
      ctx.clearRect(0, 0, width, height);

      if (!profileStarted) {
        profileStarted = true;
        if (onReveal) onReveal();
      }
      if (onComplete) onComplete();
    }
  }

  function render(now) {
    if (!running) return;

    if (document.hidden) {
      rafId = requestAnimationFrame(render);
      lastTimestamp = now;
      return;
    }

    const dt = Math.min(0.05, (now - lastTimestamp) * 0.001);
    lastTimestamp = now;
    elapsed += dt;

    if (state === 'shattering') {
      renderShatter(dt);
    } else {
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);

      let scale = 1;
      let globalFade = 1;
      let spinRate = 1.15;

      if (state === 'forming') {
        const p = Math.min(1, elapsed / FORM_DURATION);
        const eased = easeOutCubic(p);
        scale = 0.36 + 0.64 * eased;
        globalFade = Math.pow(p, 1.55);
        spinRate = 0.55 + eased * 0.6;
        if (p >= 1) state = 'idle';
      }

      diskSpin += dt * spinRate;
      renderBlackhole(scale, globalFade, true);
    }

    if (running) {
      rafId = requestAnimationFrame(render);
    }
  }

  buildGrid();
  window.addEventListener('resize', buildGrid);
  window.addEventListener('orientationchange', handleOrientation);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (running && state !== 'shattering') buildGrid();
    });
  }
  rafId = requestAnimationFrame(render);

  return {
    triggerCollapse(revealCallback, completeCallback) {
      if (state === 'shattering') return;
      state = 'shattering';
      shatterTime = 0;
      onReveal = revealCallback || null;
      onComplete = completeCallback || null;
      profileStarted = false;
      completed = false;
      if (lastFramePoints.length < 30) {
        renderBlackhole(0.75, 0.75, false);
      }
      buildShatterShards();
    },
    destroy() {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', buildGrid);
      window.removeEventListener('orientationchange', handleOrientation);
      clearTimeout(orientationTimer);
    }
  };
}