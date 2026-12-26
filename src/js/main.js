import { startIntroSequence } from './intro.js';
import { startMintBackground } from './bg.js';

const splashScreen = document.getElementById('splash-screen');
const profileScreen = document.getElementById('profile-screen');
const blackholeCanvas = document.getElementById('blackhole-canvas');
const bgCanvas = document.getElementById('bg-canvas');
const audio = document.getElementById('bg-audio');
const songArtistEl = document.getElementById('song-artist');

const introCtrl = startIntroSequence(blackholeCanvas);
let bgCtrl = null;
let lyrics = [];
let entered = false;
let lastLyricIdx = -2;
let currentLyricText = '...';
let lastDisplayedSecond = -1;

let currentVolume = 0.5;
let lastVolume = 0.5;
let isMuted = false;
let musicArtist = 'Now playing';
let audioCtx = null;
let gainNode = null;

function encodeAssetPath(path) {
  return String(path)
    .split('/')
    .map(seg => (seg === '' || seg === '.' || seg === '..' ? seg : encodeURIComponent(seg)))
    .join('/');
}

function injectCursorStyle(cssCursorValue) {
  const existing = document.getElementById('custom-cursor-style');
  if (existing) existing.remove();
  const styleEl = document.createElement('style');
  styleEl.id = 'custom-cursor-style';
  styleEl.textContent = `
    html, body { cursor: ${cssCursorValue}, auto !important; }
    #splash-screen, a, button, .scrubber, .ctrl-btn, .vol-edge-btn, .sp-icon-btn {
      cursor: ${cssCursorValue}, pointer !important;
    }
  `;
  document.head.appendChild(styleEl);
}

