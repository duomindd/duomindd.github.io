import { startBlackholeAnimation } from './blackhole.js';
import { startMintBackground } from './bg.js';

const splashScreen = document.getElementById('splash-screen');
const profileScreen = document.getElementById('profile-screen');
const blackholeCanvas = document.getElementById('blackhole-canvas');
const bgCanvas = document.getElementById('bg-canvas');
const audio = document.getElementById('bg-audio');

const blackholeCtrl = startBlackholeAnimation(blackholeCanvas);
let lyrics = [];
let entered = false;
let lastLyricIdx = -2;
let lastDisplayedSecond = -1;

let currentVolume = 0.5;
let isMuted = false;
let audioCtx = null;
let analyser = null;
let gainNode = null;
let freqData = null;

function initAudioAnalyser() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return;
  }
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    audioCtx = new AudioContextClass();
    const source = audioCtx.createMediaElementSource(audio);

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.68;
    freqData = new Uint8Array(analyser.frequencyBinCount);

    gainNode = audioCtx.createGain();
    gainNode.gain.value = isMuted ? 0 : currentVolume;
    audio.volume = 1;
    audio.muted = false;

    source.connect(analyser);
    analyser.connect(gainNode);
    gainNode.connect(audioCtx.destination);
  } catch (err) {
    console.warn('Dùng sóng âm random fallback vì không tạo được Analyser:', err);
    audioCtx = null;
    analyser = null;
    gainNode = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
});

function applyAudioOutput() {
  const target = isMuted ? 0 : currentVolume;
  if (gainNode && audioCtx) {
    audio.volume = 1;
    audio.muted = false;
    gainNode.gain.setTargetAtTime(target, audioCtx.currentTime, 0.015);
  } else {
    audio.volume = target;
    audio.muted = isMuted;
  }
}

const ICON_PAUSE = `
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
    <rect x="6" y="4" width="4" height="16" rx="1"></rect>
    <rect x="14" y="4" width="4" height="16" rx="1"></rect>
  </svg>`;

const ICON_PLAY = `
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
    <polygon points="7 4 20 12 7 20 7 4"></polygon>
  </svg>`;

const ICON_VOL_MUTE = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
    <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"></path>
  </svg>`;

const ICON_VOL_LOW = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"></path>
  </svg>`;

