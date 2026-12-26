// Splash intro: ASCII black hole -> shatter outward -> assemble into exact live GUI shapes
export function startIntroSequence(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });

  const CHARS = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
  const CHAR_LEN = CHARS.length;
  const ASSEMBLE_GLYPHS = ".:'`^-,;+*~=|\\/01#%&@$";
  const ASSEMBLE_LEN = ASSEMBLE_GLYPHS.length;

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

  // Moderate initial formation + shatter -> GUI assembly -> seamless cross-fade
  const FORM_DURATION = 1.9;
  const SCATTER_END = 0.54;
  const GATHER_END = 1.56;
  const BG_FADE_START = 1.38;
  const BG_FADE_END = 2.02;
  const TOTAL_TRANSITION = 2.32;

  let width = 0;
  let height = 0;
  let cellW = 8;
  let cellH = 14;
  let fontSpec = '13px "Google Sans Code", "Consolas", monospace';
  let guiFontSpec = '11px "Google Sans Code", "Consolas", monospace';
  let gridPoints = [];
  let particles = [];
  let lastFramePoints = [];
  let rafId = null;
  let running = true;

  let state = 'forming';
  let elapsed = 0;
  let diskSpin = 0;
  let transTime = 0;
  let onReveal = null;
  let onComplete = null;
  let revealed = false;
  let completed = false;
  let lastTimestamp = performance.now();
  let orientationTimer = null;

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function shuffleCopy(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function buildGrid() {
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
    guiFontSpec = isMobile
      ? '9px "Google Sans Code", "Consolas", monospace'
      : '11px "Google Sans Code", "Consolas", monospace';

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

  function buildGuiParticles(rawTargets) {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxReach = Math.hypot(cx, cy);

    const src = shuffleCopy(lastFramePoints);
    const targets = shuffleCopy(rawTargets || []);
    const count = Math.max(src.length, targets.length);
    particles = new Array(count);

    for (let i = 0; i < count; i++) {
      const fp = src[i] || null;
      const tp = targets[i] || null;

      const ox = fp ? fp.px : cx + (Math.random() - 0.5) * 140;
      const oy = fp ? fp.py : cy + (Math.random() - 0.5) * 140;

      const dx = ox - cx;
      const dy = oy - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const baseAngle = dist < 18 ? Math.random() * Math.PI * 2 : Math.atan2(dy, dx);

      // ~14% of particles fill the center area so the shatter leaves no hollow donut void
      const isCoreFill = Math.random() < 0.14;
      const scatterAngle = isCoreFill
        ? Math.random() * Math.PI * 2
        : baseAngle + (Math.random() - 0.5) * 1.35;
      const reach = isCoreFill
        ? maxReach * Math.sqrt(Math.random()) * 0.34
        : maxReach * (0.14 + Math.pow(Math.random(), 0.68) * 1.0);

      const sx = cx + Math.cos(scatterAngle) * reach;
      const sy = cy + Math.sin(scatterAngle) * reach;

      const tx = tp ? tp.x : sx + Math.cos(scatterAngle) * 85;
      const ty = tp ? tp.y : sy + Math.sin(scatterAngle) * 85;

      const arcSign = Math.random() < 0.5 ? 1 : -1;
      const arcAmp = (18 + Math.random() * 90) * arcSign;
      const stageDelay = tp && Number.isFinite(tp.delay) ? tp.delay : Math.random() * 0.2;

      particles[i] = {
        ox,
        oy,
        sx,
        sy,
        tx,
        ty,
        hasTarget: Boolean(tp),
        targetCh: tp && tp.ch ? tp.ch : ASSEMBLE_GLYPHS[(Math.random() * ASSEMBLE_LEN) | 0],
        targetBright: Boolean(tp && tp.bright),
        originCh: fp ? fp.ch : ASSEMBLE_GLYPHS[(Math.random() * ASSEMBLE_LEN) | 0],
        originColor: fp ? fp.color : '#c8c8c8',
        baseAlpha: fp ? Math.max(0.32, fp.alpha) : 0.72,
        isBonus: !fp,
        delay: stageDelay + Math.random() * 0.08,
        arcAmp,
        seed: (Math.random() * ASSEMBLE_LEN) | 0,
        mutateRate: 10 + Math.random() * 12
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

  function renderGuiAssembly(dt) {
    transTime += dt;

    const bgAlpha = 1 - smoothstep(BG_FADE_START, BG_FADE_END, transTime);
    ctx.clearRect(0, 0, width, height);
    if (bgAlpha > 0.005) {
      ctx.globalAlpha = bgAlpha;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
    }

    if (!revealed && transTime >= BG_FADE_START) {
      revealed = true;
      if (onReveal) onReveal();
    }

    const overlayFade = transTime > BG_FADE_START + 0.12
      ? 1 - smoothstep(BG_FADE_START + 0.12, TOTAL_TRANSITION, transTime)
      : 1;

    ctx.font = transTime < SCATTER_END ? fontSpec : guiFontSpec;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let lastColor = '';

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      let x;
      let y;
      let alpha;
      let ch;
      let color;

      if (transTime < SCATTER_END) {
        const t = easeOutCubic(Math.min(1, transTime / SCATTER_END));
        x = p.ox + (p.sx - p.ox) * t;
        y = p.oy + (p.sy - p.oy) * t;
        alpha = p.isBonus ? t * 0.72 : p.baseAlpha;
        ch = t > 0.34
          ? ASSEMBLE_GLYPHS[(p.seed + ((transTime * p.mutateRate) | 0)) % ASSEMBLE_LEN]
          : p.originCh;
        color = p.originColor;
      } else {
        const gatherSpan = Math.max(0.45, GATHER_END - SCATTER_END - p.delay * 0.55);
        const rawT = Math.max(0, Math.min(1, (transTime - SCATTER_END - p.delay * 0.45) / gatherSpan));
        const t = easeInOutCubic(rawT);

        const vx = p.tx - p.sx;
        const vy = p.ty - p.sy;
        const len = Math.hypot(vx, vy) || 1;
        const nx = -vy / len;
        const ny = vx / len;
        const arc = Math.sin(t * Math.PI) * p.arcAmp;

        x = p.sx + vx * t + nx * arc;
        y = p.sy + vy * t + ny * arc;

        if (p.hasTarget) {
          alpha = (p.isBonus ? 0.45 + 0.55 * t : p.baseAlpha * (0.8 + 0.2 * t)) * overlayFade;
          ch = rawT > 0.72
            ? p.targetCh
            : ASSEMBLE_GLYPHS[(p.seed + ((transTime * p.mutateRate) | 0)) % ASSEMBLE_LEN];
          color = rawT > 0.65
            ? (p.targetBright ? '#ffffff' : '#cfcfcf')
            : '#b4b4b4';
        } else {
          alpha = p.baseAlpha * Math.pow(1 - t, 1.45) * 0.55 * overlayFade;
          ch = '.';
          color = '#888888';
        }
      }

      if (x < -16 || x > width + 16 || y < -16 || y > height + 16) continue;
      if (alpha < 0.025) continue;

      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }
      ctx.globalAlpha = alpha;
      ctx.fillText(ch, x, y);
    }

    ctx.globalAlpha = 1;

    if (!completed && transTime >= TOTAL_TRANSITION) {
      completed = true;
      running = false;
      ctx.clearRect(0, 0, width, height);

      if (!revealed) {
        revealed = true;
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
      renderGuiAssembly(dt);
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
        scale = 0.44 + 0.56 * eased;
        globalFade = Math.pow(p, 1.25);
        spinRate = 0.65 + eased * 0.5;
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
    triggerCollapse(targets, revealCallback, completeCallback) {
      if (state === 'shattering') return;
      state = 'shattering';
      transTime = 0;
      onReveal = revealCallback || null;
      onComplete = completeCallback || null;
      revealed = false;
      completed = false;
      if (lastFramePoints.length < 30) {
        renderBlackhole(0.85, 0.9, false);
      }
      buildGuiParticles(targets);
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