async function applyResizedCursor(curUrl, targetSize = 32) {
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;

  try {
    const res = await fetch(curUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    const view = new DataView(buf);

    if (view.byteLength < 22 || view.getUint16(0, true) !== 0) {
      injectCursorStyle(`url("${curUrl}")`);
      return;
    }

    const count = view.getUint16(4, true);
    if (count < 1) {
      injectCursorStyle(`url("${curUrl}")`);
      return;
    }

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
    if (dataOffset + dataSize > buf.byteLength) {
      injectCursorStyle(`url("${curUrl}")`);
      return;
    }

    const bytes = new Uint8Array(buf);
    const isPng =
      dataOffset + 4 <= bytes.length &&
      bytes[dataOffset] === 0x89 &&
      bytes[dataOffset + 1] === 0x50 &&
      bytes[dataOffset + 2] === 0x4e &&
      bytes[dataOffset + 3] === 0x47;

    let blob;
    if (isPng) {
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
    if (!hasVisiblePixel) {
      injectCursorStyle(`url("${curUrl}")`);
      return;
    }

    const hx = Math.min(targetSize - 1, Math.max(0, Math.round((hotspotX / origW) * targetSize)));
    const hy = Math.min(targetSize - 1, Math.max(0, Math.round((hotspotY / origH) * targetSize)));
    const pngUrl = canvas.toDataURL('image/png');
    injectCursorStyle(`url("${pngUrl}") ${hx} ${hy}`);
  } catch (err) {
    console.warn('Resizing pointer.cur failed; falling back to native .cur:', err);
    injectCursorStyle(`url("${curUrl}")`);
  }
}

function initAudioOutput() {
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
    gainNode = audioCtx.createGain();
    gainNode.gain.value = isMuted ? 0 : currentVolume;
    audio.volume = 1;
    audio.muted = false;

    source.connect(gainNode);
    gainNode.connect(audioCtx.destination);
  } catch (err) {
    console.warn('Falling back to direct HTMLAudio volume:', err);
    audioCtx = null;
    gainNode = null;
  }
}

function applyAudioOutput() {
  const target = isMuted ? 0 : currentVolume;
  if (gainNode && audioCtx) {
    audio.volume = 1;
    audio.muted = false;
    gainNode.gain.setTargetAtTime(target, audioCtx.currentTime, 0.012);
  } else {
    audio.volume = target;
    audio.muted = isMuted;
  }
}

function playAudio() {
  return audio.play().catch(() => {
    songArtistEl.textContent = 'Unable to play audio';
  });
}

const ICON_PAUSE = `
  <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
    <rect x="6" y="4" width="4" height="16" rx="0.5"></rect>
    <rect x="14" y="4" width="4" height="16" rx="0.5"></rect>
  </svg>`;

const ICON_PLAY = `
  <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
    <polygon points="7 4 20 12 7 20 7 4"></polygon>
  </svg>`;

const ICON_VOL_MUTE = `
  <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor">
    <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"></path>
  </svg>`;

const ICON_VOL_LOW = `
  <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor">
    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"></path>
  </svg>`;

const ICON_VOL_HIGH = `
  <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor">
    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"></path>
  </svg>`;

const ICON_CHECK = `
  <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="20 6 9 17 4 12"></polyline>
  </svg>`;

const SOCIAL_ICONS = {
  discord: `
    <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor">
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
    </svg>`,
  facebook: `
    <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor">
      <path d="M12 2C6.477 2 2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.879V14.89h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.989C18.343 21.129 22 16.99 22 12c0-5.523-4.477-10-10-10z"/>
    </svg>`,
  tiktok: `
    <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor">
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.2a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.81a8.24 8.24 0 0 0 4.76 1.52V6.89a4.85 4.85 0 0 1-1-.2z"/>
    </svg>`,
  roblox: `
    <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor">
      <path d="M5.164 0L.16 18.928 18.836 24 23.84 5.072 5.164 0zm8.747 14.34l-4.25-1.153 1.132-4.274 4.25 1.153-1.132 4.274z"/>
    </svg>`,
  steam: `
    <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor">
      <path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658a3.387 3.387 0 0 1 1.912-.59c.063 0 .125.004.188.006l2.861-4.142V8.91a4.528 4.528 0 0 1 4.524-4.524 4.528 4.528 0 0 1 4.524 4.524 4.528 4.528 0 0 1-4.524 4.524h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24 18.617 24 24 18.617 24 11.979 24 5.342 18.617 0 11.979 0zM7.54 18.21l-1.473-.61a2.536 2.536 0 0 0 4.651.233 2.538 2.538 0 0 0-1.368-3.326 2.517 2.517 0 0 0-1.913-.035l1.523.63a1.867 1.867 0 0 1-1.42 3.108zm8.4-11.832a3.02 3.02 0 0 0-3.016 3.017 3.02 3.02 0 0 0 3.016 3.016 3.02 3.02 0 0 0 3.017-3.016 3.02 3.02 0 0 0-3.017-3.017zm-.001 4.52a1.504 1.504 0 0 1-1.504-1.503 1.504 1.504 0 0 1 1.504-1.504 1.504 1.504 0 0 1 1.504 1.504 1.504 1.504 0 0 1-1.504 1.503z"/>
    </svg>`,
  email: `
    <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor">
      <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z"/>
    </svg>`,
  default: `
    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
    </svg>`
};

// Unified iPhone-style spring physics for ALL social & dock buttons
const springRegistry = new Map();
let springRafId = null;
let springLastT = 0;

function wakeSpringLoop() {
  if (springRafId !== null) return;
  springLastT = performance.now();
  springRafId = requestAnimationFrame(stepButtonSprings);
}

function stepButtonSprings(now) {
  const dt = Math.min(0.033, (now - springLastT) * 0.001);
  springLastT = now;

  const K = 460;
  const D = 26;
  let active = false;

  for (const st of springRegistry.values()) {
    const accel = (st.target - st.scale) * K - st.vel * D;
    st.vel += accel * dt;
    st.scale += st.vel * dt;

    if (Math.abs(st.target - st.scale) < 0.0006 && Math.abs(st.vel) < 0.0006) {
      st.scale = st.target;
      st.vel = 0;
    } else {
      active = true;
    }

    st.el.style.transform = st.scale === 1 ? '' : `scale(${st.scale.toFixed(4)})`;
  }

  if (active) {
    springRafId = requestAnimationFrame(stepButtonSprings);
  } else {
    springRafId = null;
  }
}

function attachIphoneSpring(el, hoverScale = 1.08, pressScale = 0.88) {
  if (!el || springRegistry.has(el)) return;

  const st = { el, scale: 1, target: 1, vel: 0, hovered: false, pressed: false };
  springRegistry.set(el, st);

  el.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return;
    st.hovered = true;
    st.target = st.pressed ? pressScale : hoverScale;
    wakeSpringLoop();
  });

  el.addEventListener('pointerdown', () => {
    st.pressed = true;
    st.target = pressScale;
    wakeSpringLoop();
  });

  const release = () => {
    if (!st.pressed) return;
    st.pressed = false;
    st.target = st.hovered ? hoverScale : 1;
    wakeSpringLoop();
  };

  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);

  el.addEventListener('pointerleave', () => {
    st.hovered = false;
    st.pressed = false;
    st.target = 1;
    wakeSpringLoop();
  });

  el.addEventListener('blur', () => {
    st.hovered = false;
    st.pressed = false;
    st.target = 1;
    wakeSpringLoop();
  });
}

function initIphoneButtonSprings(elements) {
  for (const el of elements) attachIphoneSpring(el);
}

// Toast helper (used for copy email)
let toastTimer = null;
function showToast(label, duration = 1600) {
  const toast = document.getElementById('copy-toast');
  if (!toast) return;
  toast.textContent = label;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
}

async function copyText(text, toastLabel = 'Copied email') {
  let copied = false;

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch (err) {
    console.warn('Clipboard API failed; using fallback:', err);
  }

  if (!copied) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;font-size:16px;';
    document.body.appendChild(ta);
    try {
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      copied = document.execCommand('copy') === true;
    } catch (err) {
      console.warn('Fallback copy failed:', err);
    } finally {
      ta.remove();
    }
  }

  showToast(copied ? toastLabel : 'Copy failed', 1600);
  return copied;
}

// Click the ASCII background to silently morph into the next scene
profileScreen.addEventListener('click', e => {
  if (!bgCtrl) return;
  if (
    e.target.closest(
      'a, button, .spotify-bar, .social-links, .scrubber, .clock-block, .profile-name, .profile-bio, .copy-toast'
    )
  ) {
    return;
  }
  const sel = window.getSelection();
  if (sel && sel.toString().trim().length > 0) return;

  if (bgCtrl.hitTest(e.clientX, e.clientY)) {
    bgCtrl.nextScene();
  }
});

