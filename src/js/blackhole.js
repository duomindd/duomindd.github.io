export function startBlackholeAnimation(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });

  const CHARS = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
  const CHAR_LEN = CHARS.length;
  const DUST_CHARS = ['.', ',', ':', "'", '`', '*', '-'];

  const CELL_W = 8;
  const CELL_H = 14;

  // Bảng 256 màu Monochrome thuần túy
  const PALETTE = new Array(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const v = Math.round(42 + 213 * Math.pow(t, 0.92));
    PALETTE[i] = `rgb(${v},${v},${v})`;
  }

  // Thông số vật lý hố đen dùng chung toàn file
  const ROLL = 0.35;
  const PITCH = 0.16;
  const CAM_DIST = 5.2;
  const FOCAL = 2.4;
  const RS = 0.35;
  const CAPTURE_R = 0.49;
  const DISK_INNER = 0.90;
  const DISK_OUTER = 2.38;

  const FORM_DURATION = 3.4;    // Từ từ hiện ra trong 3.4 giây
  const SHATTER_DURATION = 1.75; // Thời gian hiệu ứng tan vỡ chạy trọn vẹn

  let width = 0;
  let height = 0;
  let gridPoints = [];
  let lastFramePoints = [];
  let shards = [];
  let rafId = null;
  let running = true;

  let state = 'forming'; // 'forming' | 'idle' | 'shattering'
  let elapsed = 0;
  let diskSpin = 0;
  let shatterTime = 0;
  let onShatterDone = null;
  let lastTimestamp = performance.now();

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function hash1(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  function buildGrid() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '13px "JetBrains Mono", "Consolas", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const cols = Math.floor(width / CELL_W);
    const rows = Math.floor(height / CELL_H);
    const radiusPx = Math.min(width, height) * 0.35;

    gridPoints = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = c * CELL_W + CELL_W * 0.5;
        const py = r * CELL_H + CELL_H * 0.5;
        const nx = (px - width * 0.5) / radiusPx;
        const ny = (py - height * 0.5) / radiusPx;
        const screenR = Math.sqrt(nx * nx + ny * ny);
        if (screenR > 1.25) continue;

        gridPoints.push({ px, py, nx, ny, screenR });
      }
    }
  }

  // Tạo các mảng vỡ ký tự ASCII ngay tại đúng vị trí hố đen lúc người dùng bấm
  function buildShatterShards() {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxDim = Math.max(width, height);
    const SECTOR_COUNT = 16;

    // Tạo vận tốc riêng cho từng mảng nứt để vỡ thành từng cụm sắc nét
    const sectorMeta = Array.from({ length: SECTOR_COUNT }, (_, s) => ({
      delay: hash1(s + 1) * 0.16,
      speedMul: 0.72 + hash1(s + 19) * 0.95,
      angBias: (hash1(s + 37) - 0.5) * 0.28,
      driftY: (hash1(s + 53) - 0.3) * 75
    }));

    shards = [];
    for (let i = 0; i < lastFramePoints.length; i++) {
      const fp = lastFramePoints[i];
      const dx = fp.px - cx;
      const dy = fp.py - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const normDist = dist / (maxDim * 0.35);

      const baseAng = Math.atan2(dy, dx);
      const sectorIdx = Math.floor(((baseAng + Math.PI) / (Math.PI * 2)) * SECTOR_COUNT) % SECTOR_COUNT;
      const sm = sectorMeta[sectorIdx];

      const ang = baseAng + sm.angBias + (Math.random() - 0.5) * 0.22;
      const speed = (150 + Math.random() * 260) * sm.speedMul * (0.65 + normDist * 0.55);

      // Cộng thêm chút quán tính xoáy tiếp tuyến của đĩa bồi tụ
      const tangentVx = (-dy / dist) * (50 + Math.random() * 55);
      const tangentVy = (dx / dist) * (50 + Math.random() * 55);

      shards.push({
        x: fp.px,
        y: fp.py,
        vx: Math.cos(ang) * speed + tangentVx,
        vy: Math.sin(ang) * speed + tangentVy + sm.driftY,
        ch: fp.ch,
        dustCh: DUST_CHARS[(Math.random() * DUST_CHARS.length) | 0],
        color: fp.color,
        baseAlpha: Math.max(0.25, fp.alpha),
        delay: sm.delay + Math.min(0.14, normDist * 0.08) + Math.random() * 0.06,
        maxLife: 0.78 + Math.random() * 0.72,
        gravity: 35 + Math.random() * 90,
        drag: 1.4 + Math.random() * 1.1,
        mutateAt: 0.32 + Math.random() * 0.38,
        flickerPhase: Math.random() * Math.PI * 2
      });
    }
  }

  function renderBlackhole(scale, globalFade) {
    const cosP = Math.cos(PITCH);
    const sinP = Math.sin(PITCH);
    const cosR = Math.cos(ROLL);
    const sinR = Math.sin(ROLL);

    const camX = 0;
    const camY = CAM_DIST * sinP;
    const camZ = -CAM_DIST * cosP;
    const invScale = 1 / scale;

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

      let px = camX;
      let py = camY;
      let pz = camZ;

      const cx0 = py * vz - pz * vy;
      const cy0 = pz * vx - px * vz;
      const cz0 = px * vy - py * vx;
      const h2 = cx0 * cx0 + cy0 * cy0 + cz0 * cz0;

      let lum = 0;
      let captured = false;

      for (let step = 0; step < 60; step++) {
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

      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.fillText(ch, pt.px, pt.py);

      lastFramePoints.push({ px: pt.px, py: pt.py, ch, color, alpha: Math.min(1, lum * 1.15) });
    }
  }

  function renderShatter(dt) {
    shatterTime += dt;
    const cx = width * 0.5;
    const cy = height * 0.5;

    // Vòng xung kích nứt vỡ ở 0.45s đầu khi bấm vào
    if (shatterTime < 0.48) {
      const rp = shatterTime / 0.48;
      const ringR = Math.min(width, height) * (0.06 + easeOutCubic(rp) * 0.52);
      const ringAlpha = (1 - rp) * 0.55;
      ctx.save();
      ctx.globalAlpha = ringAlpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.5, 2.2 * (1 - rp));
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    let aliveCount = 0;

    for (let i = 0; i < shards.length; i++) {
      const sh = shards[i];
      const localT = shatterTime - sh.delay;

      if (localT < 0) {
        // Mảnh chưa nứt kịp thì rung nhẹ chờ vỡ
        aliveCount++;
        const jitterX = (Math.random() - 0.5) * 3.5;
        const jitterY = (Math.random() - 0.5) * 3.5;
        ctx.globalAlpha = sh.baseAlpha;
        ctx.fillStyle = sh.color;
        ctx.fillText(sh.ch, sh.x + jitterX, sh.y + jitterY);
        continue;
      }

      if (localT >= sh.maxLife) continue;
      aliveCount++;

      // Cập nhật lực cản không khí & rơi nhẹ
      const damping = Math.exp(-sh.drag * dt);
      sh.vx *= damping;
      sh.vy = sh.vy * damping + sh.gravity * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;

      const p = localT / sh.maxLife;
      const flicker = 0.8 + 0.2 * Math.sin(shatterTime * 22 + sh.flickerPhase);
      const alpha = Math.max(0, Math.pow(1 - p, 1.45) * sh.baseAlpha * flicker);
      if (alpha < 0.02) continue;

      const ch = p > sh.mutateAt ? sh.dustCh : sh.ch;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sh.color;
      ctx.fillText(ch, sh.x, sh.y);
    }

    ctx.globalAlpha = 1;

    if (aliveCount === 0 || shatterTime >= SHATTER_DURATION) {
      running = false;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);
      if (onShatterDone) onShatterDone();
    }
  }

  function render(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastTimestamp) * 0.001);
    lastTimestamp = now;
    elapsed += dt;

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    if (state === 'shattering') {
      renderShatter(dt);
    } else {
      let scale = 1;
      let globalFade = 1;
      let spinRate = 1.15;

      if (state === 'forming') {
        const p = Math.min(1, elapsed / FORM_DURATION);
        const eased = easeOutCubic(p);
        // Từ từ hiện rõ dần từ bóng tối tuyệt đối
        scale = 0.36 + 0.64 * eased;
        globalFade = Math.pow(p, 1.55);
        spinRate = 0.55 + eased * 0.6;
        if (p >= 1) state = 'idle';
      }

      diskSpin += dt * spinRate;
      renderBlackhole(scale, globalFade);
    }

    if (running) {
      rafId = requestAnimationFrame(render);
    }
  }

  buildGrid();
  window.addEventListener('resize', buildGrid);
  rafId = requestAnimationFrame(render);

  return {
    triggerCollapse(callback) {
      if (state === 'shattering') return;
      state = 'shattering';
      shatterTime = 0;
      onShatterDone = callback;
      buildShatterShards();
    },
    destroy() {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', buildGrid);
    }
  };
}