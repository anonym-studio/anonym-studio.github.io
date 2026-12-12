// WebGL2 の描画（仕様書 11・12 章）
import {
  MatterState, LinkEventTracker, add, len, makeCrystalModuleMesh, makeIcoWire, makeSpaceMarkers, linkKey,
} from './core.js';
import * as SH from './shaders.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const MODE_SCALE_LENGTHS = [6, 7, 7, 6, 6];      // 音声エンジンの MODE_SCALES と同じ長さ

export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qconj = q => [-q[0], -q[1], -q[2], q[3]];
export const qaxis = (axis, a) => {
  const s = Math.sin(a / 2), c = Math.cos(a / 2);
  return axis === 'x' ? [s, 0, 0, c] : axis === 'y' ? [0, s, 0, c] : [0, 0, s, c];
};
export const qrotate = (q, v) => qmul(qmul(q, [v[0], v[1], v[2], 0]), qconj(q)).slice(0, 3);
const qnormalize = q => { const l = Math.hypot(...q) || 1; return q.map(v => v / l); };

function quatToMat4([x, y, z, w]) {
  return [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y), 0,
    2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x), 0,
    2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y), 0,
    0, 0, 0, 1];
}
function perspective(fovY, aspect, n, f) {
  const y = 1 / Math.tan(fovY * 0.5), x = y / aspect, r = f - n;
  return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, -(f + n) / r, -1, 0, 0, -2 * f * n / r, 0];
}
function mul4(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}

/** pos・回転・拡大から、列優先の 4x4 行列を dst[o..o+15] へ書く（R = Rz · Ry · Rx）。 */
function writeTransform(dst, o, p, e, s) {
  const cx = Math.cos(e[0]), sx = Math.sin(e[0]), cy = Math.cos(e[1]), sy = Math.sin(e[1]), cz = Math.cos(e[2]), sz = Math.sin(e[2]);
  dst[o] = cz * cy * s[0]; dst[o + 1] = sz * cy * s[0]; dst[o + 2] = -sy * s[0]; dst[o + 3] = 0;
  dst[o + 4] = (cz * sy * sx - sz * cx) * s[1]; dst[o + 5] = (sz * sy * sx + cz * cx) * s[1]; dst[o + 6] = cy * sx * s[1]; dst[o + 7] = 0;
  dst[o + 8] = (cz * sy * cx + sz * sx) * s[2]; dst[o + 9] = (sz * sy * cx - cz * sx) * s[2]; dst[o + 10] = cy * cx * s[2]; dst[o + 11] = 0;
  dst[o + 12] = p[0]; dst[o + 13] = p[1]; dst[o + 14] = p[2]; dst[o + 15] = 1;
}