// =========================
// PER-DIGIT ROLLING CLOCK (synced to exact minute boundary :00)
// =========================
const clockDateEl = document.getElementById('clock-date');
const clockTimeEl = document.getElementById('clock-time');
let clockSlots = [];
let prevClockStr = '';
let clockTimerId = null;

function buildClockSlots(initialTime) {
  clockTimeEl.innerHTML = '';
  clockSlots = [];

  for (let i = 0; i < initialTime.length; i++) {
    const ch = initialTime[i];
    if (ch === ':') {
      const colon = document.createElement('span');
      colon.className = 'clock-colon';
      colon.setAttribute('aria-hidden', 'true');
      clockTimeEl.appendChild(colon);
      clockSlots.push(null);
    } else {
      const slot = document.createElement('span');
      slot.className = 'clock-digit-slot';
      const digit = document.createElement('span');
      digit.className = 'clock-digit-char';
      digit.textContent = ch;
      slot.appendChild(digit);
      clockTimeEl.appendChild(slot);
      clockSlots.push(slot);
    }
  }
}

function rollDigitSlot(slot, nextChar, delayMs = 0) {
  const prevChars = [...slot.querySelectorAll('.clock-digit-char')];
  const incoming = document.createElement('span');
  incoming.className = 'clock-digit-char';
  incoming.textContent = nextChar;
  slot.appendChild(incoming);

  for (let i = 0; i < prevChars.length - 1; i++) {
    prevChars[i].getAnimations?.().forEach(a => a.cancel());
    prevChars[i].remove();
  }
  const outgoing = prevChars[prevChars.length - 1];

  const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const duration = 460;

  if (outgoing) {
    const outAnim = outgoing.animate(
      [
        { transform: 'translate3d(0, 0%, 0)', opacity: 1 },
        { transform: 'translate3d(0, -100%, 0)', opacity: 0 }
      ],
      { duration, delay: delayMs, easing, fill: 'forwards' }
    );
    outAnim.onfinish = () => outgoing.remove();
    setTimeout(() => {
      if (outgoing.isConnected) outgoing.remove();
    }, duration + delayMs + 80);
  }

  incoming.animate(
    [
      { transform: 'translate3d(0, 100%, 0)', opacity: 0 },
      { transform: 'translate3d(0, 0%, 0)', opacity: 1 }
    ],
    { duration, delay: delayMs, easing, fill: 'both' }
  );
}

function updateClock() {
  const now = new Date();
  clockDateEl.textContent = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(now);

  const timeStr = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).format(now);

  clockTimeEl.dateTime = now.toISOString();
  clockTimeEl.setAttribute('aria-label', timeStr);

  if (!prevClockStr || prevClockStr.length !== timeStr.length) {
    buildClockSlots(timeStr);
    prevClockStr = timeStr;
    return;
  }

  if (timeStr !== prevClockStr) {
    let changedCount = 0;
    for (let i = 0; i < timeStr.length; i++) {
      if (timeStr[i] !== prevClockStr[i] && clockSlots[i]) {
        rollDigitSlot(clockSlots[i], timeStr[i], changedCount * 35);
        changedCount++;
      }
    }
    prevClockStr = timeStr;
  }
}

function scheduleNextClockTick() {
  clearTimeout(clockTimerId);
  const now = new Date();
  const msToNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 40;
  clockTimerId = setTimeout(() => {
    updateClock();
    scheduleNextClockTick();
  }, msToNextMinute);
}

// Dock elements
const songTitleEl = document.getElementById('song-title');
const spLeftEl = document.querySelector('.sp-left');
const spotifyBar = document.querySelector('.spotify-bar');
const spLyricsWrap = document.getElementById('sp-lyrics-wrap');
const spLyricStage = document.getElementById('sp-lyric-stage');
let lyricCurrentEl = document.getElementById('lyric-current');
const lyricsToggleBtn = document.getElementById('lyrics-toggle-btn');
const lyricsToggleBox = document.querySelector('.lyrics-toggle-box');
const volumeBox = document.querySelector('.volume-box');
const transportBox = document.querySelector('.music-controls');

const stackedQuery = window.matchMedia('(max-width: 860px), (max-aspect-ratio: 105/100) and (min-height: 501px)');
const shortLandscapeQuery = window.matchMedia('(max-height: 500px) and (orientation: landscape)');
let cachedLyricRowH = 62;

function isStackedLayout() {
  return !shortLandscapeQuery.matches && stackedQuery.matches;
}

function rectsOverlap(a, b) {
  return a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
}

function autoFitDock() {
  if (!spotifyBar || !lyricsToggleBox || !volumeBox || !transportBox) return;

  const isMobile = window.innerWidth <= 760;
  const barRect = spotifyBar.getBoundingClientRect();

  if (!isMobile) {
    spotifyBar.classList.remove('compact-mobile');
    spotifyBar.classList.toggle('auto-compact', window.innerWidth <= 940);
  } else {
    const toggleRect = lyricsToggleBox.getBoundingClientRect();
    const volumeRect = volumeBox.getBoundingClientRect();
    const titleRect = spLeftEl.getBoundingClientRect();
    const transportRect = transportBox.getBoundingClientRect();
    const tooNarrow = barRect.width < 360;
    const controlsOverlap =
      rectsOverlap(toggleRect, volumeRect) || rectsOverlap(titleRect, transportRect);

    spotifyBar.classList.remove('auto-compact');
    spotifyBar.classList.toggle('compact-mobile', tooNarrow || controlsOverlap);
  }
}