const ICON_VOL_HIGH = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"></path>
  </svg>`;

const ICON_CHECK = `
  <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="20 6 9 17 4 12"></polyline>
  </svg>`;

const SOCIAL_ICONS = {
  discord: `
    <svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor">
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
    </svg>`,
  facebook: `
    <svg viewBox="0 0 24 24" width="33" height="33" fill="currentColor">
      <path d="M12 2C6.477 2 2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.879V14.89h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.989C18.343 21.129 22 16.99 22 12c0-5.523-4.477-10-10-10z"/>
    </svg>`,
  tiktok: `
    <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor">
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.2a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.81a8.24 8.24 0 0 0 4.76 1.52V6.89a4.85 4.85 0 0 1-1-.2z"/>
    </svg>`,
  roblox: `
    <svg viewBox="0 0 24 24" width="31" height="31" fill="currentColor">
      <path d="M5.164 0L.16 18.928 18.836 24 23.84 5.072 5.164 0zm8.747 14.34l-4.25-1.153 1.132-4.274 4.25 1.153-1.132 4.274z"/>
    </svg>`,
  steam: `
    <svg viewBox="0 0 24 24" width="31" height="31" fill="currentColor">
      <path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658a3.387 3.387 0 0 1 1.912-.59c.063 0 .125.004.188.006l2.861-4.142V8.91a4.528 4.528 0 0 1 4.524-4.524 4.528 4.528 0 0 1 4.524 4.524 4.528 4.528 0 0 1-4.524 4.524h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24 18.617 24 24 18.617 24 11.979 24 5.342 18.617 0 11.979 0zM7.54 18.21l-1.473-.61a2.536 2.536 0 0 0 4.651.233 2.538 2.538 0 0 0-1.368-3.326 2.517 2.517 0 0 0-1.913-.035l1.523.63a1.867 1.867 0 0 1-1.42 3.108zm8.4-11.832a3.02 3.02 0 0 0-3.016 3.017 3.02 3.02 0 0 0 3.016 3.016 3.02 3.02 0 0 0 3.017-3.016 3.02 3.02 0 0 0-3.017-3.017zm-.001 4.52a1.504 1.504 0 0 1-1.504-1.503 1.504 1.504 0 0 1 1.504-1.504 1.504 1.504 0 0 1 1.504 1.504 1.504 1.504 0 0 1-1.504 1.503z"/>
    </svg>`,
  email: `
    <svg viewBox="0 0 24 24" width="33" height="33" fill="currentColor">
      <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z"/>
    </svg>`,
  default: `
    <svg viewBox="0 0 24 24" width="31" height="31" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
    </svg>`
};

// 0. Thu nhỏ pointer.cur trên thiết bị có chuột (tự bỏ qua trên màn hình cảm ứng)
async function applyResizedCursor(curUrl, targetSize = 32) {
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;

  try {
    const res = await fetch(curUrl);
    if (!res.ok) return;
    const buf = await res.arrayBuffer();
    const view = new DataView(buf);

    if (view.byteLength < 22 || view.getUint16(0, true) !== 0) return;
    const count = view.getUint16(4, true);
    if (count < 1) return;

    let bestIdx = 0;
    let bestW = 0;
    for (let i = 0; i < count; i++) {
      const off = 6 + i * 16;
      if (off + 16 > view.byteLength) break;
      const w = view.getUint8(off) || 256;
      if (w >= bestW) {
        bestW = w;
        bestIdx = i;
      }
    }

    const entryOff = 6 + bestIdx * 16;
    const origW = view.getUint8(entryOff) || 256;
    const origH = view.getUint8(entryOff + 1) || 256;
    const hotspotX = view.getUint16(entryOff + 4, true);
    const hotspotY = view.getUint16(entryOff + 6, true);
    const dataSize = view.getUint32(entryOff + 8, true);
    const dataOffset = view.getUint32(entryOff + 12, true);

    if (dataOffset + dataSize > buf.byteLength) return;

    let blob;
    const bytes = new Uint8Array(buf);
    const isEmbeddedPng =
      dataOffset + 4 <= bytes.length &&
      bytes[dataOffset] === 0x89 &&
      bytes[dataOffset + 1] === 0x50 &&
      bytes[dataOffset + 2] === 0x4e &&
      bytes[dataOffset + 3] === 0x47;

    if (isEmbeddedPng) {
      blob = new Blob([buf.slice(dataOffset, dataOffset + dataSize)], { type: 'image/png' });
    } else {
      const icoBytes = new Uint8Array(buf.slice(0));
      icoBytes[2] = 1;
      icoBytes[3] = 0;
      const icoView = new DataView(icoBytes.buffer);
      icoView.setUint16(entryOff + 4, 1, true);
      icoView.setUint16(entryOff + 6, 32, true);
      blob = new Blob([icoBytes], { type: 'image/x-icon' });
    }

    const blobUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.src = blobUrl;
    await img.decode();

    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetSize, targetSize);
    URL.revokeObjectURL(blobUrl);

    const pixels = ctx.getImageData(0, 0, targetSize, targetSize).data;
    let hasVisiblePixel = false;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] > 10) {
        hasVisiblePixel = true;
        break;
      }
    }
    if (!hasVisiblePixel) return;

    const hx = Math.min(targetSize - 1, Math.max(0, Math.round((hotspotX / origW) * targetSize)));
    const hy = Math.min(targetSize - 1, Math.max(0, Math.round((hotspotY / origH) * targetSize)));
    const pngUrl = canvas.toDataURL('image/png');

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      html, body { cursor: url("${pngUrl}") ${hx} ${hy}, auto !important; }
      #splash-screen, a, button, .scrubber, .ctrl-btn, .vol-edge-btn, .sp-icon-btn {
        cursor: url("${pngUrl}") ${hx} ${hy}, pointer !important;
      }
    `;
    document.head.appendChild(styleEl);
  } catch (err) {
    console.warn('Dùng con trỏ gốc vì không resize được pointer.cur:', err);
  }
}