export class Renderer {
  constructor(canvas, core, soundSync) {
    this.canvas = canvas;
    this.core = core;
    this.soundSync = soundSync;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
    if (!gl) throw new Error('WebGL2');
    this.gl = gl;
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));

    // カメラと被写体
    this.initialized = false;
    this.anchor = [0, 0, 0];
    this.velocity = [0, 0, 0];
    this.motionChase = 0;
    this.motionChasePan = 0;
    this.smoothPrimary = [...core.dna.primaryColor];
    this.smoothAccent = [...core.dna.accentColor];
    // 波紋
    this.ripples = Array.from({ length: 8 }, () => ({ origin: [0, 0], age: -1, intensity: 0 }));
    this.nextSlot = 0;
    this.lastRippleImpulse = 0;
    this.lastDragPos = [0, 0];
    // 接続線の出来事
    this.tracker = new LinkEventTracker();
    this.linkFlashes = new Map();
    this.linkNoteCount = 0;
    this.linkNoteDegree = 0;
    this.linkNotePan = 0;
    // インスタンス
    this.instances = new Float32Array(64 * 20);
    this.history = [];
    this.historyWrite = 0;
    this.synapseData = new Float32Array(220 * 2 * 5);
    this.ballData = new Float32Array(16 * 4);
    this.rippleData = new Float32Array(8 * 4);

    this.buildPrograms();
    this.buildGeometry();
    this.width = 0;
    this.height = 0;
  }

  // ---- 初期化 ----
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  buildPrograms() {
    this.prog = {
      module: this.program(SH.MODULE_VS, SH.MODULE_FS),
      wire: this.program(SH.WIRE_VS, SH.WIRE_FS),
      particle: this.program(SH.PARTICLE_VS, SH.PARTICLE_FS),
      ball: this.program(SH.FULLSCREEN_VS, SH.BALL_FS),
      ripple: this.program(SH.FULLSCREEN_VS, SH.RIPPLE_FS),
      bloomH: this.program(SH.FULLSCREEN_VS, SH.BLOOM_H_FS),
      bloomV: this.program(SH.FULLSCREEN_VS, SH.BLOOM_V_FS),
      composite: this.program(SH.FULLSCREEN_VS, SH.COMPOSITE_FS),
    };
  }

  buildGeometry() {
    const gl = this.gl;
    const buffer = (data, usage = gl.STATIC_DRAW) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      return b;
    };
    const attrib = (loc, size, stride, offset, divisor = 0) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(loc, divisor);
    };

    const mesh = new Float32Array(makeCrystalModuleMesh().flatMap(v => [...v.l0, ...v.l1, ...v.normal, ...v.bary, ...v.reveal]));
    this.meshCount = mesh.length / 15;
    const meshBuffer = buffer(mesh);
    const moduleVAO = () => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, meshBuffer);
      for (let k = 0; k < 5; k++) attrib(k, 3, 60, k * 12);
      const inst = buffer(this.instances.byteLength, gl.DYNAMIC_DRAW);
      for (let k = 0; k < 4; k++) attrib(5 + k, 4, 80, k * 16, 1);
      attrib(9, 4, 80, 64, 1);
      return { vao, inst };
    };
    this.modules = moduleVAO();
    this.ghost = moduleVAO();

    const wireVAO = (data, usage) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vbo = buffer(data, usage);
      attrib(0, 4, 20, 0);
      attrib(1, 1, 20, 16);
      return { vao, vbo };
    };
    const withGlow = list => {
      const out = [];
      for (let i = 0; i < list.length; i += 4) out.push(list[i], list[i + 1], list[i + 2], list[i + 3], 0);
      return new Float32Array(out);
    };
    const core = withGlow(makeIcoWire()), markers = withGlow(makeSpaceMarkers());
    this.coreWire = { ...wireVAO(core), count: core.length / 5 };
    this.markers = { ...wireVAO(markers), count: markers.length / 5 };
    this.synapse = { ...wireVAO(this.synapseData.byteLength, gl.DYNAMIC_DRAW), count: 0 };

    this.emptyVAO = gl.createVertexArray();
    gl.bindVertexArray(null);
  }

  target(w, h, depth) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.hdr ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, this.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) {
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let rb = null;
    if (depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    return { fbo, tex, rb, w, h };
  }

  resize(w, h) {
    if (w === this.width && h === this.height) return;
    const gl = this.gl;
    for (const t of [this.scene, this.bloomA, this.bloomB]) {
      if (!t) continue;
      gl.deleteFramebuffer(t.fbo);
      gl.deleteTexture(t.tex);
      if (t.rb) gl.deleteRenderbuffer(t.rb);
    }
    this.width = w;
    this.height = h;
    const size = f => [Math.max(1, Math.floor(w * f)), Math.max(1, Math.floor(h * f))];
    this.scene = this.target(...size(0.85), true);
    this.bloomA = this.target(...size(0.25), false);
    this.bloomB = this.target(...size(0.25), false);
  }

  // ---- 波紋 ----
  spawnRipple(origin, intensity) {
    this.ripples[this.nextSlot] = { origin: [...origin], age: 0, intensity: clamp(intensity, 0.3, 1) };
    this.nextSlot = (this.nextSlot + 1) % 8;
  }

  updateRipples(dt, events, touch) {
    for (const r of this.ripples) if (r.age >= 0) { r.age += dt / 0.85; if (r.age >= 1) r.age = -1; }
    if (touch.impulseSequence !== this.lastRippleImpulse) {
      this.lastRippleImpulse = touch.impulseSequence;
      this.lastDragPos = [...touch.position];
      this.spawnRipple(touch.position, 0.65);
    } else if (touch.active) {
      if (Math.hypot(touch.position[0] - this.lastDragPos[0], touch.position[1] - this.lastDragPos[1]) > 0.24) {
        this.lastDragPos = [...touch.position];
        this.spawnRipple(touch.position, 0.45 + touch.energy * 0.25);
      }
    }
    if (events.didResonate && touch.active) this.spawnRipple(touch.position, 0.85 + events.resonanceIntensity * 0.15);
  }

  // ---- カメラ ----
  updateCamera(dt, aspect, motion) {
    const core = this.core, dna = core.dna, cdt = clamp(dt, 0.001, 0.1);
    const q = motion.hasAttitude ? qnormalize(motion.attitudeQuaternion) : qaxis('y', core.continuousTime * 0.18);
    const view = quatToMat4(qconj(q));
    const fwd = qrotate(q, [0, 0, -1]), right = qrotate(q, [1, 0, 0]), up = qrotate(q, [0, 1, 0]);
    const dist = Math.max(1.7, dna.cameraDistance - core.criticalTension * 0.85 - core.pulseEnvelope * 0.18 - this.soundSync.beatHit * 0.14);
    const desired = add(add(scale(fwd, dist), scale(right, core.smoothedTouch[0] * 0.65)), scale(up, core.smoothedTouch[1] * 0.65));

    if (!this.initialized) { this.anchor = desired; this.velocity = [0, 0, 0]; this.initialized = true; }
    else {
      const [k, c] = [[13.5, 6.4], [9.0, 5.4], [6.8, 4.6], [10.5, 6.2], [5.5, 4.2]][dna.dominantState];
      const boost = dna.isAnomaly ? 1.55 : 1.0;
      const accel = sub(scale(sub(desired, this.anchor), k * boost), scale(this.velocity, c));
      this.velocity = add(this.velocity, scale(accel, cdt));
      this.anchor = add(this.anchor, scale(this.velocity, cdt));
    }
    const offset = sub(this.anchor, desired);
    const lag = len(offset) / Math.max(dist, 0.1);
    const speed = len(this.velocity) / Math.max(dist, 0.1);
    const chaseTarget = Math.min(1, Math.max(0, lag - 0.04) * 2.4 + Math.max(0, speed - 0.15) * 0.35);
    this.motionChase += (chaseTarget - this.motionChase) * Math.min(1, cdt * (chaseTarget > this.motionChase ? 14 : 3.5));
    const panTarget = clamp(dot(offset, right) / Math.max(dist, 0.1) * 2.5, -1, 1);
    this.motionChasePan += (panTarget - this.motionChasePan) * Math.min(1, cdt * 8);

    const fov = aspect > 1 ? 2 * Math.atan(Math.tan(dna.cameraFov * 0.5) / aspect) : dna.cameraFov;
    return { viewProjection: mul4(perspective(fov, aspect, 0.08, 60.0), view), right, up, forward: fwd, fov };
  }

  // ---- 接続線がつながる瞬間 ----
  updateLinkEvents(dt, camera, activeCount) {
    const core = this.core, flashes = this.linkFlashes;
    for (const [k, v] of flashes) { const n = v * Math.exp(-dt / 0.25); if (n < 0.02) flashes.delete(k); else flashes.set(k, n); }
    const visible = Math.min(core.dna.dominantState === MatterState.Liquid ? 16 : activeCount, 64);
    const nodes = [];
    for (let i = 0; i < visible; i++) if (len(core.modules[i].scale) > 0.05) nodes.push([i, core.modules[i].position]);
    const link = this.tracker.update(dt, nodes, core.dna.synapseThreshold);
    if (!link) return;
    const mid = scale(add(core.modules[link[0]].position, core.modules[link[1]].position), 0.5);
    const extent = nodes.reduce((e, [, p]) => Math.max(e, len(p)), 0.3);
    const x = clamp(dot(mid, camera.right) / extent, -1, 1);
    const y = clamp(dot(mid, camera.up) / extent, -1, 1);
    this.linkNoteDegree = LinkEventTracker.degree(y, MODE_SCALE_LENGTHS[Math.abs(core.dna.scaleMode) % 5]);
    this.linkNotePan = x;
    this.linkNoteCount++;
    flashes.set(linkKey(link[0], link[1]), 1);
  }

  linkGlow(i) {
    let g = 0;
    for (const [k, v] of this.linkFlashes) {
      const [a, b] = k.split('-').map(Number);
      if (a === i || b === i) g = Math.max(g, v);
    }
    return g;
  }

  updateInstances() {
    const data = this.instances, beat = this.soundSync.beatHit, k = 1 + beat * 0.09;
    for (let i = 0; i < 64; i++) {
      const m = this.core.modules[i], o = i * 20;
      writeTransform(data, o, add(this.anchor, m.position), m.euler, scale(m.scale, k));
      data[o + 16] = m.energy + beat * 0.45 + this.linkGlow(i) * 1.2;
      data[o + 17] = i / 64;
      data[o + 18] = 0;
      data[o + 19] = m.subdivision;
    }
    const copy = data.slice();
    if (this.history.length < 24) { this.history.push(copy); this.historyWrite = this.history.length % 24; }
    else { this.history[this.historyWrite] = copy; this.historyWrite = (this.historyWrite + 1) % 24; }
  }

  ghostSnapshot(framesAgo = 12) {
    const h = this.history;
    if (h.length <= framesAgo) return null;
    return h[(this.historyWrite - 1 - framesAgo + h.length * 2) % h.length];
  }

  updateSynapses(activeCount, maxSegments) {
    const core = this.core, data = this.synapseData, capped = Math.min(activeCount, 64);
    const indices = [];
    for (let i = 0; i < capped; i++) if (len(core.modules[i].scale) > 0.05) indices.push(i);
    const maxSq = core.dna.synapseThreshold ** 2, limit = Math.min(maxSegments, 220);
    let count = 0;
    const write = (p, glow) => {
      const o = count++ * 5;
      data[o] = p[0]; data[o + 1] = p[1]; data[o + 2] = p[2]; data[o + 3] = 3; data[o + 4] = glow;
    };
    outer: for (let n = 0; n < indices.length; n++) {
      for (let m = n + 1; m < indices.length; m++) {
        const i = indices[n], j = indices[m];
        const a = core.modules[i].position, b = core.modules[j].position;
        const dSq = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
        if (dSq > maxSq || dSq <= 0.0001) continue;
        const glow = this.linkFlashes.get(linkKey(i, j)) ?? 0;
        write(add(this.anchor, a), glow);
        write(add(this.anchor, b), glow);
        if (count >= limit * 2) break outer;
      }
    }
    this.synapse.count = count;
  }

  updateColors(dt) {
    const rate = Math.min(1, dt * 3.5);
    for (let k = 0; k < 3; k++) {
      this.smoothPrimary[k] += (this.core.dna.primaryColor[k] - this.smoothPrimary[k]) * rate;
      this.smoothAccent[k] += (this.core.dna.accentColor[k] - this.smoothAccent[k]) * rate;
    }
  }

  // ---- 描画 ----
  frameUniforms(prog, camera) {
    const gl = this.gl, u = prog.u, core = this.core;
    gl.useProgram(prog.p);
    if (u.uViewProj) gl.uniformMatrix4fv(u.uViewProj, false, camera.viewProjection);
    if (u.uPrimary) gl.uniform3fv(u.uPrimary, this.smoothPrimary);
    if (u.uAccent) gl.uniform3fv(u.uAccent, this.smoothAccent);
    if (u.uAnchor) gl.uniform3fv(u.uAnchor, this.anchor);
    const scalars = {
      uTime: core.continuousTime, uPulse: core.pulseEnvelope + this.soundSync.beatHit * 0.6, uInterference: core.interferenceLevel,
      uResonance: core.resonancePulse, uTension: core.criticalTension, uFlash: core.evolutionFlash, uMeter: core.evolutionMeter,
    };
    for (const [name, value] of Object.entries(scalars)) if (u[name]) gl.uniform1f(u[name], value);
  }

  mode(name) {
    const gl = this.gl;
    gl.enable(gl.DEPTH_TEST);
    if (name === 'solid') {
      gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND);
    } else {
      gl.depthFunc(name === 'additiveW' ? gl.LESS : gl.LEQUAL);
      gl.depthMask(name === 'additiveW');
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
  }

  draw(camera, budget) {
    const gl = this.gl, core = this.core, dna = core.dna, P = this.prog;
    const aspect = this.width / this.height;
    const beatScale = 1 + this.soundSync.beatHit * 0.09;

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
    gl.viewport(0, 0, this.scene.w, this.scene.h);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // A. 空間マーカー
    this.mode('additiveRO');
    this.frameUniforms(P.wire, camera);
    gl.bindVertexArray(this.markers.vao);
    gl.drawArrays(gl.LINES, 0, this.markers.count);

    // B. 液体メタボール
    const liquidWeight = dna.dominantState === MatterState.Liquid ? 1 - dna.secondaryBlend * 0.45
      : dna.secondaryState === MatterState.Liquid ? dna.secondaryBlend : 0;
    if (liquidWeight > 0.08) {
      const u = P.ball.u, tanHalf = Math.tan(camera.fov * 0.5);
      gl.useProgram(P.ball.p);
      for (let i = 0; i < 16; i++) {
        const m = core.modules[i];
        this.ballData.set([...m.position, clamp((m.scale[0] + m.scale[1] + m.scale[2]) / 3, 0.22, 0.78) * beatScale], i * 4);
      }
      gl.uniform4f(u.uCamRight, ...camera.right, aspect * tanHalf);
      gl.uniform4f(u.uCamUp, ...camera.up, tanHalf);
      gl.uniform4f(u.uCamFwd, ...camera.forward, liquidWeight);
      gl.uniform4f(u.uAnchorT, ...this.anchor, core.continuousTime);
      gl.uniform4f(u.uPrimaryPulse, ...this.smoothPrimary, core.pulseEnvelope);
      gl.uniform4f(u.uAccentInter, ...this.smoothAccent, core.interferenceLevel);
      gl.uniform4fv(u.uBalls, this.ballData);
      gl.bindVertexArray(this.emptyVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // C. 中心核・モジュール・ゴースト
    if (dna.dominantState !== MatterState.Liquid) {
      this.mode('additiveW');
      this.frameUniforms(P.wire, camera);
      gl.bindVertexArray(this.coreWire.vao);
      gl.drawArrays(gl.LINES, 0, this.coreWire.count);

      this.mode('solid');
      this.frameUniforms(P.module, camera);
      gl.bindVertexArray(this.modules.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.modules.inst);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instances);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.meshCount, budget.activeModuleCount);

      const snapshot = budget.enableGhost ? this.ghostSnapshot(12) : null;
      if (snapshot) {
        const alpha = (0.22 + core.interferenceLevel * 0.16 + core.evolutionFlash * 0.35 + this.motionChase * 0.5) * (dna.effectVariant === 0 ? 1.35 : 0.75);
        const ghost = snapshot.slice();
        for (let i = 0; i < 64; i++) ghost[i * 20 + 18] = alpha;
        this.mode('additiveRO');
        gl.bindVertexArray(this.ghost.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.ghost.inst);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, ghost);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, this.meshCount, budget.activeModuleCount);
      }
    }

    // D. シナプス線
    this.mode('additiveRO');
    if (this.synapse.count > 0) {
      this.frameUniforms(P.wire, camera);
      gl.bindVertexArray(this.synapse.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.synapse.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.synapseData, 0, this.synapse.count * 5);
      gl.drawArrays(gl.LINES, 0, this.synapse.count);
    }

    // E. パーティクル
    this.frameUniforms(P.particle, camera);
    gl.uniform2f(P.particle.u.uMeta, dna.particleDensity, core.tapShock);
    gl.uniform1f(P.particle.u.uPulse, core.pulseEnvelope + this.soundSync.beatHit * 0.6);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.POINTS, 0, budget.particleCount);

    // F. 波紋
    if (this.ripples.some(r => r.age >= 0 && r.age < 1)) {
      gl.useProgram(P.ripple.p);
      this.ripples.forEach((r, i) => this.rippleData.set([r.origin[0], r.origin[1], r.age, r.intensity], i * 4));
      gl.uniform4fv(P.ripple.u.uRipples, this.rippleData);
      gl.uniform4f(P.ripple.u.uColorAspect, ...this.smoothAccent, aspect);
      gl.bindVertexArray(this.emptyVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // Bloom と合成
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.emptyVAO);
    const pass = (prog, fbo, w, h, setup) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, w, h);
      gl.useProgram(prog.p);
      setup(prog.u);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
    const { bloomA, bloomB } = this;
    pass(P.bloomH, bloomA.fbo, bloomA.w, bloomA.h, u => {
      bind(0, this.scene.tex); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uTexel, 1 / this.scene.w, 0);
    });
    pass(P.bloomV, bloomB.fbo, bloomB.w, bloomB.h, u => {
      bind(0, bloomA.tex); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uTexel, 0, 1 / bloomA.h);
    });
    pass(P.composite, null, this.width, this.height, u => {
      bind(0, this.scene.tex); bind(1, bloomB.tex);
      gl.uniform1i(u.uScene, 0);
      gl.uniform1i(u.uBloom, 1);
      const variantBloom = dna.effectVariant === 1 ? 0.95 : 0.42;
      const variantChroma = dna.effectVariant === 2 ? 0.008 : 0.001;
      const set = (name, v) => { if (u[name]) gl.uniform1f(u[name], v); };
      set('uBloomIntensity', variantBloom + this.soundSync.beatHit * 0.10 + core.resonancePulse * 0.28 + core.tapShock * 0.45 + core.evolutionFlash * 0.65 + dna.bugIntensity * 0.25);
      set('uChroma', variantChroma + core.tapShock * 0.009 + core.criticalTension * 0.008 + core.evolutionFlash * 0.015 + dna.bugIntensity * 0.014 + this.motionChase * 0.012);
      set('uFlashAmount', core.evolutionFlash + core.tapShock * 0.14);
      set('uBug', dna.bugIntensity);
      set('uTime', core.continuousTime);
      set('uPulse', core.pulseEnvelope);
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);
  }
}