function fitLyricText(wrapperEl = lyricCurrentEl) {
  if (!wrapperEl || !spLyricStage || spLyricStage.clientWidth < 60) return;
  if (spotifyBar.classList.contains('lyrics-off')) return;

  const targetEl = wrapperEl.querySelector('.sp-lyric-line') || wrapperEl;
  wrapperEl.style.fontSize = '';
  const baseSize = parseFloat(getComputedStyle(wrapperEl).fontSize) || 11;
  const computedLineHeight = parseFloat(getComputedStyle(targetEl).lineHeight) || baseSize * 1.45;
  const lineHeightRatio = computedLineHeight / baseSize;
  let fittedSize = baseSize;

  wrapperEl.style.fontSize = `${fittedSize}px`;
  while (targetEl.scrollHeight > fittedSize * lineHeightRatio * 2.15 && fittedSize > 7) {
    fittedSize = Math.max(7, fittedSize - 0.25);
    wrapperEl.style.fontSize = `${fittedSize}px`;
  }
}

function syncDockReserveImmediate(willHide) {
  const dockMargin = window.innerWidth <= 760 ? 18 : 24;
  if (!isStackedLayout()) {
    const h = spotifyBar.offsetHeight > 0 ? spotifyBar.offsetHeight : 80;
    document.documentElement.style.setProperty('--dock-reserve', `${h + dockMargin}px`);
    return;
  }

  const currentDockH = spotifyBar.offsetHeight || 150;
  if (willHide) {
    const liveLyricH = spLyricsWrap.offsetHeight;
    if (liveLyricH > 24) cachedLyricRowH = liveLyricH;
    const targetDockH = Math.max(96, currentDockH - cachedLyricRowH);
    document.documentElement.style.setProperty('--dock-reserve', `${Math.round(targetDockH + dockMargin)}px`);
  } else {
    const targetDockH = currentDockH + cachedLyricRowH;
    document.documentElement.style.setProperty('--dock-reserve', `${Math.round(targetDockH + dockMargin)}px`);
  }
}

lyricsToggleBtn.addEventListener('click', () => {
  lyricsToggleBtn.blur();
  const willHide = !spotifyBar.classList.contains('lyrics-off');

  syncDockReserveImmediate(willHide);

  spotifyBar.classList.toggle('lyrics-off', willHide);
  spLyricsWrap.setAttribute('aria-hidden', String(willHide));
  lyricsToggleBtn.classList.toggle('active', !willHide);
  lyricsToggleBtn.setAttribute('aria-pressed', String(!willHide));

  if (!willHide) {
    requestAnimationFrame(() => fitLyricText());
  }
});

spotifyBar.addEventListener('transitionend', e => {
  if (e.target === spLyricsWrap && e.propertyName === 'grid-template-rows') {
    if (!spotifyBar.classList.contains('lyrics-off') && spLyricsWrap.offsetHeight > 24) {
      cachedLyricRowH = spLyricsWrap.offsetHeight;
    }
    progressCtrl.remeasure();
    volumeCtrl.remeasure();
    fitLyricText();
  } else if (e.target === spotifyBar && e.propertyName === 'grid-template-columns') {
    progressCtrl.remeasure();
    volumeCtrl.remeasure();
    fitLyricText();
  }
});

// Config & socials
async function initData() {
  try {
    const res = await fetch('./src/config.json');
    if (!res.ok) throw new Error(`HTTP ${res.status} - Could not load config.json`);
    const config = await res.json();

    document.getElementById('profile-name').textContent = config.profile?.name || 'Mindd';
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
        btn.dataset.label = s.label || 'link';
        btn.setAttribute('aria-label', `Copy ${s.label}`);
        btn.innerHTML = iconSvg;

        let resetTimer = null;
        btn.addEventListener('click', async () => {
          btn.blur();
          const copied = await copyText(copyVal, `Copied: ${copyVal}`);
          if (!copied) return;
          btn.innerHTML = ICON_CHECK;
          btn.dataset.copied = 'true';
          const svg = btn.querySelector('svg');
          if (svg) {
            svg.animate(
              [
                { transform: 'scale(0.6)', opacity: 0.4 },
                { transform: 'scale(1)', opacity: 1 }
              ],
              { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
            );
          }
          clearTimeout(resetTimer);
          resetTimer = setTimeout(() => {
            btn.innerHTML = iconSvg;
            delete btn.dataset.copied;
          }, 1600);
        });
        socialsWrap.appendChild(btn);
      } else {
        const a = document.createElement('a');
        a.className = 'social-item';
        a.dataset.label = s.label || 'link';
        a.href = s.url || '#';
        a.target = '_blank';
        a.rel = 'noreferrer';
        a.setAttribute('aria-label', s.label || 'Social link');
        a.innerHTML = iconSvg;
        socialsWrap.appendChild(a);
      }
    }

    initIphoneButtonSprings(socialsWrap.querySelectorAll('.social-item'));

    songTitleEl.textContent = config.music?.title || 'Unknown Title';
    if (config.music?.artist) {
      musicArtist = config.music.artist;
      songArtistEl.textContent = musicArtist;
    }
    if (config.music?.audio) {
      audio.src = encodeAssetPath(config.music.audio);
      audio.loop = false;
    }
    if (config.music?.lrc) {
      loadLyrics(config.music.lrc);
    }

    syncLyricsAt(0);
    if (bgCtrl) bgCtrl.refresh();
  } catch (err) {
    console.error('Could not initialize config:', err);
    document.getElementById('profile-name').textContent = 'Mindd';
    document.getElementById('profile-bio').textContent = 'Unable to load profile data.';
    songArtistEl.textContent = 'Profile unavailable';
  }
}

