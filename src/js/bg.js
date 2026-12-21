// Nền chính: Hố đen ASCII monochrome tối ưu 120fps cho mọi thiết bị
export function startMintBackground(canvas) {
  const ctx = canvas.getContext('2d');

  const CHARS = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
  const CHAR_LEN = CHARS.length;

  const PALETTE = new Array(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const v = Math.round(70 + 185 * Math.pow(t, 0.9));
    const a = (0.04 + t * 0.38).toFixed(3);
    PALETTE[i] = `rgba(${v},${v},${v},${a})`;
  }

  let w = 0;
  let h = 0;
  let cellW = 9;
  let cellH = 15;
  let gridPoints = [];
  let rafId = null;
  let running = true;

  const mouse = { tx: 0, ty: 0, px: 0, py: 0 };

  window.addEventListener('mousemove', e => {
    if (w > 0 && h > 0) {
      mouse.tx = ((e.clientX / w) - 0.5) * -20;
      mouse.ty = ((e.clientY / h) - 0.5) * -12;
    }
  });

  function buildGrid() {
    // Giới hạn tối đa DPR = 1.75 để giữ độ nét nhưng tiết kiệm 50% GPU/pin trên điện thoại
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = Math.min(rawDpr, 1.75);

    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isMobile = w <= 760;
    cellW = isMobile ? 5.5 : 9;
    cellH = isMobile ? 9.5 : 15;

    ctx.font = isMobile
      ? '9px "JetBrains Mono", "Consolas", monospace'
      : '13px "JetBrains Mono", "Consolas", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const cx = isMobile ? w * 0.5 : w * 0.67;
    const cy = isMobile ? Math.max(115, h * 0.2) : h * 0.45;
    const radiusPx = isMobile ? Math.min(w, h) * 0.28 : Math.min(w, h) * 0.31;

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
  }

  buildGrid();
  window.addEventListener('resize', buildGrid);
  window.addEventListener('orientationchange', () => setTimeout(buildGrid, 100));

  let lastT = performance.now();
  let elapsed = 0;
  let diskSpin = 0;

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

  function loop(now) {
    if (!running) return;

    // Tạm ngừng tính toán khi ẩn tab / khóa màn hình để tiết kiệm pin
    if (document.hidden) {
      rafId = requestAnimationFrame(loop);
      lastT = now;
      return;
    }

    const dt = Math.min(0.05, (now - lastT) * 0.001);
    lastT = now;
    elapsed += dt;
    diskSpin += dt * 0.72;

    const pSmooth = 1 - Math.exp(-4.5 * dt);
    mouse.px += (mouse.tx - mouse.px) * pSmooth;
    mouse.py += (mouse.ty - mouse.py) * pSmooth;

    const fadeIn = Math.min(1, elapsed / 1.8);
    const smoothFade = fadeIn * fadeIn * (3 - 2 * fadeIn);

    ctx.clearRect(0, 0, w, h);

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

      for (let step = 0; step < 48; step++) {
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

      const finalLum = Math.min(1, lum) * smoothFade;
      if (finalLum <= 0.03) continue;

      const charIdx = Math.min(CHAR_LEN - 1, (finalLum * (CHAR_LEN - 1)) | 0);
      const ch = CHARS[charIdx];
      if (ch === ' ') continue;

      const colorIdx = Math.min(255, Math.max(0, (finalLum * 255) | 0));
      ctx.fillStyle = PALETTE[colorIdx];
      ctx.fillText(ch, pt.px + mouse.px, pt.py + mouse.py);
    }

    rafId = requestAnimationFrame(loop);
  }

  rafId = requestAnimationFrame(loop);

  return () => {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', buildGrid);
  };
}