// 1. Pixel Type Effect
function initPixelTypeEffect(el) {
  const rawText = el.textContent;
  el.textContent = '';

  const targets = [];
  [...rawText].forEach(ch => {
    const isSpace = /\s/.test(ch);
    const span = document.createElement('span');
    span.className = isSpace ? 'pt-char pt-space' : 'pt-char';
    span.textContent = isSpace ? '\u00A0' : ch;
    el.appendChild(span);

    if (!isSpace) {
      targets.push({ span, ch, x: 0, y: 0, w: 0, h: 0 });
    }
  });
  if (targets.length === 0) return;

  const baselineProbe = document.createElement('span');
  baselineProbe.style.cssText =
    'display:inline-block;width:0;height:0;overflow:hidden;vertical-align:baseline;';
  el.appendChild(baselineProbe);

  const box = document.createElement('span');
  box.className = 'pt-box';
  box.innerHTML = `
    <span class="pt-label"></span>
    <span class="pt-handle pt-tl"></span>
    <span class="pt-handle pt-tr"></span>
    <span class="pt-handle pt-bl"></span>
    <span class="pt-handle pt-br"></span>
    <span class="pt-px pt-px-1"></span>
    <span class="pt-px pt-px-2"></span>
    <span class="pt-px pt-px-3"></span>
  `;
  el.appendChild(box);
  const labelEl = box.querySelector('.pt-label');

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');

  function measure() {
    const cs = getComputedStyle(el);
    measureCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    measureCtx.textBaseline = 'alphabetic';
    measureCtx.textAlign = 'left';

    const baselineY = baselineProbe.offsetTop;

    for (const item of targets) {
      const m = measureCtx.measureText(item.ch);
      if (
        typeof m.actualBoundingBoxAscent === 'number' &&
        typeof m.actualBoundingBoxRight === 'number'
      ) {
        const inkW = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
        const inkH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        item.x = item.span.offsetLeft - m.actualBoundingBoxLeft;
        item.y = baselineY - m.actualBoundingBoxAscent;
        item.w = Math.max(4, inkW);
        item.h = Math.max(4, inkH);
      } else {
        item.x = item.span.offsetLeft;
        item.y = item.span.offsetTop;
        item.w = item.span.offsetWidth;
        item.h = item.span.offsetHeight;
      }
    }
  }

  measure();
  window.addEventListener('resize', measure);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(measure);
  }

  let activeIdx = 0;
  let isHovered = false;
  const PAD_X = 2.5;
  const PAD_Y = 2.5;

  let curX = targets[0].x - PAD_X;
  let curY = targets[0].y - PAD_Y;
  let curW = targets[0].w + PAD_X * 2;
  let curH = targets[0].h + PAD_Y * 2;
  let curScale = 0.78;
  let curOpacity = 0;
  let velX = 0, velY = 0, velW = 0, velH = 0, velScale = 0;

  const STIFFNESS = 340;
  const DAMPING = 28;

  function findClosestIndex(clientX) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0) return activeIdx;
    const scale = rect.width / (el.offsetWidth || rect.width);
    const localX = (clientX - rect.left) / scale;

    let bestIdx = activeIdx;
    let bestDist = Infinity;
    for (let i = 0; i < targets.length; i++) {
      const centerX = targets[i].x + targets[i].w * 0.5;
      const dist = Math.abs(localX - centerX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function applyTarget(idx, snapImmediate = false) {
    activeIdx = idx;
    for (let i = 0; i < targets.length; i++) {
      targets[i].span.classList.toggle('pt-active', isHovered && i === idx);
    }
    const t = targets[idx];
    labelEl.textContent = `${t.ch}  ${Math.round(t.w)} × ${Math.round(t.h)}`;

    if (snapImmediate) {
      curX = t.x - PAD_X;
      curY = t.y - PAD_Y;
      curW = t.w + PAD_X * 2;
      curH = t.h + PAD_Y * 2;
      velX = velY = velW = velH = 0;
    }
  }

  el.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return;
    measure();
    isHovered = true;
    const idx = findClosestIndex(e.clientX);
    applyTarget(idx, true);
  });

  el.addEventListener('pointermove', e => {
    if (!isHovered || e.pointerType !== 'mouse') return;
    const idx = findClosestIndex(e.clientX);
    if (idx !== activeIdx) applyTarget(idx, false);
  });

  el.addEventListener('pointerleave', () => {
    isHovered = false;
    for (const item of targets) {
      item.span.classList.remove('pt-active');
    }
  });

  let lastT = performance.now();
  function animateSpring(now) {
    const dt = Math.min(0.033, (now - lastT) * 0.001);
    lastT = now;

    const target = targets[activeIdx];
    const tx = target.x - PAD_X;
    const ty = target.y - PAD_Y;
    const tw = target.w + PAD_X * 2;
    const th = target.h + PAD_Y * 2;
    const tScale = isHovered ? 1 : 0.82;
    const tOpacity = isHovered ? 1 : 0;

    if (isHovered) {
      const ax = (tx - curX) * STIFFNESS - velX * DAMPING;
      const ay = (ty - curY) * STIFFNESS - velY * DAMPING;
      const aw = (tw - curW) * STIFFNESS - velW * DAMPING;
      const ah = (th - curH) * STIFFNESS - velH * DAMPING;

      velX += ax * dt;
      velY += ay * dt;
      velW += aw * dt;
      velH += ah * dt;

      curX += velX * dt;
      curY += velY * dt;
      curW += velW * dt;
      curH += velH * dt;
    }

    const aScale = (tScale - curScale) * 380 - velScale * 29;
    velScale += aScale * dt;
    curScale += velScale * dt;
    curOpacity += (tOpacity - curOpacity) * (1 - Math.exp(-16 * dt));

    box.style.opacity = curOpacity < 0.01 ? '0' : curOpacity.toFixed(3);
    box.style.transform = `translate3d(${curX.toFixed(2)}px, ${curY.toFixed(2)}px, 0) scale(${curScale.toFixed(4)})`;
    box.style.width = `${Math.max(1, curW).toFixed(2)}px`;
    box.style.height = `${Math.max(1, curH).toFixed(2)}px`;

    requestAnimationFrame(animateSpring);
  }
  requestAnimationFrame(animateSpring);
}