async function loadLyrics(lrcUrl) {
  try {
    const lrcRes = await fetch(encodeAssetPath(lrcUrl));
    if (!lrcRes.ok) throw new Error(`HTTP ${lrcRes.status} - Could not find ${lrcUrl}`);
    const lrcText = await lrcRes.text();
    lyrics = parseLRC(lrcText);
    syncLyricsAt(audio.currentTime || 0);
  } catch (err) {
    console.error('Could not load LRC file:', err);
    songArtistEl.textContent = 'Lyrics unavailable';
  }
}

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

// Music player elements
const musicCard = document.querySelector('.music-card');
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

initIphoneButtonSprings([prevBtn, playPauseBtn, nextBtn, lyricsToggleBtn, muteBtn]);

// =========================
// GUI TARGET SAMPLING FOR INTRO ASSEMBLY
// =========================
function sampleTextPoints(el, text, stepX, stepY, maxPts, delay, bright = true) {
  if (!el || !text) return [];
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return [];

  const cs = getComputedStyle(el);
  const w = Math.max(1, Math.ceil(rect.width));
  const h = Math.max(1, Math.ceil(rect.height));
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return [];

  ctx.fillStyle = '#fff';
  ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  ctx.textBaseline = 'middle';
  const align = cs.textAlign === 'center' ? 'center' : 'left';
  ctx.textAlign = align;
  ctx.fillText(text, align === 'center' ? w * 0.5 : 0, h * 0.5);

  const img = ctx.getImageData(0, 0, w, h).data;
  const pts = [];
  for (let py = 0; py < h; py += stepY) {
    for (let px = 0; px < w; px += stepX) {
      if (img[(py * w + px) * 4 + 3] > 90) {
        pts.push({ x: rect.left + px, y: rect.top + py, delay, bright, ch: bright ? '#' : '+' });
      }
    }
  }
  if (pts.length > maxPts) {
    const out = [];
    const stride = pts.length / maxPts;
    for (let i = 0; i < maxPts; i++) out.push(pts[Math.floor(i * stride)]);
    return out;
  }
  return pts;
}

function sampleRectOutline(el, step, delay, bright = false, dashed = false) {
  if (!el) return [];
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return [];

  const pts = [];
  const pushEdge = (x0, y0, x1, y1, ch) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.round(len / step));
    for (let i = 0; i <= steps; i++) {
      if (dashed && i % 2 === 1) continue;
      const t = i / steps;
      pts.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, delay, bright, ch });
    }
  };

  pushEdge(r.left, r.top, r.right, r.top, dashed ? '-' : '=');
  pushEdge(r.left, r.bottom, r.right, r.bottom, dashed ? '-' : '=');
  pushEdge(r.left, r.top, r.left, r.bottom, '|');
  pushEdge(r.right, r.top, r.right, r.bottom, '|');
  return pts;
}

function sampleLinePoints(el, step, delay, ch = '-') {
  if (!el) return [];
  const r = el.getBoundingClientRect();
  if (r.width < 4) return [];
  const y = r.top + r.height * 0.5;
  const steps = Math.max(2, Math.round(r.width / step));
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    pts.push({ x: r.left + (r.width * i) / steps, y, delay, bright: true, ch });
  }
  return pts;
}

function collectGuiTargets() {
  const targets = [];
  const isMobile = window.innerWidth <= 640;

  targets.push(...sampleTextPoints(clockDateEl, clockDateEl.textContent, 6, 7, 70, 0.0, false));
  for (const slot of clockTimeEl.querySelectorAll('.clock-digit-slot')) {
    const digitEl = slot.querySelector('.clock-digit-char');
    const txt = digitEl ? digitEl.textContent : '';
    targets.push(...sampleTextPoints(slot, txt, isMobile ? 6 : 9, isMobile ? 7 : 10, 62, 0.04, true));
  }
  const colonEl = clockTimeEl.querySelector('.clock-colon');
  if (colonEl) {
    const cr = colonEl.getBoundingClientRect();
    const cx = cr.left + cr.width * 0.5;
    targets.push(
      { x: cx, y: cr.top + cr.height * 0.35, delay: 0.04, bright: true, ch: '#' },
      { x: cx, y: cr.top + cr.height * 0.65, delay: 0.04, bright: true, ch: '#' }
    );
  }

  const nameEl = document.getElementById('profile-name');
  const bioEl = document.getElementById('profile-bio');
  targets.push(...sampleTextPoints(nameEl, nameEl.textContent, isMobile ? 5 : 7, isMobile ? 6 : 8, 120, 0.10, true));
  targets.push(...sampleTextPoints(bioEl, bioEl.textContent, isMobile ? 7 : 9, 8, 80, 0.14, false));

  for (const btn of document.querySelectorAll('.social-item')) {
    targets.push(...sampleRectOutline(btn, 12, 0.18, true, false));
  }

  targets.push(...sampleRectOutline(spotifyBar, 20, 0.24, false, false));
  targets.push(...sampleRectOutline(document.querySelector('.music-cover'), 11, 0.26, true, false));
  targets.push(...sampleLinePoints(scrubber, 14, 0.28, '='));
  targets.push(...sampleLinePoints(volScrubber, 12, 0.30, '='));

  for (const btn of [prevBtn, playPauseBtn, nextBtn, lyricsToggleBtn, muteBtn]) {
    targets.push(...sampleRectOutline(btn, 12, 0.28, true, false));
  }

  if (!spotifyBar.classList.contains('lyrics-off')) {
    targets.push(...sampleRectOutline(document.querySelector('.sp-lyric-box'), 14, 0.32, false, true));
  }

  return targets;
}

