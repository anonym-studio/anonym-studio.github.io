// ループ・入力・音声・UI（仕様書 10・13.4・14・15 章）
import {
  AutonomousCore, PerformanceGovernor, SoundVisualSync, makeContext, generateDNA, encodeWorldSave, decodeWorldSave,
} from './core.js';
import { Renderer, qmul, qconj, qaxis, qrotate } from './renderer.js';

const $ = id => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const D2R = Math.PI / 180;
const SAVE_KEY = 'c23.world';
const STATE_NAMES = ['CELL', 'RING', 'FILA', 'SOLID', 'LIQ'];

const canvas = $('view');
const params = new URLSearchParams(location.search);
// ?seed=1 で DNA を固定する（&anomaly=1 でアノマリー）。このときは世界を保存しない
const fixedSeed = /^\d+$/.test(params.get('seed') ?? '') ? BigInt(params.get('seed')) : null;

const env = heading => ({ batteryLevel: 0.5, screenBrightness: 0.5, headingRadians: heading });
const now = () => Date.now() / 1000;

// ---- 世界の引き継ぎ ----
let storedSave = null;
if (fixedSeed === null) {
  try { storedSave = decodeWorldSave(localStorage.getItem(SAVE_KEY)); } catch { /* 保存できない環境 */ }
}
const loadedAt = now();
const loadContext = makeContext(loadedAt, env(0));
let core;
try { core = new AutonomousCore(loadContext, storedSave); }
catch { storedSave = null; core = new AutonomousCore(loadContext); }
if (fixedSeed !== null) core.setup(loadContext, generateDNA(fixedSeed, null, params.get('anomaly') === '1' ? true : false));

function saveWorld(t) {
  if (fixedSeed !== null) return;
  try { localStorage.setItem(SAVE_KEY, encodeWorldSave(core.makeSave(t))); } catch { /* 保存できない環境 */ }
}

const governor = new PerformanceGovernor();
const soundSync = new SoundVisualSync();
let renderer;

// ---- 入力: タッチとマウス ----
let touch = { active: false, position: [0, 0], energy: 0, touchCount: 0, impulseSequence: 0 };
let lastLocation = null;
let swipe = null;

const norm = (x, y) => [(x / Math.max(canvas.clientWidth, 1)) * 2 - 1, 1 - (y / Math.max(canvas.clientHeight, 1)) * 2];
const local = p => { const r = canvas.getBoundingClientRect(); return [p.clientX - r.left, p.clientY - r.top]; };

function pointerBegan(p, count) {
  lastLocation = p;
  touch = { active: true, position: norm(...p), energy: 0.45, touchCount: Math.max(1, count), impulseSequence: touch.impulseSequence + 1 };
}
function pointerMoved(p, count) {
  const speed = lastLocation ? Math.min(1, Math.hypot(p[0] - lastLocation[0], p[1] - lastLocation[1]) / 28) : 0.2;
  lastLocation = p;
  touch = { active: true, position: norm(...p), energy: speed, touchCount: Math.max(1, count), impulseSequence: touch.impulseSequence };
}
function pointerEnded() {
  lastLocation = null;
  touch = { active: false, position: [0, 0], energy: 0, touchCount: 0, impulseSequence: touch.impulseSequence };
}

const centroid = list => {
  const a = local(list[0]), b = local(list[1]);
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
};

canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  pointerBegan(local(e.changedTouches[0]), e.touches.length);
  if (e.touches.length === 2) swipe = { start: centroid(e.touches), last: centroid(e.touches), time: performance.now() };
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  pointerMoved(local(e.changedTouches[0]), e.touches.length);
  if (swipe && e.touches.length >= 2) swipe.last = centroid(e.touches);
}, { passive: false });
for (const type of ['touchend', 'touchcancel']) {
  canvas.addEventListener(type, e => {
    e.preventDefault();
    if (swipe && e.touches.length < 2) {
      const dx = swipe.last[0] - swipe.start[0], dy = swipe.last[1] - swipe.start[1];
      if (type === 'touchend' && performance.now() - swipe.time <= 600 && Math.hypot(dx, dy) >= 60) {
        if (Math.abs(dx) > Math.abs(dy)) evolve(null);
        else if (dy < 0) evolve(true);
        else openMenu();
      }
      swipe = null;
    }
    if (e.touches.length === 0) pointerEnded();
  }, { passive: false });
}
let mouseDown = false;
canvas.addEventListener('mousedown', e => { if (e.button !== 0) return; mouseDown = true; pointerBegan(local(e), 1); });
window.addEventListener('mousemove', e => { if (mouseDown) pointerMoved(local(e), 1); });
window.addEventListener('mouseup', () => { if (mouseDown) { mouseDown = false; pointerEnded(); } });

