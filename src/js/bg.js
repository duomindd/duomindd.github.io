// Main background: 3 switchable ASCII scenes (Black Hole, Mint [薄荷], Capsule Message Jar)
// Starts on a random scene different from the previous visit; click to shatter & cascade
// top-to-bottom where each row comes alive only as its particles arrive.
export function startMintBackground(canvas) {
  const ctx = canvas.getContext('2d');

  const CHARS = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
  const CHAR_LEN = CHARS.length;
  const MORPH_GLYPHS = ".:'`^-,;+*~=|\\/01#%&@$";
  const MORPH_LEN = MORPH_GLYPHS.length;
  const MOTE_CHARS = ['.', "'", '`', '*', '+', ':'];

  const PALETTE = new Array(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const v = Math.round(125 + 130 * Math.pow(t, 0.82));
    const a = (0.14 + t * 0.72).toFixed(3);
    PALETTE[i] = `rgba(${v},${v},${v},${a})`;
  }

  const SCENES = ['blackhole', 'mint', 'capsule'];
  const STORAGE_KEY = 'mindd_last_bg_scene';

  function saveLastScene(idx) {
    try {
      localStorage.setItem(STORAGE_KEY, String(idx));
    } catch (_) {}
  }

  function pickInitialSceneIndex() {
    let prevIdx = -1;
    try {
      const saved = parseInt(localStorage.getItem(STORAGE_KEY), 10);
      if (Number.isInteger(saved) && saved >= 0 && saved < SCENES.length) {
        prevIdx = saved;
      }
    } catch (_) {}

    const pool = [];
    for (let i = 0; i < SCENES.length; i++) {
      if (i !== prevIdx) pool.push(i);
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    saveLastScene(chosen);
    return chosen;
  }

  const IDLE_FRAME_INTERVAL_MS = 32;
  const LIVE_SAMPLE_INTERVAL_MS = 32;
  const MORPH_BASE_DUR = 0.86;
  const MORPH_ROW_SPAN_DUR = 0.60;
  const MORPH_MAX_DURATION = 1.56;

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

  const MINT_LEAVES = [
    { ay: 0.56, side: -1, angle: 0.32, len: 0.86, halfW: 0.31, phase: 0.2 },
    { ay: 0.56, side:  1, angle: 0.32, len: 0.86, halfW: 0.31, phase: 0.7 },
    { ay: 0.16, side: -1, angle: 0.46, len: 0.94, halfW: 0.33, phase: 1.3 },
    { ay: 0.16, side:  1, angle: 0.46, len: 0.94, halfW: 0.33, phase: 1.8 },
    { ay: -0.24, side: -1, angle: 0.68, len: 0.78, halfW: 0.28, phase: 2.4 },
    { ay: -0.24, side:  1, angle: 0.68, len: 0.78, halfW: 0.28, phase: 2.9 },
    { ay: -0.56, side: -1, angle: 0.94, len: 0.54, halfW: 0.21, phase: 3.5 },
    { ay: -0.56, side:  1, angle: 0.94, len: 0.54, halfW: 0.21, phase: 4.0 },
    { ay: -0.68, side:  0, angle: Math.PI * 0.5, len: 0.42, halfW: 0.155, phase: 4.6 }
  ];

  const MINT_MOTES = Array.from({ length: 14 }, (_, i) => ({
    baseX: ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 1.9 - 0.95,
    baseY: ((i / 14) * 2.0) - 1.0,
    speed: 0.08 + (i % 4) * 0.025,
    swayAmp: 0.05 + (i % 3) * 0.03,
    phase: i * 1.37,
    ch: MOTE_CHARS[i % MOTE_CHARS.length],
    lum: 0.32 + (i % 3) * 0.16
  }));

  const CAPSULES = [
    { x: -0.31, y: 0.74, ang: -0.18, hl: 0.082, rad: 0.064, flip: 1, phase: 0.2, floatAmp: 0.004 },
    { x: -0.01, y: 0.76, ang:  0.08, hl: 0.088, rad: 0.065, flip: -1, phase: 1.1, floatAmp: 0.004 },
    { x:  0.30, y: 0.73, ang:  0.24, hl: 0.082, rad: 0.063, flip: 1, phase: 2.0, floatAmp: 0.004 },
    { x: -0.35, y: 0.54, ang:  0.54, hl: 0.078, rad: 0.062, flip: -1, phase: 0.8, floatAmp: 0.007 },
    { x: -0.09, y: 0.57, ang: -0.38, hl: 0.085, rad: 0.064, flip: 1, phase: 1.9, floatAmp: 0.008 },
    { x:  0.19, y: 0.55, ang: -0.14, hl: 0.082, rad: 0.063, flip: -1, phase: 2.7, floatAmp: 0.007 },
    { x:  0.38, y: 0.48, ang:  1.02, hl: 0.074, rad: 0.060, flip: 1, phase: 3.4, floatAmp: 0.006 },
    { x: -0.22, y: 0.36, ang: -0.66, hl: 0.080, rad: 0.062, flip: 1, phase: 1.4, floatAmp: 0.012 },
    { x:  0.06, y: 0.37, ang:  0.46, hl: 0.084, rad: 0.063, flip: -1, phase: 2.5, floatAmp: 0.012 },
    { x:  0.29, y: 0.31, ang: -0.52, hl: 0.076, rad: 0.060, flip: 1, phase: 3.9, floatAmp: 0.011 },
    { x: -0.07, y: 0.12, ang: -0.26, hl: 0.090, rad: 0.065, flip: -1, phase: 0.5, floatAmp: 0.030, floatSpd: 1.05 }
  ];

  const CAPSULE_MOTES = Array.from({ length: 12 }, (_, i) => ({
    baseX: (i % 2 === 0 ? -1 : 1) * (0.64 + (i % 4) * 0.09),
    baseY: ((i / 12) * 1.9) - 0.95,
    speed: 0.06 + (i % 3) * 0.022,
    swayAmp: 0.04 + (i % 2) * 0.025,
    phase: i * 1.63,
    ch: MOTE_CHARS[i % MOTE_CHARS.length],
    lum: 0.30 + (i % 3) * 0.15
  }));

  let w = 0;
  let h = 0;
  let lastW = 0;
  let lastH = 0;
  let lastDpr = 0;
  let cachedSafeTop = 0;
  let cellW = 8.5;
  let cellH = 14.5;
  let cols = 0;
  let rows = 0;
  let curCx = 0;
  let curCy = 0;
  let curRadiusPx = 220;
  let curIsStacked = false;
  let fontSpec = '600 13px "Google Sans Code", "Consolas", monospace';
  let gridPoints = [];

  let sceneIdx = pickInitialSceneIndex();
  let nextSceneIdx = sceneIdx;
  let mode = 'idle';
  let morphTime = 0;
  let morphParticles = [];
  let liveTargetPoints = [];
  let lastLiveSampleT = 0;
  let lastRenderedPoints = [];

  let rafId = null;
  let resizeRafId = null;
  let running = true;
  let orientationTimer = null;

  let lastT = performance.now();
  let lastDrawT = 0;
  let elapsed = 0;
  let diskSpin = 0;
  let mintTime = 0;
  let capsuleTime = 0;
  let currentFade = 0;

  const stackedQuery = window.matchMedia('(max-width: 860px), (max-aspect-ratio: 105/100) and (min-height: 501px)');
  const shortLandscapeQuery = window.matchMedia('(max-height: 500px) and (orientation: landscape)');

  function easeBurstToSettle(t) {
    return 1 - Math.pow(1 - t, 1.55);
  }

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function quadBezier(p0, p1, p2, t) {
    const inv = 1 - t;
    return inv * inv * p0 + 2 * inv * t * p1 + t * t * p2;
  }

  function advanceSceneClock(sceneName, dt) {
    if (sceneName === 'blackhole') diskSpin += dt * 0.72;
    else if (sceneName === 'mint') mintTime += dt;
    else if (sceneName === 'capsule') capsuleTime += dt;
  }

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

  function sampleBlackhole() {
    const pts = [];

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
      const clampedLum = Math.min(1, lum);
      const charIdx = Math.min(CHAR_LEN - 1, (clampedLum * (CHAR_LEN - 1)) | 0);
      const ch = CHARS[charIdx];
      if (ch === ' ') continue;

      pts.push({
        px: pt.px,
        py: pt.py,
        ch,
        colorIdx: Math.min(255, Math.max(0, (clampedLum * 255) | 0)),
        lum: clampedLum
      });
    }

    return pts;
  }

  function mintStemX(ny, breeze) {
    const heightRatio = Math.max(0, Math.min(1, (0.98 - ny) / 1.72));
    return (
      Math.sin((ny + 0.1) * 2.15) * 0.055 +
      breeze * Math.pow(heightRatio, 1.35) * 0.085
    );
  }

  function sampleMint() {
    const pts = [];
    const breeze = Math.sin(mintTime * 1.15);

    const leaves = MINT_LEAVES.map(lf => {
      const sway = Math.sin(mintTime * 1.35 + lf.phase) * 0.065;
      const ax = mintStemX(lf.ay, breeze);
      const ay = lf.ay;
      const dirAngle = lf.side === 0
        ? -Math.PI * 0.5 + sway * 0.9
        : (lf.side > 0 ? -lf.angle : Math.PI + lf.angle) + sway * (lf.side || 1);
      const ux = Math.cos(dirAngle);
      const uy = Math.sin(dirAngle);
      return { ...lf, ax, ay, ux, uy, px: -uy, py: ux };
    });

    for (let i = 0; i < gridPoints.length; i++) {
      const pt = gridPoints[i];
      const nx = pt.nx;
      const ny = pt.ny;

      let lum = 0;

      if (ny >= -0.70 && ny <= 0.98) {
        const sx = mintStemX(ny, breeze);
        const dx = Math.abs(nx - sx);
        const stemW = 0.022 + (ny + 0.70) * 0.011;
        if (dx <= stemW) {
          const ridge = 1 - dx / stemW;
          const tipFade = smoothstep(0.98, 0.80, ny);
          lum = Math.max(lum, (0.50 + 0.46 * ridge) * tipFade);
        }
      }

      for (let l = 0; l < leaves.length; l++) {
        const lf = leaves[l];
        const rx = nx - lf.ax;
        const ry = ny - lf.ay;
        const u = rx * lf.ux + ry * lf.uy;
        if (u < -0.02 || u > lf.len * 1.03) continue;

        const t = Math.max(0, Math.min(1, u / lf.len));
        const v = rx * lf.px + ry * lf.py;

        const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.78);
        const serration = 1.0 + 0.095 * Math.sin(t * Math.PI * 12.0) * (1.0 - Math.abs(t - 0.48) * 1.35);
        const hw = lf.halfW * env * serration;
        if (hw <= 0.008) continue;

        const d = Math.abs(v) / hw;
        if (d > 1.0) continue;

        const midrib = d < 0.14 ? (1 - d / 0.14) * 0.34 : 0;
        const veinCoord = (t * 8.5 - (Math.abs(v) / lf.halfW) * 2.1) * Math.PI * 2;
        const vein = Math.pow(Math.max(0, Math.sin(veinCoord)), 7.0) * (1 - d * 0.45) * 0.30;
        const rim = smoothstep(0.76, 0.96, d) * 0.30;
        const shade = 0.24 + 0.36 * (1 - d * d) + (v >= 0 ? 0.08 : -0.03);
        const tipGlow = t > 0.85 ? (t - 0.85) * 0.6 : 0;

        const leafLum = Math.min(1, shade + midrib + vein + rim + tipGlow);
        if (leafLum > lum) lum = leafLum;
      }

      if (lum <= 0.05) continue;
      const clampedLum = Math.min(1, lum);
      const charIdx = Math.min(CHAR_LEN - 1, (clampedLum * (CHAR_LEN - 1)) | 0);
      const ch = CHARS[charIdx];
      if (ch === ' ') continue;

      pts.push({
        px: pt.px,
        py: pt.py,
        ch,
        colorIdx: Math.min(255, Math.max(0, (clampedLum * 255) | 0)),
        lum: clampedLum
      });
    }

    for (let m = 0; m < MINT_MOTES.length; m++) {
      const mt = MINT_MOTES[m];
      const progress = ((mt.baseY - mintTime * mt.speed) + 3.0) % 2.15 - 1.05;
      const mx = mt.baseX + Math.sin(mintTime * 0.9 + mt.phase) * mt.swayAmp;
      const my = progress;

      const edgeFade = smoothstep(-1.05, -0.75, my) * smoothstep(1.08, 0.72, my);
      const twinkle = 0.6 + 0.4 * Math.sin(mintTime * 2.4 + mt.phase);
      const ml = mt.lum * edgeFade * twinkle;
      if (ml <= 0.06) continue;

      const px = curCx + mx * curRadiusPx;
      const py = curCy + my * curRadiusPx;
      if (px < 0 || px > w || py < 0 || py > h) continue;

      pts.push({
        px,
        py,
        ch: mt.ch,
        colorIdx: Math.min(255, Math.max(0, (ml * 255) | 0)),
        lum: ml
      });
    }

    return pts;
  }

  function jarHalfWidth(ny) {
    if (ny < -0.74 || ny > 0.92) return -1;
    if (ny < -0.63) return 0.305;
    if (ny < -0.47) return 0.215;
    if (ny < -0.19) {
      const t = (ny + 0.47) / 0.28;
      return 0.215 + (0.565 - 0.215) * (0.5 - 0.5 * Math.cos(Math.PI * t));
    }
    if (ny <= 0.78) return 0.565;
    const cr = 0.14;
    const dy = ny - 0.78;
    return (0.565 - cr) + Math.sqrt(Math.max(0, cr * cr - dy * dy));
  }

  function sampleCapsuleJar() {
    const pts = [];
    const tagSway = Math.sin(capsuleTime * 1.1) * 0.025;

    const liveCaps = CAPSULES.map(c => {
      const spd = c.floatSpd || 0.75;
      const dy = Math.sin(capsuleTime * spd + c.phase) * c.floatAmp;
      const da = Math.cos(capsuleTime * spd * 0.8 + c.phase) * (c.floatAmp > 0.02 ? 0.09 : 0.02);
      const ang = c.ang + da;
      return {
        x: c.x,
        y: c.y + dy,
        hl: c.hl,
        rad: c.rad,
        flip: c.flip,
        cosA: Math.cos(ang),
        sinA: Math.sin(ang)
      };
    });

    const tagAnchorX = 0.23;
    const tagAnchorY = -0.56;
    const tagCenterX = 0.36 + tagSway;
    const tagCenterY = -0.27;
    const tagAngle = 0.16 + tagSway * 2.2;
    const tCos = Math.cos(tagAngle);
    const tSin = Math.sin(tagAngle);

    for (let i = 0; i < gridPoints.length; i++) {
      const pt = gridPoints[i];
      const nx = pt.nx;
      const ny = pt.ny;
      const ax = Math.abs(nx);

      let lum = 0;

      if (ny >= -0.95 && ny <= -0.71) {
        const t = (ny + 0.95) / 0.24;
        const corkHW = 0.245 - t * 0.032;
        if (ax <= corkHW) {
          const edge = smoothstep(corkHW - 0.045, corkHW, ax);
          const topRim = ny < -0.90 ? 0.32 : 0;
          const grain = 0.45 + 0.16 * Math.sin(ny * 62 + nx * 14) + 0.08 * Math.cos(nx * 28 - ny * 18);
          lum = Math.max(lum, Math.min(0.95, grain + edge * 0.26 + topRim));
        }
      }

      if (ny >= -0.60 && ny <= -0.53 && ax <= 0.255) {
        const twineBand = 1 - Math.abs(ny + 0.565) / 0.035;
        const weave = 0.68 + 0.28 * Math.sin(nx * 46);
        lum = Math.max(lum, (0.50 + 0.40 * twineBand) * weave);
      }

      if (nx > 0.20 && nx < 0.58 && ny > -0.59 && ny < -0.10) {
        const sx0 = tagAnchorX;
        const sy0 = tagAnchorY;
        const sx1 = tagCenterX - (-0.095) * tSin;
        const sy1 = tagCenterY + (-0.095) * tCos;
        const sdx = sx1 - sx0;
        const sdy = sy1 - sy0;
        const sl2 = sdx * sdx + sdy * sdy || 1;
        const st = Math.max(0, Math.min(1, ((nx - sx0) * sdx + (ny - sy0) * sdy) / sl2));
        const sd = Math.hypot(nx - (sx0 + sdx * st), ny - (sy0 + sdy * st));
        if (sd < 0.018) {
          lum = Math.max(lum, 0.76);
        }

        const tx = (nx - tagCenterX) * tCos + (ny - tagCenterY) * tSin;
        const ty = -(nx - tagCenterX) * tSin + (ny - tagCenterY) * tCos;
        if (Math.abs(tx) <= 0.075 && Math.abs(ty) <= 0.105) {
          const border = Math.abs(tx) > 0.056 || Math.abs(ty) > 0.084;
          const writing = Math.abs(tx) < 0.044 && (
            Math.abs(ty + 0.03) < 0.012 ||
            Math.abs(ty - 0.01) < 0.012 ||
            Math.abs(ty - 0.05) < 0.012
          );
          lum = Math.max(lum, border ? 0.88 : (writing ? 0.78 : 0.24));
        }
      }

      const hw = jarHalfWidth(ny);
      if (hw > 0 && ax <= hw + 0.025) {
        const wallDist = hw - ax;
        const onRim = wallDist >= -0.025 && wallDist <= 0.042;
        const onLip = ny >= -0.74 && ny <= -0.63 && ax <= hw;
        const onFloor = ny >= 0.855 && ny <= 0.92 && ax <= hw;

        if (onRim) {
          const rimStrength = 1 - Math.abs(wallDist - 0.008) / 0.038;
          lum = Math.max(lum, 0.45 + 0.52 * Math.max(0, rimStrength));
        }
        if (onLip) {
          const lipEdge = Math.abs(ny + 0.72) < 0.02 || Math.abs(ny + 0.645) < 0.02;
          lum = Math.max(lum, lipEdge ? 0.88 : 0.36);
        }
        if (onFloor) {
          const baseGlow = 0.54 + 0.38 * (1 - Math.abs(ny - 0.89) / 0.035);
          lum = Math.max(lum, baseGlow);
        }

        if (ax < hw - 0.03 && ny > -0.62 && ny < 0.87) {
          let innerLum = 0.08;

          let hitCap = false;
          for (let c = liveCaps.length - 1; c >= 0; c--) {
            const cap = liveCaps[c];
            const dx = nx - cap.x;
            const dy = ny - cap.y;
            const u = dx * cap.cosA + dy * cap.sinA;
            const v = -dx * cap.sinA + dy * cap.cosA;
            const cu = Math.max(-cap.hl, Math.min(cap.hl, u));
            const dist = Math.hypot(u - cu, v);

            if (dist <= cap.rad) {
              hitCap = true;
              const dNorm = dist / cap.rad;
              const isSeam = Math.abs(u) < 0.015;
              const isBrightHalf = u * cap.flip >= 0;
              const pillRim = smoothstep(0.68, 0.96, dNorm) * 0.28;
              const pillShine = v < -cap.rad * 0.2 && dNorm < 0.66 ? 0.20 : 0;

              let cLum = (isBrightHalf ? 0.65 : 0.32) + pillRim + pillShine;
              if (isSeam) cLum = 0.98;
              innerLum = Math.min(1, cLum);
              break;
            } else if (dist <= cap.rad + 0.016 && ny > 0.02) {
              innerLum = 0.02;
              break;
            }
          }

          if (ny >= -0.22 && ny <= 0.72) {
            const shineCenter = -0.39;
            const shineDist = Math.abs(nx - shineCenter);
            if (shineDist < 0.042) {
              const sFade = smoothstep(-0.22, -0.05, ny) * smoothstep(0.72, 0.50, ny);
              const shine = (1 - shineDist / 0.042) * 0.44 * sFade;
              innerLum = hitCap ? Math.min(1, innerLum + shine * 0.35) : Math.max(innerLum, shine);
            }
          }

          if (ny >= -0.45 && ny <= -0.18 && nx < -0.18 && !hitCap) {
            const sd = Math.abs((hw - ax) - 0.10);
            if (sd < 0.05) {
              innerLum = Math.max(innerLum, (1 - sd / 0.05) * 0.36);
            }
          }

          if (!hitCap) {
            const starX = 0.15 + Math.sin(capsuleTime * 0.9) * 0.04;
            const starY = -0.06 + Math.cos(capsuleTime * 1.2) * 0.035;
            const sd = Math.hypot(nx - starX, ny - starY);
            if (sd < 0.075) {
              const pulse = 0.7 + 0.3 * Math.sin(capsuleTime * 2.8);
              innerLum = Math.max(innerLum, (1 - sd / 0.075) * 0.88 * pulse);
            }
          }

          lum = Math.max(lum, innerLum);
        }
      }

      if (lum <= 0.06) continue;
      const clampedLum = Math.min(1, lum);
      const charIdx = Math.min(CHAR_LEN - 1, (clampedLum * (CHAR_LEN - 1)) | 0);
      const ch = CHARS[charIdx];
      if (ch === ' ') continue;

      pts.push({
        px: pt.px,
        py: pt.py,
        ch,
        colorIdx: Math.min(255, Math.max(0, (clampedLum * 255) | 0)),
        lum: clampedLum
      });
    }

    for (let m = 0; m < CAPSULE_MOTES.length; m++) {
      const mt = CAPSULE_MOTES[m];
      const progress = ((mt.baseY - capsuleTime * mt.speed) + 3.0) % 2.1 - 1.05;
      const mx = mt.baseX + Math.sin(capsuleTime * 0.85 + mt.phase) * mt.swayAmp;
      const my = progress;

      const edgeFade = smoothstep(-1.05, -0.72, my) * smoothstep(1.05, 0.72, my);
      const twinkle = 0.55 + 0.45 * Math.sin(capsuleTime * 2.2 + mt.phase);
      const ml = mt.lum * edgeFade * twinkle;
      if (ml <= 0.06) continue;

      const px = curCx + mx * curRadiusPx;
      const py = curCy + my * curRadiusPx;
      if (px < 0 || px > w || py < 0 || py > h) continue;

      pts.push({
        px,
        py,
        ch: mt.ch,
        colorIdx: Math.min(255, Math.max(0, (ml * 255) | 0)),
        lum: ml
      });
    }

    return pts;
  }

  function sampleScene(name) {
    if (name === 'mint') return sampleMint();
    if (name === 'capsule') return sampleCapsuleJar();
    return sampleBlackhole();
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

  // Strictly locked arrival: each row stays hidden until its flying particles arrive,
  // then immediately comes alive & animates from top to bottom.
  function startSceneMorph() {
    if (mode === 'morphing' || !running) return;

    const fromRaw = lastRenderedPoints.length > 0 ? lastRenderedPoints : sampleScene(SCENES[sceneIdx]);
    nextSceneIdx = (sceneIdx + 1) % SCENES.length;
    saveLastScene(nextSceneIdx);
    const toRaw = sampleScene(SCENES[nextSceneIdx]);
    liveTargetPoints = toRaw;
    lastLiveSampleT = 0;

    const fromPts = shuffleCopy(fromRaw);
    const toPts = shuffleCopy(toRaw);

    const maxScatter = Math.min(Math.max(w, h) * 0.48, curRadiusPx * 2.4);
    const topEdge = curCy - curRadiusPx;
    const spanY = Math.max(1, curRadiusPx * 2);
    const count = Math.max(fromPts.length, toPts.length);
    morphParticles = new Array(count);

    for (let i = 0; i < count; i++) {
      const fp = fromPts[i] || null;
      const tp = toPts[i] || null;

      const ox = fp ? fp.px : curCx + (Math.random() - 0.5) * curRadiusPx * 1.4;
      const oy = fp ? fp.py : curCy + (Math.random() - 0.5) * curRadiusPx * 1.4;

      const dx = ox - curCx;
      const dy = oy - curCy;
      const dist = Math.hypot(dx, dy) || 1;
      const baseAng = dist < 16 ? Math.random() * Math.PI * 2 : Math.atan2(dy, dx);

      const isCoreFill = Math.random() < 0.16;
      const ang = isCoreFill
        ? Math.random() * Math.PI * 2
        : baseAng + (Math.random() - 0.5) * 1.2;
      const reach = isCoreFill
        ? maxScatter * Math.sqrt(Math.random()) * 0.42
        : maxScatter * (0.30 + Math.pow(Math.random(), 0.72) * 1.08);

      const cpx = curCx + Math.cos(ang) * reach;
      const cpy = curCy + Math.sin(ang) * reach;

      const tx = tp ? tp.px : cpx + Math.cos(ang) * 70;
      const ty = tp ? tp.py : cpy + Math.sin(ang) * 70;

      const yNorm = Math.max(0, Math.min(1, (ty - topEdge) / spanY));
      const duration = tp
        ? MORPH_BASE_DUR + yNorm * MORPH_ROW_SPAN_DUR + Math.random() * 0.04
        : 0.70 + Math.random() * 0.24;

      morphParticles[i] = {
        ox,
        oy,
        cpx,
        cpy,
        tx,
        ty,
        duration,
        hasTarget: Boolean(tp),
        startCh: fp ? fp.ch : MORPH_GLYPHS[(Math.random() * MORPH_LEN) | 0],
        endCh: tp ? tp.ch : '.',
        startColorIdx: fp ? fp.colorIdx : 120,
        endColorIdx: tp ? tp.colorIdx : 40,
        startAlpha: fp ? 1 : 0,
        seed: (Math.random() * MORPH_LEN) | 0
      };
    }

    mode = 'morphing';
    morphTime = 0;
    lastDrawT = 0;
  }

  function drawMorphFrame(now) {
    ctx.font = fontSpec;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.clearRect(0, 0, w, h);

    if (lastLiveSampleT === 0 || now - lastLiveSampleT >= LIVE_SAMPLE_INTERVAL_MS) {
      lastLiveSampleT = now;
      liveTargetPoints = sampleScene(SCENES[nextSceneIdx]);
    }

    const fade = currentFade;
    const topEdge = curCy - curRadiusPx;
    const spanY = Math.max(1, curRadiusPx * 2);
    let lastColor = '';

    // Pass 1: Live destination row stays COMPLETELY hidden (alpha 0) until its particles arrive (0.86 -> 1.0)
    for (let i = 0; i < liveTargetPoints.length; i++) {
      const pt = liveTargetPoints[i];
      const yNorm = Math.max(0, Math.min(1, (pt.py - topEdge) / spanY));
      const rowArriveTime = MORPH_BASE_DUR + yNorm * MORPH_ROW_SPAN_DUR;
      const cellProgress = morphTime / rowArriveTime;
      if (cellProgress < 0.86) continue;

      const liveAlpha = smoothstep(0.86, 1.0, cellProgress) * fade;
      if (liveAlpha <= 0.025) continue;

      const color = PALETTE[pt.colorIdx];
      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }
      ctx.globalAlpha = liveAlpha;
      ctx.fillText(pt.ch, pt.px, pt.py);
    }

    // Pass 2: Flying Bezier particles land & melt seamlessly right at 0.84 -> 1.0
    for (let i = 0; i < morphParticles.length; i++) {
      const p = morphParticles[i];
      const rawT = Math.max(0, Math.min(1, morphTime / p.duration));
      if (rawT >= 1) continue;

      const u = easeBurstToSettle(rawT);
      const x = quadBezier(p.ox, p.cpx, p.tx, u);
      const y = quadBezier(p.oy, p.cpy, p.ty, u);

      let alpha;
      let ch;
      let colorIdx;

      if (p.hasTarget) {
        const meltOut = 1 - smoothstep(0.84, 1.0, rawT);
        alpha = (p.startAlpha === 0 ? smoothstep(0.0, 0.28, rawT) * 0.92 : 1) * meltOut;
        ch = rawT > 0.72
          ? p.endCh
          : (rawT < 0.15
            ? p.startCh
            : MORPH_GLYPHS[(p.seed + ((morphTime * 16) | 0)) % MORPH_LEN]);
        colorIdx = Math.round(p.startColorIdx * (1 - rawT) + p.endColorIdx * rawT);
      } else {
        alpha = Math.pow(1 - rawT, 1.45) * 0.72;
        ch = rawT < 0.25 ? p.startCh : '.';
        colorIdx = p.startColorIdx;
      }

      if (x < -cellW || x > w + cellW || y < -cellH || y > h + cellH) continue;
      const finalAlpha = alpha * fade;
      if (finalAlpha <= 0.03) continue;

      const color = PALETTE[Math.min(255, Math.max(0, colorIdx))];
      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }
      ctx.globalAlpha = finalAlpha;
      ctx.fillText(ch, x, y);
    }

    ctx.globalAlpha = 1;

    if (morphTime >= MORPH_MAX_DURATION) {
      sceneIdx = nextSceneIdx;
      lastRenderedPoints = liveTargetPoints;
      mode = 'idle';
      morphParticles = [];
      liveTargetPoints = [];
      lastDrawT = 0;
      drawIdleFrame();
    }
  }

  function drawIdleFrame() {
    if (w <= 0 || h <= 0) return;

    ctx.font = fontSpec;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.clearRect(0, 0, w, h);

    const fade = currentFade;
    if (fade <= 0.005) return;

    const pts = sampleScene(SCENES[sceneIdx]);
    lastRenderedPoints = pts;

    let lastColor = '';
    ctx.globalAlpha = fade;

    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const color = PALETTE[pt.colorIdx];
      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }
      ctx.fillText(pt.ch, pt.px, pt.py);
    }

    ctx.globalAlpha = 1;
  }

  function buildGrid(remeasureSafe = false) {
    if (mode === 'morphing') {
      sceneIdx = nextSceneIdx;
      mode = 'idle';
      morphParticles = [];
      liveTargetPoints = [];
    }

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

    const layout = computeLayout();
    curCx = layout.cx;
    curCy = layout.cy;
    curRadiusPx = layout.radiusPx;
    curIsStacked = layout.isStacked;
    const compact = layout.isStacked || layout.isShortLandscape || w <= 760;

    cellW = compact ? 5.5 : 8.5;
    cellH = compact ? 9.5 : 14.5;
    fontSpec = compact
      ? '600 9.5px "Google Sans Code", "Consolas", monospace'
      : '600 13px "Google Sans Code", "Consolas", monospace';

    cols = Math.floor(w / cellW);
    rows = Math.floor(h / cellH);

    gridPoints = [];
    for (let r = 0; r < rows; r++) {
      const py = r * cellH + cellH * 0.5;
      const ny = (py - curCy) / curRadiusPx;
      if (Math.abs(ny) > 1.25) continue;

      for (let c = 0; c < cols; c++) {
        const px = c * cellW + cellW * 0.5;
        const nx = (px - curCx) / curRadiusPx;
        const sr = Math.sqrt(nx * nx + ny * ny);
        if (sr > 1.24) continue;

        gridPoints.push({ px, py, nx, ny, sr });
      }
    }

    drawIdleFrame();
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
      if (running && mode !== 'morphing') buildGrid(false);
    });
  }

  function loop(now) {
    if (!running) return;

    if (document.hidden) {
      rafId = requestAnimationFrame(loop);
      lastT = now;
      return;
    }

    const isMorphing = mode === 'morphing';
    if (isMorphing || now - lastDrawT >= IDLE_FRAME_INTERVAL_MS) {
      const dt = Math.min(0.06, (now - lastT) * 0.001);
      lastT = now;
      lastDrawT = now;
      elapsed += dt;

      const fadeIn = Math.min(1, elapsed / 1.4);
      currentFade = fadeIn * fadeIn * (3 - 2 * fadeIn);

      if (isMorphing) {
        morphTime += dt;
        advanceSceneClock(SCENES[nextSceneIdx], dt);
        drawMorphFrame(now);
      } else {
        advanceSceneClock(SCENES[sceneIdx], dt);
        drawIdleFrame();
      }
    }

    rafId = requestAnimationFrame(loop);
  }

  rafId = requestAnimationFrame(loop);

  return {
    refresh: () => buildGrid(false),
    hitTest(clientX, clientY) {
      const dist = Math.hypot(clientX - curCx, clientY - curCy);
      return dist <= (curIsStacked ? Math.max(curRadiusPx * 1.5, 165) : curRadiusPx * 1.3);
    },
    nextScene: startSceneMorph,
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