// Enter profile — black hole shatters & assembles into exact real GUI
function enterProfile() {
  if (entered) return;
  entered = true;

  splashScreen.classList.add('collapsing');
  initAudioOutput();
  applyAudioOutput();

  if (audio.src) {
    playAudio();
  } else {
    initDataPromise.then(() => {
      if (audio.src) playAudio();
    });
  }

  profileScreen.classList.remove('hidden');
  profileScreen.classList.add('gui-assembling');
  profileScreen.setAttribute('aria-hidden', 'false');
  autoFitDock();
  fitLyricText();
  void profileScreen.offsetWidth;

  const guiTargets = collectGuiTargets();

  introCtrl.triggerCollapse(
    guiTargets,
    () => {
      splashScreen.classList.add('releasing');
      splashScreen.setAttribute('aria-hidden', 'true');
      profileScreen.classList.add('gui-reveal');

      if (!bgCtrl) {
        bgCtrl = startMintBackground(bgCanvas);
      } else {
        bgCtrl.refresh();
      }
      if (spLyricsWrap.offsetHeight > 24) {
        cachedLyricRowH = spLyricsWrap.offsetHeight;
      }
      progressCtrl.remeasure();
      volumeCtrl.remeasure();
      fitLyricText();
      syncLyricsAt(audio.currentTime || 0);
    },
    () => {
      profileScreen.classList.remove('gui-assembling', 'gui-reveal');
      splashScreen.classList.add('fade-out');
      splashScreen.style.display = 'none';
      introCtrl.destroy();
    }
  );
}

splashScreen.addEventListener('click', enterProfile);
splashScreen.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    enterProfile();
  }
});

// Smooth GPU scrubbers with spring square dot
function createGpuScrubber(rootEl, fillEl, thumbEl, onChange, onDragEnd) {
  let width = 0;
  let ratio = 0;
  let thumbScale = 1;
  let targetThumbScale = 1;
  let velScale = 0;
  let isDragging = false;
  let isHovered = false;

  function applyVisual() {
    const clamped = Math.max(0, Math.min(1, ratio));
    fillEl.style.transform = `scaleX(${clamped.toFixed(5)})`;
    const x = clamped * width;
    thumbEl.style.transform =
      `translate3d(${x.toFixed(2)}px, -50%, 0) scale(${thumbScale.toFixed(4)})`;
    rootEl.setAttribute('aria-valuenow', Math.round(clamped * 100));
  }

  function measureWidth() {
    width = rootEl.clientWidth || width;
    applyVisual();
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
    wakeUiLoop();
  });

  rootEl.addEventListener('pointerleave', () => {
    isHovered = false;
    if (!isDragging) {
      targetThumbScale = 1;
      wakeUiLoop();
    }
  });

  rootEl.addEventListener('pointerdown', e => {
    isDragging = true;
    rootEl.setPointerCapture(e.pointerId);
    targetThumbScale = 1.4;
    ratio = ratioFromEvent(e);
    applyVisual();
    onChange(ratio);
    wakeUiLoop();
  });

  rootEl.addEventListener('pointermove', e => {
    if (!isDragging) return;
    ratio = ratioFromEvent(e);
    applyVisual();
    onChange(ratio);
  });

  function finishDrag(e) {
    if (!isDragging) return;
    isDragging = false;
    if (rootEl.hasPointerCapture(e.pointerId)) {
      rootEl.releasePointerCapture(e.pointerId);
    }
    targetThumbScale = isHovered ? 1.25 : 1;
    wakeUiLoop();
    if (onDragEnd) onDragEnd(ratio);
  }

  rootEl.addEventListener('pointerup', finishDrag);
  rootEl.addEventListener('pointercancel', finishDrag);

  rootEl.tabIndex = 0;
  rootEl.addEventListener('keydown', e => {
    const step = e.shiftKey ? 0.1 : 0.02;
    let nextRatio = ratio;

    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') nextRatio -= step;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') nextRatio += step;
    else if (e.key === 'Home') nextRatio = 0;
    else if (e.key === 'End') nextRatio = 1;
    else return;

    e.preventDefault();
    ratio = Math.max(0, Math.min(1, nextRatio));
    applyVisual();
    onChange(ratio);
    if (onDragEnd) onDragEnd(ratio);
  });

  if (window.ResizeObserver) {
    const ro = new ResizeObserver(measureWidth);
    ro.observe(rootEl);
  }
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
      if (Math.abs(targetThumbScale - thumbScale) < 0.001 && Math.abs(velScale) < 0.001) {
        thumbScale = targetThumbScale;
        velScale = 0;
        applyVisual();
        return false;
      }
      applyVisual();
      return true;
    },
    remeasure: measureWidth
  };
}