// ---- 入力: 姿勢・傾き・振り ----
let orientation = null;
let acceleration = [0, 0, 0];
let smoothedShake = 0, lastShakeTime = 0, motionImpulse = 0;

window.addEventListener('deviceorientation', e => {
  if (e.alpha === null || e.beta === null || e.gamma === null) return;
  orientation = [e.alpha, e.beta, e.gamma];
});
window.addEventListener('devicemotion', e => {
  const a = e.acceleration;
  if (a && a.x !== null) acceleration = [a.x, a.y, a.z];
});

function sampleMotion() {
  const mag = Math.hypot(...acceleration) / 9.80665;
  smoothedShake = Math.max(clamp((mag - 0.18) / 1.35, 0, 1), smoothedShake * 0.86);
  const t = performance.now() / 1000;
  if (mag > 0.72 && t - lastShakeTime > 0.22) { lastShakeTime = t; motionImpulse++; }

  const sample = {
    tilt: [0, 0], shakeEnergy: smoothedShake, headingRadians: 0, impulseSequence: motionImpulse,
    attitudeQuaternion: [0, 0, 0, 1], hasAttitude: false,
  };
  if (!orientation) return sample;
  const [alpha, beta, gamma] = orientation;
  const angle = (((screen.orientation?.angle ?? window.orientation ?? 0) % 360) + 360) % 360;
  const deviceQuat = qmul(qmul(qaxis('z', alpha * D2R), qaxis('x', beta * D2R)), qaxis('y', gamma * D2R));
  const g = qrotate(qconj(deviceQuat), [0, 0, -1]);
  const v = angle === 270 ? [g[1], -g[0]] : angle === 90 ? [-g[1], g[0]] : [g[0], g[1]];
  sample.tilt = [clamp(v[0] * 1.45, -1, 1), clamp((v[1] + 0.65) * 1.35, -1, 1)];
  sample.headingRadians = (((alpha + 180) % 360) - 180) * D2R;
  sample.attitudeQuaternion = qmul(deviceQuat, qaxis('z', -angle * D2R));
  sample.hasAttitude = true;
  return sample;
}

// ---- 音声 ----
let audio = null;
let muted = false;
let audioFailed = false;

async function startAudio(context) {
  await context.audioWorklet.addModule(new URL('./worklet.js', import.meta.url));
  const node = new AudioWorkletNode(context, 'c23-synth', { numberOfInputs: 0, outputChannelCount: [2] });
  node.connect(context.destination);
  audio = { ctx: context, node };
}

function postAudioControls(context) {
  if (!audio) return;
  const d = core.dna;
  audio.node.port.postMessage({
    type: 'controls',
    controls: {
      pulsePhase: core.pulsePhase, pulseEnvelope: core.pulseEnvelope, basePulseHz: context.basePulseHz,
      interferenceLevel: core.interferenceLevel, accumulatedEnergy: core.accumulatedEnergy, dayPhase: context.dayPhase,
      touchX: core.smoothedTouch[0], touchY: core.smoothedTouch[1], touchActive: touch.active,
      beatCount: core.beatCount, subBeatCount: core.subBeatCount, resonanceCount: core.resonanceCount,
      resonanceIntensity: core.lastResonanceIntensity,
      dna: {
        dominantState: d.dominantState, isAnomaly: d.isAnomaly, scaleMode: d.scaleMode,
        euclideanPulses: d.euclideanPulses, euclideanRotation: d.euclideanRotation, tempoMultiplier: d.tempoMultiplier,
        rootSemitoneOffset: d.rootSemitoneOffset, echoBeatRatio: d.echoBeatRatio, echoDepth: d.echoDepth,
      },
      evolutionCount: core.evolutionCount, criticalTension: core.criticalTension, muted,
      motionChase: renderer.motionChase, motionChasePan: renderer.motionChasePan,
      linkNoteCount: renderer.linkNoteCount, linkNoteDegree: renderer.linkNoteDegree, linkNotePan: renderer.linkNotePan,
    },
  });
}

