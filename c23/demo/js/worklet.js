// docs の Web 版実装仕様書（iOS 版 v1.0.1 準拠）のコードから生成
const TWO_PI = 2 * Math.PI;
class PolyBLEP {
    phase;
    constructor(phase = 0){
        this.phase = phase;
    }
    advance(f, sr) {
        this.phase += f / sr;
        if (this.phase >= 1) this.phase -= Math.floor(this.phase);
        if (this.phase < 0) this.phase += 1;
    }
    blep(t, dt) {
        if (dt <= 0) return 0;
        if (t < dt) {
            const x = t / dt;
            return x + x - x * x - 1;
        }
        if (t > 1 - dt) {
            const x = (t - 1) / dt;
            return x * x + x + x + 1;
        }
        return 0;
    }
    sine(f, sr) {
        const o = Math.sin(this.phase * TWO_PI);
        this.advance(f, sr);
        return o;
    }
    saw(f, sr) {
        const dt = f / sr;
        const v = 2 * this.phase - 1 - this.blep(this.phase, dt);
        this.advance(f, sr);
        return v;
    }
    pulse(f, pw, sr) {
        const dt = f / sr;
        const w = Math.min(Math.max(pw, 0.08), 0.92);
        let v = (this.phase < w ? 1 : -1) + this.blep(this.phase, dt);
        let sh = this.phase - w;
        if (sh < 0) sh += 1;
        v -= this.blep(sh, dt);
        this.advance(f, sr);
        return v;
    }
    softTriangle(f, sr) {
        const tri = 1 - 4 * Math.abs(this.phase - 0.5), sine = Math.sin(this.phase * TWO_PI);
        this.advance(f, sr);
        return tri * 0.65 + sine * 0.35;
    }
}
class Ladder {
    s1 = 0;
    s2 = 0;
    s3 = 0;
    s4 = 0;
    reset() {
        this.s1 = this.s2 = this.s3 = this.s4 = 0;
    }
    process(input, cutoffHz, resonance, sr) {
        const c = Math.min(Math.max(cutoffHz, 60), sr * 0.42), r = Math.min(Math.max(resonance, 0), 0.78);
        const g = Math.min(0.85, Math.tan(Math.PI * c / (sr * 2))), k = r * 3.2;
        this.step(input, g, k);
        return this.step(input, g, k);
    }
    step(input, g, k) {
        const u = Math.tanh(input - k * this.s4), a = g / (1 + g);
        const v1 = (u - this.s1) * a, y1 = v1 + this.s1;
        this.s1 = y1 + v1;
        const v2 = (y1 - this.s2) * a, y2 = v2 + this.s2;
        this.s2 = y2 + v2;
        const v3 = (y2 - this.s3) * a, y3 = v3 + this.s3;
        this.s3 = y3 + v3;
        const v4 = (y3 - this.s4) * a, y4 = v4 + this.s4;
        this.s4 = y4 + v4;
        return y4;
    }
}
class PingPongEcho {
    bl;
    br;
    w = 0;
    dl = 0;
    dr = 0;
    constructor(max){
        const n = Math.max(64, max);
        this.bl = new Float64Array(n);
        this.br = new Float64Array(n);
    }
    reset() {
        this.bl.fill(0);
        this.br.fill(0);
        this.w = 0;
        this.dl = 0;
        this.dr = 0;
    }
    process(l, r, delay, feedback, mix) {
        const size = this.bl.length, d = Math.min(Math.max(delay, 32), size - 1), ri = (this.w - d + size) % size;
        this.dl += (this.bl[ri] - this.dl) * 0.35;
        this.dr += (this.br[ri] - this.dr) * 0.35;
        const fb = Math.min(Math.max(feedback, 0), 0.72);
        this.bl[this.w] = l + this.dr * fb;
        this.br[this.w] = r + this.dl * fb;
        if (++this.w >= size) this.w = 0;
        const wet = Math.min(Math.max(mix, 0), 0.65);
        return [
            l + this.dl * wet,
            r + this.dr * wet
        ];
    }
}
class SoftLimiter {
    env = 0;
    reset() {
        this.env = 0;
    }
    process(l, r) {
        const peak = Math.max(Math.abs(l), Math.abs(r));
        this.env += (peak - this.env) * (peak > this.env ? 0.15 : 0.0008);
        const gain = this.env > 0.85 ? 0.85 / this.env : 1;
        return [
            Math.fround(Math.tanh(l * gain)),
            Math.fround(Math.tanh(r * gain))
        ];
    }
}
const MODE_SCALES = [
    [
        1.0,
        1.125,
        1.5,
        1.6667,
        2.0,
        2.25
    ],
    [
        1.0,
        1.125,
        1.25,
        1.406,
        1.5,
        1.875,
        2.0
    ],
    [
        1.0,
        1.2,
        1.3333,
        1.5,
        1.8,
        2.0,
        2.4
    ],
    [
        1.0,
        1.5,
        2.0,
        2.25,
        3.0,
        4.0
    ],
    [
        1.0,
        1.0667,
        1.3333,
        1.5,
        1.6,
        2.0
    ]
];
const ANOMALY_RATIOS = [
    1.0,
    1.25,
    1.5,
    2.0,
    2.5,
    3.0,
    4.0
];
const CELL = 0, RING = 1, FIL = 2, SOLID = 3, LIQ = 4;
class AmbientSynthEngine {
    sr;
    subPhase = 0;
    subEnv = 0;
    clickEnv = 0;
    noiseHi = 0xC2301234;
    noiseLo = 0x56789ABC;
    padA = [
        new PolyBLEP(0.0),
        new PolyBLEP(0.33),
        new PolyBLEP(0.67)
    ];
    padB = [
        new PolyBLEP(0.17),
        new PolyBLEP(0.51),
        new PolyBLEP(0.83)
    ];
    chord = [
        1.0,
        1.5,
        2.25
    ];
    padFL = new Ladder();
    padFR = new Ladder();
    liquidLfo = 0;
    solidPluck = 0;
    pingPhase = 0;
    pingPhase2 = 0;
    pingMod = 0;
    pingEnv = 0;
    pingFreq = 440;
    pingPan = 0;
    pingFilter = new Ladder();
    arpPhase = 0;
    arpEnv = 0;
    arpFreq = 330;
    arpPan = 0;
    anSub = 0;
    anTone = 0;
    anToneFreq = 220;
    anToneTarget = 220;
    anToneEnv = 0;
    anClick = 0;
    anPan = 0;
    riserPhase = 0;
    impactPhase = 0;
    impactEnv = 0;
    echo;
    limiter = new SoftLimiter();
    sInter = 0;
    sEnergy = 0;
    sTension = 0;
    sTouchX = 0;
    sTouchY = 0;
    sPulse = 0;
    sChase = 0;
    sChasePan = 0;
    lastBeat = 0;
    lastSub = 0;
    lastRes = 0;
    lastEvo = 0;
    lastLink = 0;
    inited = false;
    constructor(sampleRate){
        this.sr = sampleRate;
        this.echo = new PingPongEcho(Math.floor(sampleRate * 1.4));
    }
    reset() {
        this.subPhase = 0;
        this.subEnv = 0;
        this.clickEnv = 0;
        this.padFL.reset();
        this.padFR.reset();
        this.pingPhase = 0;
        this.pingMod = 0;
        this.pingEnv = 0;
        this.arpPhase = 0;
        this.arpEnv = 0;
        this.anSub = 0;
        this.anTone = 0;
        this.anToneEnv = 0;
        this.anClick = 0;
        this.riserPhase = 0;
        this.impactPhase = 0;
        this.impactEnv = 0;
        this.echo.reset();
        this.limiter.reset();
        this.inited = false;
    }
    noise() {
        let hi = this.noiseHi, lo = this.noiseLo, th, tl;
        th = (hi << 13 | lo >>> 19) >>> 0;
        tl = lo << 13 >>> 0;
        hi = (hi ^ th) >>> 0;
        lo = (lo ^ tl) >>> 0;
        tl = (lo >>> 7 | hi << 25) >>> 0;
        th = hi >>> 7;
        hi = (hi ^ th) >>> 0;
        lo = (lo ^ tl) >>> 0;
        th = (hi << 17 | lo >>> 15) >>> 0;
        tl = lo << 17 >>> 0;
        hi = (hi ^ th) >>> 0;
        lo = (lo ^ tl) >>> 0;
        this.noiseHi = hi;
        this.noiseLo = lo;
        return lo / 2147483647 - 1;
    }
    rootFrequency(dna, dayPhase) {
        const daylight = (0.5 - 0.5 * Math.cos(dayPhase * TWO_PI)) * 1.5;
        return 65.40639 * Math.pow(2, (dna.rootSemitoneOffset + daylight) / 12);
    }
    render(left, right, c) {
        const n = left.length;
        if (n === 0) return;
        if (c.muted) {
            left.fill(0);
            right?.fill(0);
            return;
        }
        const sr = this.sr;
        if (!this.inited) {
            this.lastBeat = c.beatCount;
            this.lastSub = c.subBeatCount;
            this.lastRes = c.resonanceCount;
            this.lastEvo = c.evolutionCount;
            this.lastLink = c.linkNoteCount;
            this.inited = true;
        }
        const dna = c.dna, state = dna.dominantState, anomaly = dna.isAnomaly;
        const scale = MODE_SCALES[Math.abs(dna.scaleMode) % MODE_SCALES.length];
        const baseHz = this.rootFrequency(dna, c.dayPhase);
        if (c.evolutionCount !== this.lastEvo) {
            this.lastEvo = c.evolutionCount;
            this.impactEnv = 1;
            this.subEnv = 1;
            this.anToneEnv = 0;
            this.pingFreq = baseHz * 4 * scale[Math.min(3, scale.length - 1)];
            this.pingPan = 0;
            this.pingEnv = 1;
        }
        if (c.beatCount !== this.lastBeat) {
            this.lastBeat = c.beatCount;
            this.subEnv = 1;
            this.solidPluck = 1;
            this.clickEnv = state === SOLID || anomaly ? 0.50 : 0.22;
        }
        const normY = Math.min(Math.max((c.touchY + 1) * 0.5, 0), 0.999);
        this.anToneTarget = baseHz * 2 * ANOMALY_RATIOS[Math.floor(normY * ANOMALY_RATIOS.length)];
        if (anomaly && c.touchActive) this.anPan = Math.min(Math.max(c.touchX, -0.85), 0.85);
        if (c.subBeatCount !== this.lastSub) {
            this.lastSub = c.subBeatCount;
            const step = (c.subBeatCount + dna.euclideanRotation) % 16;
            const pulses = Math.min(Math.max(dna.euclideanPulses, 2), 13);
            if (anomaly && step * pulses % 16 < pulses) {
                this.anClick = 0.75 + c.interferenceLevel * 0.25;
                this.anPan = Math.sin(c.subBeatCount * 1.7) * 0.82;
            }
        }
        if (c.linkNoteCount !== this.lastLink) {
            this.lastLink = c.linkNoteCount;
            if (!anomaly) {
                const degree = Math.min(Math.max(c.linkNoteDegree, 0), scale.length - 1);
                this.arpFreq = baseHz * (state === RING || state === CELL ? 4 : 3) * scale[degree];
                this.arpPan = Math.min(Math.max(c.linkNotePan, -0.85), 0.85);
                this.arpEnv = 0.46 + c.interferenceLevel * 0.25;
            }
        }
        if (c.resonanceCount !== this.lastRes) {
            this.lastRes = c.resonanceCount;
            if (anomaly) {
                this.anToneEnv = Math.min(1, Math.max(this.anToneEnv, 0.65 + c.resonanceIntensity * 0.35));
                this.anClick = 1;
                this.anPan = Math.min(Math.max(c.touchX, -0.85), 0.85);
            } else {
                this.pingFreq = baseHz * 4 * scale[Math.floor(normY * scale.length)];
                this.pingPan = Math.min(Math.max(c.touchX, -0.85), 0.85);
                this.pingEnv = Math.min(1, Math.max(this.pingEnv, 0.48 + c.resonanceIntensity * 0.52));
                if (state === SOLID) this.solidPluck = 1;
            }
        }
        const chordStep = Math.floor(c.beatCount / 8) % scale.length;
        const target = [
            scale[chordStep % scale.length] * (state === LIQ ? 0.5 : 1),
            scale[(chordStep + 2) % scale.length],
            scale[(chordStep + 4) % scale.length]
        ];
        const delaySamples = Math.trunc(sr / Math.max(c.basePulseHz * dna.tempoMultiplier, 0.5) * dna.echoBeatRatio);
        const smoothCoeff = 1 - Math.exp(-1 / (sr * 0.025));
        const glideSec = state === FIL ? 1.10 : state === LIQ ? 0.75 : state === SOLID ? 0.04 : 0.35;
        const glideCoeff = 1 - Math.exp(-1 / (sr * glideSec));
        const subDecay = Math.exp(-1 / (sr * (state === LIQ ? 0.42 : 0.28)));
        const clickDecay = Math.exp(-1 / (sr * 0.010));
        const pluckDecay = Math.exp(-1 / (sr * 0.14));
        const pingSec = [
            0.34,
            1.15,
            0.78,
            0.13,
            0.58
        ][state];
        const pingDecay = Math.exp(-1 / (sr * pingSec));
        const arpDecay = Math.exp(-1 / (sr * (state === SOLID ? 0.08 : 0.18)));
        const impactDecay = Math.exp(-1 / (sr * 0.65));
        const detune = state === FIL ? 1.0065 : state === RING ? 1.0012 : 1.0030;
        const stateRes = state === LIQ ? 0.36 : state === SOLID ? 0.28 : 0.18;
        const toneDecay = c.touchActive ? Math.exp(-1 / (sr * 0.85)) : Math.exp(-1 / (sr * 0.18));
        const toneGlide = 1 - Math.exp(-1 / (sr * 0.025));
        const padGain = anomaly ? 0.14 : 0.22;
        const echoFbBase = state === RING || state === LIQ ? 0.50 : dna.echoDepth + 0.10;
        const echoMixBase = state === RING ? 0.45 : dna.echoDepth;
        for(let i = 0; i < n; i++){
            this.sInter += (c.interferenceLevel - this.sInter) * smoothCoeff;
            this.sEnergy += (c.accumulatedEnergy - this.sEnergy) * smoothCoeff;
            this.sTension += (c.criticalTension - this.sTension) * smoothCoeff;
            this.sTouchX += (c.touchX - this.sTouchX) * smoothCoeff;
            this.sTouchY += (c.touchY - this.sTouchY) * smoothCoeff;
            this.sPulse += (c.pulseEnvelope - this.sPulse) * smoothCoeff;
            this.sChase += (c.motionChase - this.sChase) * smoothCoeff;
            this.sChasePan += (c.motionChasePan - this.sChasePan) * smoothCoeff;
            const chaseBend = 1 - this.sChase * 0.03;
            for(let v = 0; v < 3; v++)this.chord[v] += (target[v] - this.chord[v]) * glideCoeff;
            const subFreq = (state === LIQ ? 36 : 44) + this.subEnv * 28;
            const subSample = Math.sin(this.subPhase * TWO_PI) * this.subEnv * (anomaly ? 0.30 : 0.36);
            this.subPhase += subFreq / sr;
            if (this.subPhase >= 1) this.subPhase -= 1;
            this.subEnv *= subDecay;
            const clickSample = this.noise() * this.clickEnv * (state === SOLID ? 0.055 : 0.032);
            this.clickEnv *= clickDecay;
            this.solidPluck *= pluckDecay;
            let padL = 0, padR = 0;
            this.liquidLfo += 0.42 / sr;
            if (this.liquidLfo >= 1) this.liquidLfo -= 1;
            const lfo = 0.5 + 0.5 * Math.sin(this.liquidLfo * TWO_PI);
            const pwm = 0.5 + (state === FIL ? 0.28 : 0.16) * Math.sin(c.pulsePhase * TWO_PI);
            for(let v = 0; v < 3; v++){
                const f = baseHz * this.chord[v] * chaseBend, A = this.padA[v], B = this.padB[v];
                let mix;
                switch(state){
                    case CELL:
                        mix = A.sine(f, sr) * 0.65 + B.softTriangle(f * detune, sr) * 0.35;
                        break;
                    case RING:
                        mix = A.sine(f, sr) * 0.55 + B.sine(f * 3 * detune, sr) * 0.28;
                        break;
                    case FIL:
                        mix = A.softTriangle(f, sr) * 0.50 + B.pulse(f * detune, pwm, sr) * 0.45;
                        break;
                    case SOLID:
                        {
                            const saw = A.saw(f, sr) * 0.65 + B.pulse(f * 0.5, 0.35, sr) * 0.30;
                            mix = saw * (0.28 + this.solidPluck * 0.72);
                            break;
                        }
                    default:
                        mix = A.sine(f * 0.5, sr) * 0.55 + B.softTriangle(f * detune, sr) * 0.40;
                        break;
                }
                const pan = (v - 1) * 0.44 + this.sTouchX * 0.25 + this.sChasePan * 0.35;
                padL += mix * Math.sqrt(Math.max(0, 0.5 * (1 - pan)));
                padR += mix * Math.sqrt(Math.max(0, 0.5 * (1 + pan)));
            }
            padL *= padGain;
            padR *= padGain;
            const stateCutoff = state === CELL ? 360 : state === RING ? 520 : state === FIL ? 440 : state === SOLID ? 190 + this.solidPluck * 1450 : 180 + lfo * 420;
            const cutoffBase = anomaly ? 180 : stateCutoff;
            const cutoff = cutoffBase + this.sPulse * (anomaly ? 120 : 280) + this.sInter * (anomaly ? 280 : 950) + this.sTension * 1200 + Math.max(0, this.sTouchY) * (anomaly ? 140 : 380) + this.sChase * 1600;
            const res = stateRes + this.sTension * 0.22 + this.sInter * 0.16;
            padL = this.padFL.process(padL, cutoff, res, sr);
            padR = this.padFR.process(padR, cutoff * 1.03, res, sr);
            let anL = 0, anR = 0;
            if (anomaly) {
                const droneHz = Math.max(40, baseHz * 0.75);
                const drone = Math.sin(this.anSub * TWO_PI) * (0.18 + this.sPulse * 0.08);
                this.anSub += droneHz / sr;
                if (this.anSub >= 1) this.anSub -= 1;
                this.anToneFreq += (this.anToneTarget - this.anToneFreq) * toneGlide;
                const tone = Math.sin(this.anTone * TWO_PI) * this.anToneEnv * 0.22;
                this.anTone += this.anToneFreq / sr;
                if (this.anTone >= 1) this.anTone -= 1;
                this.anToneEnv *= toneDecay;
                const micro = Math.sin(this.anTone * 8 * Math.PI) * this.anClick * 0.14;
                this.anClick *= Math.exp(-1 / (sr * 0.003));
                const pl = Math.sqrt(Math.max(0, 0.5 * (1 - this.anPan))), pr = Math.sqrt(Math.max(0, 0.5 * (1 + this.anPan)));
                anL = drone + (tone + micro) * pl;
                anR = drone + (tone + micro) * pr;
            }
            let arpL = 0, arpR = 0;
            if (this.arpEnv > 0.0005) {
                const s = Math.sin(this.arpPhase * TWO_PI) * this.arpEnv * 0.12;
                this.arpPhase += this.arpFreq / sr;
                if (this.arpPhase >= 1) this.arpPhase -= 1;
                this.arpEnv *= arpDecay;
                arpL = s * Math.sqrt(Math.max(0, 0.5 * (1 - this.arpPan)));
                arpR = s * Math.sqrt(Math.max(0, 0.5 * (1 + this.arpPan)));
            }
            let pL = 0, pR = 0;
            if (this.pingEnv > 0.0005) {
                let sig;
                const e = this.pingEnv;
                switch(state){
                    case CELL:
                        {
                            const f = this.pingFreq * (1 + (1 - e) * 0.06);
                            const mod = Math.sin(this.pingMod * TWO_PI) * 0.35 * e;
                            sig = Math.sin(this.pingPhase * TWO_PI + mod) * e * 0.24;
                            this.pingPhase += f / sr;
                            this.pingMod += f * 2 / sr;
                            break;
                        }
                    case RING:
                        {
                            const mod = Math.sin(this.pingMod * TWO_PI) * (1.35 * e * e);
                            const bell = Math.sin(this.pingPhase * TWO_PI + mod) * 0.75 + Math.sin(this.pingPhase2 * TWO_PI) * 0.25;
                            sig = bell * e * 0.22;
                            this.pingPhase += this.pingFreq / sr;
                            this.pingPhase2 += this.pingFreq * 2.003 / sr;
                            this.pingMod += this.pingFreq * 2.756 / sr;
                            break;
                        }
                    case FIL:
                        {
                            const vib = 1 + Math.sin(this.liquidLfo * 12 * Math.PI) * 0.008;
                            const f = this.pingFreq * 0.5 * vib;
                            const raw = (2 * this.pingPhase - 1 + (2 * this.pingPhase2 - 1)) * 0.5 * e * 0.28;
                            sig = this.pingFilter.process(raw, 380 + e * 1900, 0.22, sr);
                            this.pingPhase += f / sr;
                            this.pingPhase2 += f * 1.007 / sr;
                            break;
                        }
                    case SOLID:
                        {
                            const f = this.pingFreq * 0.5;
                            const click = this.noise() * Math.pow(e, 4) * 0.35;
                            const body = (Math.sin(this.pingPhase * TWO_PI) * 0.65 + (this.pingPhase < 0.3 ? 0.35 : -0.35)) * e;
                            sig = this.pingFilter.process((body + click) * 0.34, 260 + Math.pow(e, 2) * 2800, 0.35, sr);
                            this.pingPhase += f / sr;
                            break;
                        }
                    default:
                        {
                            const drop = this.pingFreq * 0.5 * (0.72 + 0.52 * (1 - e));
                            const raw = (Math.sin(this.pingPhase * TWO_PI) * 0.55 + (1 - 4 * Math.abs(this.pingPhase2 - 0.5)) * 0.45) * e * 0.32;
                            const wah = 220 + Math.sin((1 - e) * Math.PI) * 1800;
                            sig = this.pingFilter.process(raw, wah, 0.56, sr);
                            this.pingPhase += drop / sr;
                            this.pingPhase2 += drop * 1.5 / sr;
                        }
                }
                if (this.pingPhase >= 1) this.pingPhase -= Math.floor(this.pingPhase);
                if (this.pingPhase2 >= 1) this.pingPhase2 -= Math.floor(this.pingPhase2);
                if (this.pingMod >= 1) this.pingMod -= Math.floor(this.pingMod);
                this.pingEnv *= pingDecay;
                pL = sig * Math.sqrt(Math.max(0, 0.5 * (1 - this.pingPan)));
                pR = sig * Math.sqrt(Math.max(0, 0.5 * (1 + this.pingPan)));
            }
            let riser = 0;
            if (this.sTension > 0.02) {
                const rf = baseHz * 2 * Math.pow(2, this.sTension * 2);
                riser = Math.sin(this.riserPhase * TWO_PI) * this.sTension * 0.15;
                this.riserPhase += rf / sr;
                if (this.riserPhase >= 1) this.riserPhase -= 1;
            }
            let impact = 0;
            if (this.impactEnv > 0.001) {
                impact = Math.sin(this.impactPhase * TWO_PI) * this.impactEnv * 0.42;
                this.impactPhase += (36 + this.impactEnv * 95) / sr;
                if (this.impactPhase >= 1) this.impactPhase -= 1;
                this.impactEnv *= impactDecay;
            }
            const echoFb = Math.min(0.70, echoFbBase + this.sEnergy * 0.12 + this.sChase * 0.12);
            const echoMix = Math.min(0.58, echoMixBase + this.sEnergy * 0.10 + this.sChase * 0.18);
            const [wetL, wetR] = this.echo.process(padL + pL + arpL + clickSample + riser + anL * 0.45, padR + pR + arpR + clickSample + riser + anR * 0.45, delaySamples, echoFb, echoMix);
            const [oL, oR] = this.limiter.process(subSample + impact + anL * 0.70 + wetL, subSample + impact + anR * 0.70 + wetR);
            left[i] = oL;
            if (right) right[i] = oR;
        }
    }
}

class C23Processor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.engine = new AmbientSynthEngine(sampleRate);
    this.controls = null;
    this.port.onmessage = e => {
      if (e.data.type === 'controls') this.controls = e.data.controls;
      else if (e.data.type === 'reset') this.engine.reset();
    };
  }
  process(_inputs, outputs) {
    const out = outputs[0];
    if (this.controls) this.engine.render(out[0], out[1] ?? null, this.controls);
    return true;
  }
}
registerProcessor('c23-synth', C23Processor);