// 1B. Nút logo Social đứng tâm, nảy lò xo scale + phát sáng
function initSocialSprings(container) {
  const items = [...container.querySelectorAll('.social-item')];
  if (items.length === 0) return;

  const states = items.map(el => ({
    el,
    tScale: 1,
    scale: 1,
    vs: 0,
    hovered: false,
    pressed: false
  }));

  for (const st of states) {
    st.el.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse') return;
      st.hovered = true;
      st.tScale = st.pressed ? 0.86 : 1.12;
    });

    st.el.addEventListener('pointerdown', () => {
      st.pressed = true;
      st.tScale = 0.86;
    });

    st.el.addEventListener('pointerup', () => {
      st.pressed = false;
      st.tScale = st.hovered ? 1.12 : 1;
    });

    st.el.addEventListener('pointerleave', () => {
      st.hovered = false;
      st.pressed = false;
      st.tScale = 1;
    });
  }

  const K = 420;
  const D = 27;
  let lastT = performance.now();

  function tick(now) {
    const dt = Math.min(0.033, (now - lastT) * 0.001);
    lastT = now;

    for (const st of states) {
      const as = (st.tScale - st.scale) * K - st.vs * D;
      st.vs += as * dt;
      st.scale += st.vs * dt;

      st.el.style.transform = `scale(${st.scale.toFixed(4)})`;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// Helper copy vào clipboard
let toastTimer = null;
async function copyText(text, toastLabel = 'Copied email') {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
  } catch (err) {
    console.warn('Không copy được:', err);
  }

  const toast = document.getElementById('copy-toast');
  if (!toast) return;
  toast.textContent = toastLabel;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 1600);
}

// 1C. Tên bài hát tự cuộn ngang biển quảng cáo
const songTitleEl = document.getElementById('song-title');
const spLeftEl = document.querySelector('.sp-left');
let lastMarqueeScrolling = null;
let lastCycleW = 0;

function setupTitleMarquee(text) {
  lastMarqueeScrolling = null;
  lastCycleW = 0;
  songTitleEl.classList.remove('is-scrolling');
  songTitleEl.innerHTML = '';

  const track = document.createElement('div');
  track.className = 'song-title-track';

  const item1 = document.createElement('span');
  item1.className = 'song-title-item';
  item1.textContent = text;

  const clone = document.createElement('span');
  clone.className = 'song-title-item';
  clone.setAttribute('aria-hidden', 'true');
  clone.textContent = text;
  clone.style.display = 'none';

  track.appendChild(item1);
  track.appendChild(clone);
  songTitleEl.appendChild(track);

  updateTitleMarqueeState();
}

function updateTitleMarqueeState() {
  const track = songTitleEl.querySelector('.song-title-track');
  if (!track) return;
  const item1 = track.children[0];
  const clone = track.children[1];
  if (!item1 || !clone) return;

  const prevPad = item1.style.paddingRight;
  const prevCloneDisplay = clone.style.display;
  const hadScrolling = songTitleEl.classList.contains('is-scrolling');

  songTitleEl.classList.remove('is-scrolling');
  clone.style.display = 'none';
  item1.style.paddingRight = '0px';
  clone.style.paddingRight = '0px';

  const metaEl = songTitleEl.parentElement;
  const availableW = metaEl ? metaEl.clientWidth : songTitleEl.clientWidth;
  const textW = item1.scrollWidth;
  const shouldScroll = availableW > 0 && textW > availableW + 4;

  if (shouldScroll) {
    item1.style.paddingRight = '42px';
    clone.style.paddingRight = '42px';
    clone.style.display = 'inline-block';
    const cycleW = Math.round(item1.getBoundingClientRect().width);
    if (!hadScrolling || Math.abs(cycleW - lastCycleW) > 2) {
      lastCycleW = cycleW;
      const dur = Math.max(7, cycleW / 32);
      songTitleEl.style.setProperty('--marquee-dur', `${dur.toFixed(2)}s`);
    }
    songTitleEl.classList.add('is-scrolling');
    lastMarqueeScrolling = true;
  } else {
    lastMarqueeScrolling = false;
    lastCycleW = 0;
    if (prevCloneDisplay === 'inline-block' && prevPad === '42px' && availableW === 0) {
      clone.style.display = prevCloneDisplay;
      item1.style.paddingRight = prevPad;
      clone.style.paddingRight = prevPad;
    }
  }
}

if (window.ResizeObserver && spLeftEl) {
  const leftRO = new ResizeObserver(() => {
    updateTitleMarqueeState();
  });
  leftRO.observe(spLeftEl);
}

// 2. Bật/tắt lời bài hát
const spotifyBar = document.querySelector('.spotify-bar');
const spCenterEl = document.querySelector('.sp-center');
const spLyricsWrap = document.getElementById('sp-lyrics-wrap');
const lyricCurrentEl = document.getElementById('lyric-current');
const lyricsToggleBtn = document.getElementById('lyrics-toggle-btn');

spotifyBar.classList.remove('lyrics-off');
spLyricsWrap.classList.remove('is-hidden');
lyricsToggleBtn.classList.add('active');