// ---- UI ----
function audioLabel(booting) {
  if (audioFailed) return 'AUDIO:UNAVAILABLE';
  if (booting) return muted ? 'AUDIO:OFF // TAP TO UNMUTE' : 'AUDIO:ON // TAP TO MUTE';
  return muted ? 'AUDIO:OFF' : 'AUDIO:ON';
}
function toggleAudio() {
  muted = !muted;
  $('boot-audio').textContent = audioLabel(true);
  $('menu-audio').textContent = audioLabel(false);
}
let lastStatus = '';
function updateStatus() {
  const d = core.dna;
  const hex = (d.seed & 0xFFFFn).toString(16).toUpperCase().padStart(4, '0');
  const tag = d.isAnomaly ? ' // ANOMALY' : d.isAlbinoMutation ? ' // ALBINO' : '';
  const text = `> GEN ${String(core.evolutionCount).padStart(4, '0')} // DNA #${hex} // ${STATE_NAMES[d.dominantState]}+${STATE_NAMES[d.secondaryState]}${tag}`;
  if (text === lastStatus) return;
  lastStatus = text;
  for (const id of ['status', 'menu-status']) {
    $(id).textContent = text;
    $(id).classList.toggle('anomaly', d.isAnomaly);
  }
}

// 次の世代までの進化メーター。臨界（78% 超）で表示を変える
let lastMeter = '';
function updateMeter() {
  const filled = Math.min(16, Math.floor(core.evolutionMeter * 16));
  const critical = core.criticalTension > 0;
  const text = `${critical ? 'CRITICAL' : 'NEXT GEN'} ${'▮'.repeat(filled)}${'▯'.repeat(16 - filled)}`;
  if (text === lastMeter) return;
  lastMeter = text;
  $('meter').textContent = text;
  $('meter').classList.toggle('critical', critical);
}

function evolve(forceAnomaly) {
  if (!running) return;
  const context = makeContext(now(), env(core.smoothedHeading));
  core.triggerIrreversibleEvolution(context, touch, forceAnomaly);
  saveWorld(context.unixTime);
  renderer.spawnRipple([0, 0], 1.0);
}

// ---- システムメニューとコマンドバー ----
let returnFocus = null;
function openMenu() {
  if (!running || !$('menu').hidden) return;
  pointerEnded();
  mouseDown = false;
  returnFocus = document.activeElement;
  $('menu').hidden = false;
  $('dock').hidden = true;
  $('menu-close').focus();
}
function closeMenu() {
  if ($('menu').hidden) return;
  $('menu').hidden = true;
  $('dock').hidden = false;
  returnFocus?.focus?.();
  wakeDock();
}

// しばらく操作がなければ、コマンドバーを薄くする
let idleTimer = 0;
function wakeDock() {
  $('dock').classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => $('dock').classList.add('idle'), 3000);
}
window.addEventListener('pointermove', wakeDock);
window.addEventListener('pointerdown', wakeDock);

$('dock-evolve').addEventListener('click', () => evolve(null));
$('dock-anomaly').addEventListener('click', () => evolve(true));
$('dock-menu').addEventListener('click', openMenu);
$('menu-evolve').addEventListener('click', () => { closeMenu(); evolve(null); });
$('menu-anomaly').addEventListener('click', () => { closeMenu(); evolve(true); });
$('menu-guide').addEventListener('click', () => {
  $('guide').hidden = !$('guide').hidden;
  $('menu-guide').setAttribute('aria-expanded', String(!$('guide').hidden));
});
$('menu-audio').addEventListener('click', toggleAudio);
$('menu-close').addEventListener('click', closeMenu);
$('menu').addEventListener('click', e => { if (e.target === $('menu')) closeMenu(); });
if (document.fullscreenEnabled) {
  $('menu-full').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
    closeMenu();
  });
} else {
  $('menu-full').hidden = true;
}
canvas.addEventListener('contextmenu', e => { e.preventDefault(); openMenu(); });

