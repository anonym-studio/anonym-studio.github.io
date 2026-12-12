// hero の背景に、Web デモと同じ映像を流す（音と操作はなし。世界の保存もしない）
import { AutonomousCore, PerformanceGovernor, SoundVisualSync, makeContext, zeroTouch } from '../demo/js/core.js';
import { Renderer } from '../demo/js/renderer.js';

const canvas = document.querySelector('.hero-bg');
const motion = {
  tilt: [0, 0], shakeEnergy: 0, headingRadians: 0, impulseSequence: 0, attitudeQuaternion: [0, 0, 0, 1], hasAttitude: false,
};
const environment = { batteryLevel: 0.5, screenBrightness: 0.5, headingRadians: 0 };
const context = () => makeContext(Date.now() / 1000, environment);
const FRAME = 1 / 30;       // 背景なので 30fps で足りる

const core = new AutonomousCore(context());
const soundSync = new SoundVisualSync();
const budget = new PerformanceGovernor().currentBudget();
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
let renderer = null;
let visible = true;
let rafId = 0;
let lastTime = null;

function resize() {
  const w = Math.max(1, Math.round(canvas.clientWidth)), h = Math.max(1, Math.round(canvas.clientHeight));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  renderer.resize(w, h);
}

function step(dt) {
  core.evolutionMeter = 0;       // 進化（全面のフラッシュや画面の乱れ）は起こさない
  core.step(dt, context(), zeroTouch, motion);
  soundSync.update(dt, core.beatCount, core.dna);
  const camera = renderer.updateCamera(dt, canvas.width / canvas.height, motion);
  renderer.updateLinkEvents(dt, camera, budget.activeModuleCount);
  renderer.updateInstances();
  renderer.updateSynapses(budget.activeModuleCount, budget.maxSynapseSegments);
  renderer.updateColors(dt);
  return camera;
}

function frame(nowMs) {
  rafId = requestAnimationFrame(frame);
  const t = nowMs / 1000;
  if (lastTime !== null && t - lastTime < FRAME - 0.004) return;
  const dt = lastTime === null ? FRAME : t - lastTime;
  lastTime = t;
  resize();
  renderer.draw(step(dt), budget);
}

function drawStill() {
  resize();
  let camera;
  for (let i = 0; i < 60; i++) camera = step(FRAME);
  renderer.draw(camera, budget);
}

function update() {
  cancelAnimationFrame(rafId);
  lastTime = null;
  if (!renderer || !visible || document.hidden) return;
  if (still.matches) drawStill();
  else rafId = requestAnimationFrame(frame);
}

function setup() {
  try {
    renderer = new Renderer(canvas, core, soundSync);
  } catch (error) {
    console.warn(error);       // WebGL2 が使えなければ、背景は黒のまま
    return;
  }
  canvas.classList.add('ready');
  update();
}

if (canvas) {
  document.addEventListener('visibilitychange', update);
  still.addEventListener('change', update);
  window.addEventListener('resize', () => { if (still.matches) update(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); renderer = null; cancelAnimationFrame(rafId); });
  canvas.addEventListener('webglcontextrestored', setup);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(canvas);
  setup();
}