let isRewinding = false;
let rewindStartRatio = 1;
let rewindStartTime = 0;
const REWIND_DURATION = 0.65;

let isFadingVol = false;
let volFadeFrom = 0.5;
let volFadeTo = 0;
let volFadeStartTime = 0;
const VOL_FADE_DURATION = 0.36;

const progressCtrl = createGpuScrubber(
  scrubber,
  scrubberFill,
  scrubberThumb,
  r => {
    isRewinding = false;
    if (!audio.duration) return;
    const newTime = r * audio.duration;
    audio.currentTime = newTime;
    curTimeEl.textContent = fmtTime(newTime);
    lastDisplayedSecond = Math.floor(newTime);
    syncLyricsAt(newTime);
  },
  r => {
    if (r >= 0.995 && audio.duration) {
      isRewinding = true;
      rewindStartRatio = r;
      rewindStartTime = performance.now();
      syncLyricsAt(0);
      wakeUiLoop();
    }
  }
);

const volumeCtrl = createGpuScrubber(volScrubber, volFill, volThumb, r => {
  isFadingVol = false;
  currentVolume = r;
  isMuted = r === 0;
  if (r > 0) lastVolume = r;
  applyAudioOutput();
  updateMuteIcon(r);
});

function updateMuteIcon(displayVol = isMuted ? 0 : currentVolume) {
  if (displayVol <= 0.005) muteBtn.innerHTML = ICON_VOL_MUTE;
  else if (displayVol < 0.5) muteBtn.innerHTML = ICON_VOL_LOW;
  else muteBtn.innerHTML = ICON_VOL_HIGH;
  muteBtn.setAttribute('aria-pressed', String(isMuted || currentVolume === 0));
}

applyAudioOutput();
volumeCtrl.setRatio(0.5);
updateMuteIcon(0.5);

