// ブラウザで試せる簡易版。アプリの音源とは別の、小さな Web Audio の合成。
(() => {
  const hero = document.querySelector('.hero');
  if (!hero) return;
  const BPM = 135;
  const SCALE = [0, 3, 5, 7, 10];
  const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  // s: 音、a: 強い音、-: 休み。off は音階の段のずれ。
  const PATTERNS = {
    pulse: { steps: 'ssssssss', off: [] },
    tresillo: { steps: 'a--a--s-', off: [] },
    offbeat: { steps: '-s-s-s-s', off: [] },
    acid: { steps: 'assa-ssas-sassas', off: [0, 0, 5, 2, 0, -2, 0, 5, 7, 0, 0, 3, -2, 0, 5, 2] },
  };
  const SOUNDS = {
    pluck: { wave: 'sawtooth', cut: 900, env: 2600, q: 3, decay: .16, oct: 1 },
    fatbass: { wave: 'sawtooth', cut: 160, env: 700, q: 4, decay: .3, oct: 0 },
    lead: { wave: 'sawtooth', cut: 2200, env: 2400, q: 6, decay: .28, oct: 2 },
    pad: { wave: 'triangle', cut: 1100, env: 500, q: 1, decay: .7, oct: 1, attack: .12 },
    acid: { wave: 'sawtooth', cut: 240, env: 1900, q: 17, decay: .17, oct: 0 },
    chip: { wave: 'square', cut: 6000, env: 0, q: .7, decay: .12, oct: 2 },
  };

  const pads = [...hero.querySelectorAll('.pad')];
  const note = hero.querySelector('.note');
  const tiltBar = hero.querySelector('.meter.tilt i');
  const powerBar = hero.querySelector('.meter.power i');
  const cells = [...hero.querySelectorAll('.heat i')];
  let sound = 'acid';
  let ctx, master, delaySend;
  let held = null, tilt = .35, across = .5, power = 0, heat = 0;
  let nextTime = 0, step = 0, timer = 0, frame = 0, last = null, previous = 0;

  function setup() {
    if (ctx) return true;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    ctx = new Audio();
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = .22;
    master.connect(limit);
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 60 / BPM * .75;
    const back = ctx.createGain();
    back.gain.value = .38;
    delaySend = ctx.createGain();
    delaySend.gain.value = 0;
    delaySend.connect(delay);
    delay.connect(back).connect(delay);
    delay.connect(master);
    return true;
  }

  function midi(offset = 0) {
    const degree = Math.max(0, Math.round(tilt * 10) + offset);
    return 36 + 12 * Math.floor(degree / 5) + SCALE[degree % 5];
  }

  function voice(time, kind, offset, length) {
    const s = SOUNDS[sound];
    const accent = kind === 'a';
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = s.wave;
    osc.frequency.value = 440 * 2 ** ((midi(offset) + 12 * s.oct - 69) / 12);
    filter.type = 'lowpass';
    filter.Q.value = s.q + heat * 6;
    const base = s.cut * (.6 + across * .9 + heat * 2.2);
    const peak = Math.min(base + s.env * (accent ? 1.5 : 1) * (1 + heat), 12000);
    filter.frequency.setValueAtTime(peak, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(base, 60), time + s.decay);
    const attack = s.attack || .004;
    const level = (accent ? 1 : .68) * (s.wave === 'square' ? .5 : 1) * (s.q > 10 ? .65 : 1);
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.exponentialRampToValueAtTime(level, time + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, time + attack + Math.max(s.decay, length * .9));
    osc.connect(filter).connect(gain).connect(master);
    gain.connect(delaySend);
    osc.start(time);
    osc.stop(time + attack + Math.max(s.decay, length) + .05);
  }

  function schedule() {
    const pad = held;
    if (!pad) return;
    const pattern = PATTERNS[pad.el.dataset.pattern];
    const length = 60 / BPM / Number(pad.el.dataset.per);
    while (nextTime < ctx.currentTime + .1) {
      const i = step % pattern.steps.length;
      const kind = pattern.steps[i];
      if (kind !== '-') voice(nextTime, kind, pattern.off[i] || 0, length);
      const wait = Math.max(0, (nextTime - ctx.currentTime) * 1000);
      setTimeout(() => {
        if (held !== pad) return;
        pad.marks.forEach((m, n) => m.classList.toggle('now', n === i));
        if (kind !== '-') note.textContent = name(midi(pattern.off[i] || 0));
      }, wait);
      nextTime += length;
      step++;
    }
  }

  const name = m => NAMES[m % 12] + (Math.floor(m / 12) - 1);

  function begin(el) {
    if (!setup()) return;
    ctx.resume();
    end();
    held = { el, marks: [...el.querySelectorAll('.steps i')] };
    el.classList.add('on');
    step = 0;
    nextTime = ctx.currentTime + .03;
    schedule();
    timer = setInterval(schedule, 25);
    wake();
  }

  function end() {
    if (!held) return;
    held.el.classList.remove('on');
    held.marks.forEach(m => m.classList.remove('now'));
    held = null;
    last = null;
    clearInterval(timer);
  }

  function place(event) {
    const box = held.el.parentElement.getBoundingClientRect();
    tilt = clamp(1 - (event.clientY - box.top + 40) / (box.height + 80));
    const pad = held.el.getBoundingClientRect();
    across = clamp((event.clientX - pad.left) / pad.width);
    held.el.querySelector('.finger').style.left = `calc(${across * 100}% - 1.5px)`;
    if (last) {
      const speed = Math.hypot(event.clientX - last.x, event.clientY - last.y) / Math.max(event.timeStamp - last.t, 8);
      power = Math.max(power, clamp(speed / 2.2));
    }
    last = { x: event.clientX, y: event.clientY, t: event.timeStamp };
  }

  const clamp = v => Math.min(Math.max(v, 0), 1);

  function draw(now) {
    const dt = Math.min((now - previous) / 1000, .05);
    previous = now;
    power *= Math.exp(-dt * 5);
    const effort = held ? Math.max(power - .2, 0) / .8 : 0;
    heat = clamp(heat + effort * dt / 3.5 - Math.max(1 - effort * 2, 0) * (heat / 4 + .02) * dt);
    if (delaySend) delaySend.gain.value = Math.max(heat - .4, 0) * .8;
    hero.style.setProperty('--lift', tilt.toFixed(3));
    hero.style.setProperty('--hue', Math.round(225 + tilt * 105));
    hero.style.setProperty('--heat', heat.toFixed(3));
    if (!held) note.textContent = name(midi());
    tiltBar.style.transform = `scaleX(${tilt})`;
    powerBar.style.transform = `scaleX(${power})`;
    cells.forEach((c, i) => c.classList.toggle('on', heat * 10 > i + .5));
    frame = held || heat > .005 || power > .01 ? requestAnimationFrame(draw) : 0;
  }

  function wake() {
    if (frame) return;
    previous = performance.now();
    frame = requestAnimationFrame(draw);
  }

  for (const el of pads) {
    el.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.preventDefault();
      el.focus({ preventScroll: true });
      el.setPointerCapture(e.pointerId);
      begin(el);
      if (held) place(e);
    });
    el.addEventListener('pointermove', e => { if (held?.el === el) place(e); });
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('keydown', e => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) begin(el);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        tilt = clamp(tilt + (e.key === 'ArrowUp' ? .1 : -.1));
        wake();
      }
    });
    el.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') end(); });
    el.addEventListener('blur', end);
  }
  window.addEventListener('blur', end);
  document.addEventListener('visibilitychange', () => { if (document.hidden) end(); });

  // 音色の選択。押すと短く鳴らす。
  const buttons = [...document.querySelectorAll('.sound')];
  for (const b of buttons) {
    b.addEventListener('click', () => {
      sound = b.dataset.sound;
      buttons.forEach(x => x.setAttribute('aria-pressed', x === b));
      hero.querySelector('.sound-name').textContent = b.querySelector('b').textContent;
      if (!setup()) return;
      ctx.resume();
      const t = ctx.currentTime + .03;
      const beat = 60 / BPM / 2;
      [0, 2, 4, 5].forEach((offset, i) => voice(t + i * beat, i ? 's' : 'a', offset, beat));
    });
  }
})();