// ---- ループ ----
let running = false;
let rafId = 0;
let lastNow = null;
let pausedAt = null;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  renderer.resize(w, h);
}

function frame(nowMs) {
  rafId = requestAnimationFrame(frame);
  const t = nowMs / 1000;
  const dt = lastNow === null ? 1 / 60 : Math.max(0, t - lastNow);
  lastNow = t;
  resize();

  const motion = sampleMotion();
  const context = makeContext(now(), env(motion.headingRadians));
  const events = core.step(dt, context, touch, motion);
  if (events.didEvolveWorld) saveWorld(context.unixTime);
  soundSync.update(dt, core.beatCount, core.dna);

  const budget = governor.update(dt, { gpuTimeMs: 0, frameDtMs: dt * 1000, thermal: 0 }, events.didEvolveWorld);
  if (budget.didCull) renderer.spawnRipple([0, 0], 0.55);
  renderer.updateRipples(dt, events, touch);

  postAudioControls(context);
  const camera = renderer.updateCamera(dt, canvas.width / canvas.height, motion);
  renderer.updateLinkEvents(dt, camera, budget.activeModuleCount);
  renderer.updateInstances();
  renderer.updateSynapses(budget.activeModuleCount, budget.maxSynapseSegments);
  renderer.updateColors(dt);
  renderer.draw(camera, budget);
  updateStatus();
  updateMeter();
}

function start() {
  if (running) return;
  running = true;

  // iOS は、許可の要求と AudioContext の再開を、ユーザー操作の中（最初の await より前）で呼ぶ必要がある
  let context = null;
  try {
    context = new AudioContext({ latencyHint: 'interactive' });
    context.resume();
  } catch { /* 下で失敗扱いにする */ }
  for (const type of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) {
    type?.requestPermission?.().catch(() => {});
  }
  const fail = () => { audioFailed = true; $('menu-audio').textContent = audioLabel(false); };
  if (context?.audioWorklet) startAudio(context).catch(fail); else fail();

  if (core.advance(now() - loadedAt, makeContext(now(), env(0)))) saveWorld(now());
  $('boot').hidden = true;
  $('hud').hidden = false;
  $('dock').hidden = false;
  wakeDock();
  rafId = requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (!running) return;
  if (document.hidden) {
    cancelAnimationFrame(rafId);
    pausedAt = now();
    saveWorld(pausedAt);
    pointerEnded();
    mouseDown = false;
    audio?.ctx.suspend();
  } else if (pausedAt !== null) {
    const t = now();
    if (core.advance(t - pausedAt, makeContext(t, env(core.smoothedHeading)))) saveWorld(t);
    pausedAt = null;
    lastNow = null;
    audio?.ctx.resume();
    audio?.node.port.postMessage({ type: 'reset' });
    rafId = requestAnimationFrame(frame);
  }
});
window.addEventListener('pagehide', () => { if (running && !document.hidden) saveWorld(now()); });

canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(rafId); });
canvas.addEventListener('webglcontextrestored', () => {
  renderer = new Renderer(canvas, core, soundSync);
  if (running && !document.hidden) { lastNow = null; rafId = requestAnimationFrame(frame); }
});

window.addEventListener('keydown', e => {
  if (!running || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === 'escape' || key === '/') { e.preventDefault(); if ($('menu').hidden) openMenu(); else closeMenu(); }
  else if (key === 'e') evolve(null);
  else if (key === 'a') evolve(true);
  else if (key === 'm') toggleAudio();
});

// ---- 起動 ----
if (storedSave) {
  const n = core.generationsPassedWhileAway;
  $('resume').textContent = n === 0 ? '> WORLD RESUMED'
    : `> ${n} GENERATION${n === 1 ? '' : 'S'} PASSED WHILE YOU WERE AWAY`;
}
$('boot-audio').addEventListener('click', toggleAudio);
try {
  renderer = new Renderer(canvas, core, soundSync);
  $('start').addEventListener('click', start);
} catch (error) {
  console.error(error);
  $('start').disabled = true;
  $('start').textContent = 'WEBGL2 UNAVAILABLE';
}