muteBtn.addEventListener('click', () => {
  muteBtn.blur();
  initAudioOutput();

  const currentShown = isMuted ? (isFadingVol ? currentVolume : 0) : currentVolume;
  if (!isMuted && currentVolume > 0.005 && !isFadingVol) {
    lastVolume = currentVolume;
  }

  if (isMuted || (isFadingVol && volFadeTo === 0)) {
    isMuted = false;
    volFadeFrom = currentShown;
    volFadeTo = lastVolume > 0.005 ? lastVolume : 0.5;
  } else {
    isMuted = false;
    volFadeFrom = currentShown;
    volFadeTo = 0;
  }

  volFadeStartTime = performance.now();
  isFadingVol = true;
  muteBtn.setAttribute('aria-pressed', String(volFadeTo === 0));
  wakeUiLoop();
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
  if (!spLyricStage) return;

  if (lyrics.length === 0) {
    if (lyricCurrentEl) {
      const span = lyricCurrentEl.querySelector('.sp-lyric-line');
      if (span) span.textContent = '...';
    }
    return;
  }

  let idx = -1;
  for (let i = 0; i < lyrics.length; i++) {
    if (cur >= lyrics[i].time) idx = i;
    else break;
  }

  if (idx === lastLyricIdx) return;
  lastLyricIdx = idx;

  const text = idx >= 0 ? (lyrics[idx].text || '...') : '...';
  if (text === currentLyricText && spLyricStage.children.length === 1) return;
  currentLyricText = text;

  const prevEl = lyricCurrentEl;

  for (const child of [...spLyricStage.children]) {
    if (child !== prevEl) {
      child.getAnimations?.().forEach(a => a.cancel());
      child.remove();
    }
  }

  const nextEl = document.createElement('div');
  nextEl.className = 'sp-lyric-text';
  const span = document.createElement('span');
  span.className = 'sp-lyric-line';
  span.textContent = text;
  nextEl.appendChild(span);
  spLyricStage.appendChild(nextEl);
  fitLyricText(nextEl);
  lyricCurrentEl = nextEl;

  const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const duration = 460;

  if (prevEl) {
    prevEl.getAnimations?.().forEach(a => a.cancel());
    const outAnim = prevEl.animate(
      [
        { transform: 'translate3d(0, 0, 0)', opacity: 1 },
        { transform: 'translate3d(0, -16px, 0)', opacity: 0 }
      ],
      { duration: duration - 80, easing, fill: 'forwards' }
    );
    outAnim.onfinish = () => prevEl.remove();
    setTimeout(() => {
      if (prevEl.isConnected) prevEl.remove();
    }, duration + 60);
  }

  nextEl.animate(
    [
      { transform: 'translate3d(0, 16px, 0)', opacity: 0 },
      { transform: 'translate3d(0, 0, 0)', opacity: 1 }
    ],
    { duration, easing, fill: 'both' }
  );
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

let uiRafId = null;
let lastUiFrame = 0;

function wakeUiLoop() {
  if (uiRafId !== null) return;
  lastUiFrame = performance.now();
  uiRafId = requestAnimationFrame(uiTick);
}

function uiTick(now) {
  uiRafId = null;
  const dt = Math.min(0.033, (now - lastUiFrame) * 0.001);
  lastUiFrame = now;

  let keepRunning = false;

  if (progressCtrl.stepSpring(dt)) keepRunning = true;
  if (volumeCtrl.stepSpring(dt)) keepRunning = true;

  if (isFadingVol) {
    const elapsed = (now - volFadeStartTime) * 0.001;
    const p = Math.min(1, elapsed / VOL_FADE_DURATION);
    const val = volFadeFrom + (volFadeTo - volFadeFrom) * easeInOutCubic(p);

    currentVolume = val;
    volumeCtrl.setRatio(val);
    applyAudioOutput();
    updateMuteIcon(val);

    if (p >= 1) {
      isFadingVol = false;
      currentVolume = volFadeTo;
      isMuted = volFadeTo === 0;
      volumeCtrl.setRatio(volFadeTo);
      applyAudioOutput();
      updateMuteIcon(volFadeTo);
    } else {
      keepRunning = true;
    }
  }

  if (isRewinding) {
    const elapsed = (now - rewindStartTime) * 0.001;
    const p = Math.min(1, elapsed / REWIND_DURATION);
    const r = rewindStartRatio * (1 - easeInOutCubic(p));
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
      audio.currentTime = 0;
      progressCtrl.setRatio(0);
      lastDisplayedSecond = 0;
      curTimeEl.textContent = '0:00';
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      playAudio();
    } else {
      keepRunning = true;
    }
  } else if (!audio.paused && audio.duration && !progressCtrl.isDragging()) {
    const cur = audio.currentTime;
    progressCtrl.setRatio(cur / audio.duration);

    const wholeSec = Math.floor(cur);
    if (wholeSec !== lastDisplayedSecond) {
      lastDisplayedSecond = wholeSec;
      curTimeEl.textContent = fmtTime(cur);
    }

    syncLyricsAt(cur);
    keepRunning = true;
  }

  if (keepRunning) {
    uiRafId = requestAnimationFrame(uiTick);
  }
}

function smoothRewindToStart(shouldPlay = true) {
  if (!audio.duration) {
    audio.currentTime = 0;
    return;
  }
  const currentRatio = audio.currentTime / audio.duration;
  if (currentRatio < 0.02) {
    audio.currentTime = 0;
    progressCtrl.setRatio(0);
    curTimeEl.textContent = '0:00';
    lastDisplayedSecond = 0;
    syncLyricsAt(0);
    if (shouldPlay && audio.paused) playAudio();
    return;
  }
  isRewinding = true;
  rewindStartRatio = currentRatio;
  rewindStartTime = performance.now();
  audio.pause();
  syncLyricsAt(0);
  wakeUiLoop();
}

audio.addEventListener('ended', () => {
  if (progressCtrl.isDragging()) return;
  isRewinding = true;
  rewindStartRatio = 1;
  rewindStartTime = performance.now();
  syncLyricsAt(0);
  wakeUiLoop();
});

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
  initAudioOutput();
  applyAudioOutput();
  isRewinding = false;
  if (audio.paused) playAudio();
  else audio.pause();
});

audio.addEventListener('play', () => {
  playPauseBtn.innerHTML = ICON_PAUSE;
  musicCard.classList.remove('paused');
  songArtistEl.textContent = musicArtist;
  wakeUiLoop();
});

audio.addEventListener('pause', () => {
  if (isRewinding) return;
  playPauseBtn.innerHTML = ICON_PLAY;
  musicCard.classList.add('paused');
});

audio.addEventListener('error', () => {
  songArtistEl.textContent = 'Audio unavailable';
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  if (isFadingVol) {
    isFadingVol = false;
    currentVolume = volFadeTo;
    isMuted = volFadeTo === 0;
    volumeCtrl.setRatio(volFadeTo);
    applyAudioOutput();
    updateMuteIcon(volFadeTo);
  }
  updateClock();
  scheduleNextClockTick();
  if (!audio.paused || isRewinding) wakeUiLoop();
});

function handleAppResize() {
  if (!spotifyBar.classList.contains('lyrics-off') && spLyricsWrap.offsetHeight > 24) {
    cachedLyricRowH = spLyricsWrap.offsetHeight;
  }
  progressCtrl.remeasure();
  volumeCtrl.remeasure();
  fitLyricText();
  autoFitDock();
  if (bgCtrl) bgCtrl.refresh();
}

window.addEventListener('resize', handleAppResize);
window.addEventListener('orientationchange', () => setTimeout(handleAppResize, 120));

if (window.ResizeObserver && spLyricStage) {
  const lyricResizeObserver = new ResizeObserver(() => fitLyricText());
  lyricResizeObserver.observe(spLyricStage);
}

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    fitLyricText();
    if (bgCtrl) bgCtrl.refresh();
  });
}

// Activate custom cursor (desktop mouse only)
applyResizedCursor('./src/assets/pointer.cur', 32);

const initDataPromise = initData();
updateClock();
scheduleNextClockTick();