lyricsToggleBtn.addEventListener('click', () => {
  lyricsToggleBtn.blur();
  const isMobile = window.innerWidth <= 760;
  const beforeRect = !isMobile && spCenterEl ? spCenterEl.getBoundingClientRect() : null;

  const willHide = !spotifyBar.classList.contains('lyrics-off');
  spotifyBar.classList.toggle('lyrics-off', willHide);
  spLyricsWrap.classList.toggle('is-hidden', willHide);
  lyricsToggleBtn.classList.toggle('active', !willHide);

  if (beforeRect && spCenterEl) {
    const afterRect = spCenterEl.getBoundingClientRect();
    const dx =
      (beforeRect.left + beforeRect.width * 0.5) -
      (afterRect.left + afterRect.width * 0.5);

    if (Math.abs(dx) > 1) {
      spCenterEl.animate(
        [
          { transform: `translate3d(${dx.toFixed(1)}px, 0, 0)` },
          { transform: 'translate3d(0, 0, 0)' }
        ],
        { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }
  }

  if (!willHide) {
    spLyricsWrap.animate(
      [
        { opacity: 0, transform: 'translate3d(0, 6px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' }
      ],
      { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
  }

  progressCtrl.remeasure();
  volumeCtrl.remeasure();
  updateTitleMarqueeState();
});

async function initData() {
  try {
    const res = await fetch('./src/config.json');
    if (!res.ok) throw new Error(`HTTP ${res.status} - Không tải được config.json`);
    const config = await res.json();

    const nameEl = document.getElementById('profile-name');
    nameEl.textContent = config.profile?.name || 'Mindd';
    initPixelTypeEffect(nameEl);

    document.getElementById('profile-bio').textContent = config.profile?.bio || '';

    const socialsWrap = document.getElementById('social-links');
    socialsWrap.innerHTML = '';

    for (const s of (config.socials || [])) {
      const key = (s.label || '').trim().toLowerCase();
      const iconSvg = SOCIAL_ICONS[key] || SOCIAL_ICONS.default;
      const copyVal =
        s.copy || (typeof s.url === 'string' && s.url.startsWith('mailto:') ? s.url.slice(7) : null);

      if (copyVal) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'social-item';
        btn.setAttribute('aria-label', `Copy ${s.label}`);
        btn.innerHTML = iconSvg;

        let resetTimer = null;
        btn.addEventListener('click', () => {
          btn.blur();
          copyText(copyVal, `Copied: ${copyVal}`);
          btn.innerHTML = ICON_CHECK;
          const svg = btn.querySelector('svg');
          if (svg) {
            svg.animate(
              [
                { transform: 'scale(0.55)', opacity: 0.4 },
                { transform: 'scale(1)', opacity: 1 }
              ],
              { duration: 320, easing: 'cubic-bezier(0.22, 1.35, 0.36, 1)' }
            );
          }
          clearTimeout(resetTimer);
          resetTimer = setTimeout(() => {
            btn.innerHTML = iconSvg;
          }, 1600);
        });
        socialsWrap.appendChild(btn);
      } else {
        const a = document.createElement('a');
        a.className = 'social-item';
        a.href = s.url || '#';
        a.target = '_blank';
        a.rel = 'noreferrer';
        a.setAttribute('aria-label', s.label || 'Social link');
        a.innerHTML = iconSvg;
        socialsWrap.appendChild(a);
      }
    }

    initSocialSprings(socialsWrap);

    setupTitleMarquee(config.music?.title || 'Unknown Title');
    if (config.music?.artist) {
      document.getElementById('song-artist').textContent = config.music.artist;
    }
    if (config.music?.audio) {
      audio.src = encodeURI(config.music.audio);
      audio.loop = false;
    }

    if (config.music?.lrc) {
      try {
        const lrcRes = await fetch(encodeURI(config.music.lrc));
        if (!lrcRes.ok) {
          throw new Error(`HTTP ${lrcRes.status} - Không tìm thấy ${config.music.lrc}`);
        }
        const lrcText = await lrcRes.text();
        lyrics = parseLRC(lrcText);
      } catch (err) {
        console.error('Lỗi tải file LRC:', err);
      }
    }

    syncLyricsAt(0);
  } catch (err) {
    console.error('Lỗi khởi tạo config:', err);
  }
}

// 3. Parse file LRC
function parseLRC(text) {
  const lines = text.split(/\r?\n/);
  const result = [];
  const timeTagRegex = /\[(\d{1,2}):(\d{2})(?:[.,:](\d{1,3}))?\]/g;
  const offsetRegex = /\[offset:\s*([+-]?\d+)\s*\]/i;

  let offsetSec = 0;
  for (const line of lines) {
    const om = line.match(offsetRegex);
    if (om) {
      offsetSec = parseInt(om[1], 10) / 1000;
      break;
    }
  }

  for (const line of lines) {
    const matches = [...line.matchAll(timeTagRegex)];
    if (matches.length === 0) continue;

    const content = line
      .replace(timeTagRegex, '')
      .replace(/<\d{1,2}:\d{2}(?:[.,:]\d{1,3})?>/g, '')
      .trim();

    for (const m of matches) {
      const min = parseInt(m[1], 10);
      const sec = parseInt(m[2], 10);
      const msRaw = m[3] || '0';
      const ms = parseInt(msRaw.padEnd(3, '0').slice(0, 3), 10);
      const time = Math.max(0, min * 60 + sec + ms / 1000 + offsetSec);
      result.push({ time, text: content });
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

// 4. Click vào hố đen -> Vào Profile
splashScreen.addEventListener('click', () => {
  if (entered) return;
  entered = true;

  splashScreen.classList.add('collapsing');
  initAudioAnalyser();
  applyAudioOutput();
  audio.play().catch(() => {});

  blackholeCtrl.triggerCollapse(() => {
    splashScreen.classList.add('fade-out');
    profileScreen.classList.remove('hidden');
    startMintBackground(bgCanvas);
    syncLyricsAt(audio.currentTime || 0);
    progressCtrl.remeasure();
    volumeCtrl.remeasure();
    updateTitleMarqueeState();
    window.dispatchEvent(new Event('resize'));

    setTimeout(() => {
      splashScreen.style.display = 'none';
    }, 750);
  });
});

// 5. Trình phát nhạc Spotify GPU 120fps + Sóng âm
const musicCard = document.querySelector('.music-card');
const waveBarEls = [...document.querySelectorAll('.music-waveform span')];
const curTimeEl = document.getElementById('current-time');
const durTimeEl = document.getElementById('duration-time');
const prevBtn = document.getElementById('prev-btn');
const playPauseBtn = document.getElementById('play-pause-btn');
const nextBtn = document.getElementById('next-btn');

const scrubber = document.getElementById('scrubber');
const scrubberFill = document.getElementById('scrubber-fill');
const scrubberThumb = document.getElementById('scrubber-thumb');

const volScrubber = document.getElementById('vol-scrubber');
const volFill = document.getElementById('vol-fill');
const volThumb = document.getElementById('vol-thumb');
const muteBtn = document.getElementById('mute-btn');

const waveStates = waveBarEls.map((_, idx) => ({
  level: 0.2,
  jitter: 0.5,
  jitterTarget: Math.random(),
  nextJitterIn: idx * 0.05,
  bandRange: [
    [0, 2],
    [3, 6],
    [7, 14],
    [15, 29]
  ][idx] || [0, 3],
  bandGain: [0.72, 0.82, 0.92, 1.1][idx] || 0.85
}));

function updateWaveform(dt, now) {
  const isPlaying = !audio.paused && !isRewinding;
  const isAudible = isPlaying && !isMuted && currentVolume > 0.01;

  let hasSignal = false;
  if (isAudible && analyser && freqData) {
    analyser.getByteFrequencyData(freqData);
    let sum = 0;
    for (let i = 0; i < 30; i++) sum += freqData[i];
    hasSignal = sum > 20;
  }

  const t = now * 0.001;

  for (let i = 0; i < waveStates.length; i++) {
    const st = waveStates[i];
    const el = waveBarEls[i];
    if (!el) continue;

    st.nextJitterIn -= dt;
    if (st.nextJitterIn <= 0) {
      st.nextJitterIn = 0.1 + Math.random() * 0.16;
      st.jitterTarget = Math.random();
    }
    st.jitter += (st.jitterTarget - st.jitter) * (1 - Math.exp(-14 * dt));

    let targetLevel = 0.18;
    let targetOpacity = 0.36;

    if (isAudible) {
      if (hasSignal) {
        const [startBin, endBin] = st.bandRange;
        let bandSum = 0;
        for (let b = startBin; b <= endBin; b++) {
          bandSum += freqData[b];
        }
        const rawEnergy = (bandSum / ((endBin - startBin + 1) * 255)) * st.bandGain;
        const shaped = Math.pow(Math.min(1, rawEnergy), 1.45);
        const randomSwing = (st.jitter - 0.5) * 0.28;
        targetLevel = Math.max(0.18, Math.min(0.82, 0.16 + shaped * 0.68 + randomSwing));
      } else {
        const pulse = 0.5 + 0.5 * Math.sin(t * (3.2 + i * 0.65) + i * 1.4);
        targetLevel = 0.2 + pulse * 0.26 + st.jitter * 0.24;
      }
      targetOpacity = 0.48 + targetLevel * 0.48;
    }

    const speed = targetLevel > st.level ? 18 : 7.5;
    st.level += (targetLevel - st.level) * (1 - Math.exp(-speed * dt));

    el.style.transform = `scaleY(${st.level.toFixed(3)})`;
    el.style.opacity = targetOpacity.toFixed(3);
  }
}

function createGpuScrubber(rootEl, fillEl, thumbEl, onChange, onDragEnd) {
  let width = 0;
  let ratio = 0;
  let thumbScale = 1;
  let targetThumbScale = 1;
  let velScale = 0;
  let isDragging = false;
  let isHovered = false;

  function measureWidth() {
    width = rootEl.clientWidth || width;
    applyVisual();
  }

  function applyVisual() {
    const clamped = Math.max(0, Math.min(1, ratio));
    fillEl.style.transform = `scaleX(${clamped.toFixed(5)})`;
    const x = clamped * width;
    thumbEl.style.transform =
      `translate3d(${x.toFixed(2)}px, -50%, 0) scale(${thumbScale.toFixed(4)})`;
    rootEl.setAttribute('aria-valuenow', Math.round(clamped * 100));
  }

  function ratioFromEvent(e) {
    const rect = rootEl.getBoundingClientRect();
    width = rect.width || width;
    if (width <= 0) return ratio;
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / width));
  }

  rootEl.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return;
    isHovered = true;
    targetThumbScale = isDragging ? 1.4 : 1.25;
  });

  rootEl.addEventListener('pointerleave', () => {
    isHovered = false;
    if (!isDragging) targetThumbScale = 1;
  });

  rootEl.addEventListener('pointerdown', e => {
    isDragging = true;
    rootEl.classList.add('dragging');
    rootEl.setPointerCapture(e.pointerId);
    targetThumbScale = 1.42;
    ratio = ratioFromEvent(e);
    applyVisual();
    onChange(ratio, true);
  });

  rootEl.addEventListener('pointermove', e => {
    if (!isDragging) return;
    ratio = ratioFromEvent(e);
    applyVisual();
    onChange(ratio, true);
  });

  function finishDrag(e) {
    if (!isDragging) return;
    isDragging = false;
    rootEl.classList.remove('dragging');
    if (rootEl.hasPointerCapture(e.pointerId)) {
      rootEl.releasePointerCapture(e.pointerId);
    }
    targetThumbScale = isHovered ? 1.25 : 1;
    if (onDragEnd) onDragEnd(ratio);
  }

  rootEl.addEventListener('pointerup', finishDrag);
  rootEl.addEventListener('pointercancel', finishDrag);

  window.addEventListener('resize', measureWidth);
  measureWidth();

  return {
    isDragging: () => isDragging,
    setRatio(r) {
      ratio = Math.max(0, Math.min(1, r));
      if (width === 0) width = rootEl.clientWidth;
      applyVisual();
    },
    stepSpring(dt) {
      const a = (targetThumbScale - thumbScale) * 420 - velScale * 28;
      velScale += a * dt;
      thumbScale += velScale * dt;
      if (Math.abs(targetThumbScale - thumbScale) > 0.001 || Math.abs(velScale) > 0.001) {
        applyVisual();
      }
    },
    remeasure: measureWidth
  };
}

let isRewinding = false;
let rewindStartRatio = 1;
let rewindStartTime = 0;
const REWIND_DURATION = 0.65;

const progressCtrl = createGpuScrubber(
  scrubber,
  scrubberFill,
  scrubberThumb,
  (r) => {
    isRewinding = false;
    if (audio.duration) {
      const newTime = r * audio.duration;
      curTimeEl.textContent = fmtTime(newTime);
      lastDisplayedSecond = Math.floor(newTime);
      audio.currentTime = newTime;
      syncLyricsAt(newTime);
    }
  },
  (r) => {
    if (r >= 0.995 && audio.duration) {
      isRewinding = true;
      rewindStartRatio = r;
      rewindStartTime = performance.now();
      syncLyricsAt(0);
    }
  }
);

let lastVolume = 0.5;
const volumeCtrl = createGpuScrubber(
  volScrubber,
  volFill,
  volThumb,
  (r) => {
    currentVolume = r;
    isMuted = r === 0;
    if (r > 0) lastVolume = r;
    applyAudioOutput();
    updateMuteIcon();
  }
);

function updateMuteIcon() {
  if (isMuted || currentVolume === 0) muteBtn.innerHTML = ICON_VOL_MUTE;
  else if (currentVolume < 0.5) muteBtn.innerHTML = ICON_VOL_LOW;
  else muteBtn.innerHTML = ICON_VOL_HIGH;
}

applyAudioOutput();
volumeCtrl.setRatio(0.5);
updateMuteIcon();

muteBtn.addEventListener('click', () => {
  muteBtn.blur();
  if (isMuted || currentVolume === 0) {
    isMuted = false;
    currentVolume = lastVolume > 0 ? lastVolume : 0.5;
  } else {
    lastVolume = currentVolume;
    isMuted = true;
  }
  applyAudioOutput();
  volumeCtrl.setRatio(isMuted ? 0 : currentVolume);
  updateMuteIcon();
});

function fmtTime(sec) {
  if (!isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

audio.addEventListener('loadedmetadata', () => {
  durTimeEl.textContent = fmtTime(audio.duration);
});

function syncLyricsAt(cur) {
  if (lyrics.length === 0) {
    lyricCurrentEl.textContent = '...';
    return;
  }

  let idx = -1;
  for (let i = 0; i < lyrics.length; i++) {
    if (cur >= lyrics[i].time) idx = i;
    else break;
  }

  if (idx !== lastLyricIdx) {
    lastLyricIdx = idx;
    const text = idx >= 0 ? (lyrics[idx].text || '...') : '...';

    lyricCurrentEl.animate(
      [
        { opacity: 0.15, transform: 'translate3d(0, 6px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' }
      ],
      { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );

    lyricCurrentEl.textContent = text;
  }
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

audio.addEventListener('ended', () => {
  if (progressCtrl.isDragging()) return;
  isRewinding = true;
  rewindStartRatio = 1;
  rewindStartTime = performance.now();
  syncLyricsAt(0);
});

let lastUiFrame = performance.now();
let smoothDisplayRatio = 0;

function uiLoop(now) {
  const dt = Math.min(0.033, (now - lastUiFrame) * 0.001);
  lastUiFrame = now;

  progressCtrl.stepSpring(dt);
  volumeCtrl.stepSpring(dt);
  updateWaveform(dt, now);

  if (isRewinding) {
    const elapsed = (now - rewindStartTime) * 0.001;
    const p = Math.min(1, elapsed / REWIND_DURATION);
    const eased = easeInOutCubic(p);
    const r = rewindStartRatio * (1 - eased);
    smoothDisplayRatio = r;
    progressCtrl.setRatio(r);

    if (audio.duration) {
      const displayTime = r * audio.duration;
      const wholeSec = Math.floor(displayTime);
      if (wholeSec !== lastDisplayedSecond) {
        lastDisplayedSecond = wholeSec;
        curTimeEl.textContent = fmtTime(displayTime);
      }
    }

    if (p >= 1) {
      isRewinding = false;
      smoothDisplayRatio = 0;
      audio.currentTime = 0;
      lastDisplayedSecond = 0;
      curTimeEl.textContent = '0:00';
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      audio.play().catch(() => {});
    }
  } else if (audio.duration && !progressCtrl.isDragging()) {
    const cur = audio.currentTime;
    const targetRatio = cur / audio.duration;

    const factor = 1 - Math.exp(-26 * dt);
    if (Math.abs(targetRatio - smoothDisplayRatio) > 0.08) {
      smoothDisplayRatio = targetRatio;
    } else {
      smoothDisplayRatio += (targetRatio - smoothDisplayRatio) * factor;
    }
    progressCtrl.setRatio(smoothDisplayRatio);

    const wholeSec = Math.floor(cur);
    if (wholeSec !== lastDisplayedSecond) {
      lastDisplayedSecond = wholeSec;
      curTimeEl.textContent = fmtTime(cur);
    }

    syncLyricsAt(cur);
  } else if (progressCtrl.isDragging() && audio.duration) {
    smoothDisplayRatio = audio.currentTime / audio.duration;
  }

  requestAnimationFrame(uiLoop);
}
requestAnimationFrame(uiLoop);

function smoothRewindToStart(shouldPlay = true) {
  if (!audio.duration) {
    audio.currentTime = 0;
    return;
  }
  const currentRatio = audio.currentTime / audio.duration;
  if (currentRatio < 0.02) {
    audio.currentTime = 0;
    syncLyricsAt(0);
    if (shouldPlay && audio.paused) audio.play().catch(() => {});
    return;
  }
  isRewinding = true;
  rewindStartRatio = currentRatio;
  rewindStartTime = performance.now();
  audio.pause();
  syncLyricsAt(0);
}

prevBtn.addEventListener('click', () => {
  prevBtn.blur();
  smoothRewindToStart(true);
});

nextBtn.addEventListener('click', () => {
  nextBtn.blur();
  smoothRewindToStart(true);
});

playPauseBtn.addEventListener('click', () => {
  playPauseBtn.blur();
  initAudioAnalyser();
  applyAudioOutput();
  isRewinding = false;
  if (audio.paused) {
    audio.play();
  } else {
    audio.pause();
  }
});

audio.addEventListener('play', () => {
  playPauseBtn.innerHTML = ICON_PAUSE;
  musicCard.classList.remove('paused');
});

audio.addEventListener('pause', () => {
  if (isRewinding) return;
  playPauseBtn.innerHTML = ICON_PLAY;
  musicCard.classList.add('paused');
});

function handleAppResize() {
  progressCtrl.remeasure();
  volumeCtrl.remeasure();
  updateTitleMarqueeState();
}

window.addEventListener('resize', handleAppResize);
window.addEventListener('orientationchange', () => setTimeout(handleAppResize, 120));

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(updateTitleMarqueeState);
}

applyResizedCursor('./src/assets/pointer.cur', 32);
initData();