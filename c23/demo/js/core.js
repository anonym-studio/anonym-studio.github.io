// docs の Web 版実装仕様書（iOS 版 v1.0.1 準拠）のコードから生成
const positivePhase = (value, period)=>{
    const mod = value % period;
    return (mod < 0 ? mod + period : mod) / period;
};
export function makeContext(unixTime, env) {
    const tzOffsetSeconds = -new Date(unixTime * 1000).getTimezoneOffset() * 60;
    const local = unixTime + tzOffsetSeconds;
    const day = 86400;
    const dayPhase = positivePhase(local, day);
    const lunarPhase = positivePhase(unixTime - 947182440.0, 29.530588853 * day);
    const daylight = 0.5 - 0.5 * Math.cos(dayPhase * 2 * Math.PI);
    return {
        unixTime,
        dayPhase,
        lunarPhase,
        driftPhaseA: positivePhase(unixTime, 37),
        driftPhaseB: positivePhase(unixTime, 53),
        driftPhaseC: positivePhase(unixTime, 79),
        environment: env,
        basePulseHz: 0.76 + 0.28 * daylight
    };
}
const MASK = (1n << 64n) - 1n;
export function entropyBits(e) {
    const b = BigInt(Math.max(0, Math.min(1000, Math.trunc(e.batteryLevel * 1000))));
    const s = BigInt(Math.max(0, Math.min(1000, Math.trunc(e.screenBrightness * 1000))));
    const h = BigInt.asUintN(64, BigInt(Math.trunc(e.headingRadians * 10000)));
    return b * 0x9E3779B97F4A7C15n & MASK ^ s * 0xBF58476D1CE4E5B9n & MASK ^ h;
}
const GOLDEN = 0x9E3779B97F4A7C15n;
export const F = Math.fround;
export class SplitMix64 {
    state;
    constructor(seed){
        this.state = seed === 0n ? GOLDEN : seed;
    }
    nextU64() {
        this.state = this.state + GOLDEN & MASK;
        let z = this.state;
        z = (z ^ z >> 30n) * 0xBF58476D1CE4E5B9n & MASK;
        z = (z ^ z >> 27n) * 0x94D049BB133111EBn & MASK;
        return z ^ z >> 31n;
    }
    nextFloat(lo, hi) {
        const unit = Number(this.nextU64() >> 40n) / 16777216;
        const l = F(lo), h = F(hi);
        return F(l + F(unit * F(h - l)));
    }
    nextInt(n) {
        return Number(this.nextU64() % BigInt(n));
    }
}
export var MatterState = /*#__PURE__*/ function(MatterState) {
    MatterState[MatterState["Cellular"] = 0] = "Cellular";
    MatterState[MatterState["Ring"] = 1] = "Ring";
    MatterState[MatterState["Filament"] = 2] = "Filament";
    MatterState[MatterState["Solid"] = 3] = "Solid";
    MatterState[MatterState["Liquid"] = 4] = "Liquid";
    return MatterState;
}({});
export function generateDNA(seed, previousDominant = null, forceAnomaly = null) {
    const rng = new SplitMix64(seed);
    const all = [
        0,
        1,
        2,
        3,
        4
    ];
    const candidates = all.filter((s)=>s !== previousDominant);
    const dominant = candidates[rng.nextInt(candidates.length)];
    const secCandidates = all.filter((s)=>s !== dominant);
    const secondary = secCandidates[rng.nextInt(secCandidates.length)];
    const isAnomaly = forceAnomaly ?? (previousDominant !== null && rng.nextFloat(0, 1) < F(0.10));
    const isAlbino = !isAnomaly && rng.nextFloat(0, 1) < F(0.12);
    const secondaryBlend = isAnomaly ? rng.nextFloat(0.42, 0.58) : rng.nextFloat(0.04, 0.24);
    const bugIntensity = isAnomaly ? rng.nextFloat(0.65, 1.0) : 0.0;
    const symChoices = [
        2,
        3,
        4,
        5,
        6,
        8
    ];
    const symmetry = symChoices[rng.nextInt(symChoices.length)];
    const scaleFactor = rng.nextFloat(0.85, 1.28);
    const waveFreq = rng.nextFloat(1.4, 4.8);
    const effectVariant = rng.nextInt(3);
    const particleDensity = rng.nextFloat(0.20, 1.0);
    const ringCount = [
        2,
        3,
        4,
        5,
        6,
        8
    ][rng.nextInt(6)];
    const ringEccentricity = rng.nextFloat(1.0, 2.05);
    const ringSpiralZ = rng.nextFloat(0, 1) > F(0.55) ? rng.nextFloat(1.1, 2.5) : 0.0;
    const ringThickness = rng.nextFloat(0.05, 0.24);
    const filamentCount = [
        1,
        2,
        3,
        4,
        6
    ][rng.nextInt(5)];
    const lissajousFreq = [
        rng.nextInt(4) + 1,
        rng.nextInt(4) + 1,
        rng.nextInt(5) + 1
    ];
    const solidArchType = rng.nextInt(4);
    const solidVoidMask = rng.nextU64();
    const cellularNuclei = rng.nextInt(3) + 1;
    const liquidViscosity = rng.nextFloat(0.35, 0.95);
    const liquidGravityBias = rng.nextFloat(-0.45, 0.45);
    const strongMutation = rng.nextFloat(0, 1) < F(0.28);
    const mutationStretch = strongMutation ? [
        rng.nextFloat(0.65, 1.45),
        rng.nextFloat(0.65, 1.55),
        rng.nextFloat(0.65, 1.45)
    ] : [
        rng.nextFloat(0.90, 1.12),
        rng.nextFloat(0.90, 1.12),
        rng.nextFloat(0.90, 1.12)
    ];
    const mutationTwist = strongMutation ? rng.nextFloat(-0.85, 0.85) : rng.nextFloat(-0.18, 0.18);
    let synapseThreshold;
    switch(dominant){
        case 0:
            synapseThreshold = rng.nextFloat(0.80, 1.25);
            break;
        case 1:
            synapseThreshold = rng.nextFloat(0.65, 1.05);
            break;
        case 2:
            synapseThreshold = rng.nextFloat(1.10, 1.65);
            break;
        case 3:
            synapseThreshold = rng.nextFloat(0.85, 1.35);
            break;
        default:
            synapseThreshold = rng.nextFloat(0.75, 1.20);
            break;
    }
    let primaryColor, accentColor;
    if (isAnomaly) {
        primaryColor = [
            0.95,
            0.97,
            1.00
        ];
        accentColor = [
            1.00,
            0.14,
            0.22
        ];
    } else if (isAlbino) {
        primaryColor = [
            0.92,
            0.95,
            1.00
        ];
        accentColor = [
            1.00,
            1.00,
            1.00
        ];
    } else {
        const baseHue = rng.nextFloat(0, 1);
        const offsets = [
            0.07,
            0.15,
            0.33,
            0.48,
            0.62
        ];
        const accentHue = F((baseHue + F(offsets[rng.nextInt(offsets.length)])) % 1.0);
        primaryColor = hsvToRGB(baseHue, rng.nextFloat(0.58, 0.92), 1.0);
        accentColor = hsvToRGB(accentHue, rng.nextFloat(0.35, 0.85), 1.0);
    }
    const cameraDistance = rng.nextFloat(2.85, 4.55);
    const cameraElevationAmp = rng.nextFloat(0.35, 0.95);
    const PI = F(Math.PI);
    const cameraFov = isAnomaly ? F(PI / 2.25) : rng.nextFloat(F(PI / F(3.1)), F(PI / F(2.45)));
    const tempoMultiplier = isAnomaly ? rng.nextFloat(1.18, 1.42) : rng.nextFloat(0.80, 1.26);
    const rootSemitoneOffset = rng.nextInt(12) - 4;
    const scaleMode = rng.nextInt(5);
    const euclideanPulses = rng.nextInt(7) + 4;
    const euclideanRotation = rng.nextInt(16);
    const echoBeatRatio = [
        0.25,
        0.375,
        0.5,
        0.625
    ][rng.nextInt(4)];
    const echoDepth = rng.nextFloat(0.24, 0.50);
    const acidSquare = rng.nextInt(2) === 0;
    const acidResonance = rng.nextFloat(0.58, 0.74);
    return {
        seed,
        dominantState: dominant,
        secondaryState: secondary,
        secondaryBlend,
        isAnomaly,
        bugIntensity,
        isAlbinoMutation: isAlbino,
        symmetry,
        scaleFactor,
        waveFreq,
        synapseThreshold,
        effectVariant,
        particleDensity,
        ringCount,
        ringEccentricity,
        ringSpiralZ,
        ringThickness,
        filamentCount,
        lissajousFreq,
        solidArchType,
        solidVoidMask,
        solidVoidMaskLo: Number(solidVoidMask & 0xFFFFFFFFn),
        cellularNuclei,
        liquidViscosity,
        liquidGravityBias,
        mutationStretch,
        mutationTwist,
        primaryColor,
        accentColor,
        cameraDistance,
        cameraElevationAmp,
        cameraFov,
        tempoMultiplier,
        rootSemitoneOffset,
        scaleMode,
        euclideanPulses,
        euclideanRotation,
        echoBeatRatio,
        echoDepth,
        acidSquare,
        acidResonance
    };
}
function hsvToRGB(h, s, v) {
    const c = F(v * s);
    const x = F(c * F(1 - Math.abs(F(h * 6 % 2) - 1)));
    const m = F(v - c);
    let r, g, b;
    switch(Math.trunc(h * 6) % 6){
        case 0:
            [r, g, b] = [
                c,
                x,
                0
            ];
            break;
        case 1:
            [r, g, b] = [
                x,
                c,
                0
            ];
            break;
        case 2:
            [r, g, b] = [
                0,
                c,
                x
            ];
            break;
        case 3:
            [r, g, b] = [
                0,
                x,
                c
            ];
            break;
        case 4:
            [r, g, b] = [
                x,
                0,
                c
            ];
            break;
        default:
            [r, g, b] = [
                c,
                0,
                x
            ];
            break;
    }
    return [
        F(r + m),
        F(g + m),
        F(b + m)
    ];
}
export const MODULE_COUNT = 64;
export const zeroTouch = {
    active: false,
    position: [
        0,
        0
    ],
    energy: 0,
    touchCount: 0,
    impulseSequence: 0
};
const mix3 = (a, b, t)=>[
        a[0] * (1 - t) + b[0] * t,
        a[1] * (1 - t) + b[1] * t,
        a[2] * (1 - t) + b[2] * t
    ];
export class AutonomousCore {
    pulsePhase = 0;
    continuousTime = 0;
    beatCount = 0;
    subBeatCount = 0;
    resonanceCount = 0;
    lastResonanceIntensity = 0;
    resonancePulse = 0;
    tapShock = 0;
    shockOrigin = [
        0,
        0
    ];
    dna;
    evolutionCount = 0;
    evolutionMeter = 0;
    evolutionFlash = 0;
    interferenceLevel = 0;
    accumulatedEnergy = 0;
    smoothedTouch = [
        0,
        0
    ];
    smoothedTilt = [
        0,
        0
    ];
    smoothedHeading = 0;
    modules;
    interferenceVelocity = 0;
    pendingResonance = 0;
    lastSubBeatIndex = 0;
    lastResonanceGridIndex = 0;
    lastHandledImpulse = 0;
    lastHandledMotionImpulse = 0;
    evolutionCooldown = 0;
    generationsPassedWhileAway = 0;
    dnaPreviousDominant = null;
    dnaForcedAnomaly = null;
    get criticalTension() {
        return Math.max(0, Math.min(1, (this.evolutionMeter - 0.78) / 0.22));
    }
    get pulseEnvelope() {
        const x = this.pulsePhase;
        return Math.pow(Math.sin(x * Math.PI), 3) * Math.exp(-x * 1.4) * 2.2;
    }
    constructor(context, save = null){
        const resume = save && save.version === WORLD_SAVE_VERSION ? save : null;
        if (!resume) {
            const millis = BigInt.asUintN(64, BigInt(Math.trunc(context.unixTime * 1000)));
            const initialSeed = millis ^ entropyBits(context.environment) ^ 0xC2305A5A12345678n;
            this.setup(context, generateDNA(initialSeed, null));
            return;
        }
        const saved = generateDNA(resume.seed, resume.previousDominant, resume.forcedAnomaly);
        const progress = worldProgress(resume, context.unixTime);
        if (progress.passed === 0n) {
            this.setup(context, saved);
            this.dnaPreviousDominant = resume.previousDominant;
            this.dnaForcedAnomaly = resume.forcedAnomaly;
        } else {
            const seed = mixWorldSeed(resume.seed, resume.generation, progress.passed);
            this.setup(context, generateDNA(seed, saved.dominantState, null));
            this.dnaPreviousDominant = saved.dominantState;
        }
        this.evolutionCount = Number(resume.generation + progress.passed);
        this.generationsPassedWhileAway = Number(progress.passed);
        this.evolutionMeter = progress.meter;
    }
    setup(context, dna) {
        this.dna = dna;
        const effectiveHz = context.basePulseHz * this.dna.tempoMultiplier;
        const cycles = context.unixTime * effectiveHz;
        this.pulsePhase = cycles - Math.floor(cycles);
        this.lastSubBeatIndex = Math.floor(this.pulsePhase * 4) % 4;
        const grid = resonanceGrid(this.dna.dominantState);
        this.lastResonanceGridIndex = Math.floor(this.pulsePhase * grid) % grid;
        this.continuousTime = context.unixTime % 86400;
        this.modules = computeTargetModules(this.dna, this.continuousTime, 0, 0, 0, 0, 0, [
            0,
            0
        ], [
            0,
            0
        ], [
            0,
            0
        ], context);
    }
    step(dt, context, touch, motion) {
        const cdt = Math.min(Math.max(dt, 0), 0.1);
        const ev = {
            didBeat: false,
            didSubBeat: false,
            didResonate: false,
            resonanceIntensity: 0,
            didEvolveWorld: false
        };
        if (this.evolutionCooldown > 0) this.evolutionCooldown = Math.max(0, this.evolutionCooldown - cdt);
        const canGrow = ()=>this.evolutionCooldown <= 0;
        const addMeter = (v)=>{
            this.evolutionMeter = Math.min(1, this.evolutionMeter + v);
        };
        if (canGrow()) addMeter(cdt / IDLE_SECONDS_PER_GENERATION);
        if (touch.impulseSequence !== this.lastHandledImpulse) {
            this.lastHandledImpulse = touch.impulseSequence;
            const intensity = Math.min(1, Math.max(0.38, 0.45 + touch.energy * 0.55));
            this.pendingResonance = Math.max(this.pendingResonance, intensity);
            this.tapShock = Math.max(this.tapShock, 0.85 + touch.energy * 0.15);
            this.shockOrigin = [
                ...touch.position
            ];
            if (canGrow()) addMeter(0.005 + touch.energy * 0.004);
        }
        if (motion.impulseSequence !== this.lastHandledMotionImpulse) {
            this.lastHandledMotionImpulse = motion.impulseSequence;
            const intensity = Math.min(1, Math.max(0.45, 0.50 + motion.shakeEnergy * 0.50));
            this.pendingResonance = Math.max(this.pendingResonance, intensity);
            this.tapShock = Math.max(this.tapShock, 0.75 + motion.shakeEnergy * 0.25);
            this.shockOrigin = [
                0,
                0
            ];
            if (canGrow()) addMeter(0.008 + motion.shakeEnergy * 0.008);
        }
        if (touch.active && canGrow()) {
            const multi = touch.touchCount >= 2 ? 1.35 : 1.0;
            addMeter(cdt * (0.0095 + touch.energy * 0.0055) * multi);
            if (touch.energy > 0.35) this.pendingResonance = Math.max(this.pendingResonance, Math.min(0.95, 0.35 + touch.energy * 0.5));
        }
        if (motion.shakeEnergy > 0.15 && canGrow()) addMeter(cdt * motion.shakeEnergy * 0.010);
        if (this.evolutionMeter >= 1.0) {
            this.triggerIrreversibleEvolution(context, touch, null);
            ev.didEvolveWorld = true;
        }
        this.evolutionFlash *= Math.exp(-cdt * 2.1);
        if (this.evolutionFlash < 0.001) this.evolutionFlash = 0;
        const effectiveHz = context.basePulseHz * this.dna.tempoMultiplier;
        const next = this.pulsePhase + cdt * effectiveHz;
        if (next >= 1.0) {
            this.pulsePhase = next - Math.floor(next);
            this.beatCount++;
            ev.didBeat = true;
        } else this.pulsePhase = next;
        const subIdx = Math.floor(this.pulsePhase * 4) % 4;
        const crossed = subIdx !== this.lastSubBeatIndex || ev.didBeat;
        this.lastSubBeatIndex = subIdx;
        if (crossed) {
            this.subBeatCount++;
            ev.didSubBeat = true;
        }
        const grid = resonanceGrid(this.dna.dominantState);
        const gridIdx = Math.floor(this.pulsePhase * grid) % grid;
        const crossedGrid = gridIdx !== this.lastResonanceGridIndex || ev.didBeat;
        this.lastResonanceGridIndex = gridIdx;
        if (crossedGrid && this.pendingResonance > 0.01) {
            const intensity = this.pendingResonance;
            this.pendingResonance = 0;
            this.resonanceCount++;
            this.lastResonanceIntensity = intensity;
            this.resonancePulse = Math.min(1, Math.max(this.resonancePulse, intensity));
            this.tapShock = Math.max(this.tapShock, intensity);
            ev.didResonate = true;
            ev.resonanceIntensity = intensity;
            if (canGrow()) addMeter(0.003 * intensity);
        }
        this.resonancePulse *= Math.exp(-cdt * 4.0);
        if (this.resonancePulse < 0.0005) this.resonancePulse = 0;
        this.tapShock *= Math.exp(-cdt * 4.8);
        if (this.tapShock < 0.0005) this.tapShock = 0;
        this.continuousTime += cdt;
        const touchDrive = touch.active ? Math.min(1, 0.45 + touch.energy * 0.55) : 0;
        const motionDrive = Math.min(1, motion.shakeEnergy * 0.95);
        const target = Math.max(touchDrive, motionDrive);
        const excited = touch.active || motion.shakeEnergy > 0.12;
        const stiffness = excited ? 90 : 18, damping = excited ? 14 : 6;
        const force = (target - this.interferenceLevel) * stiffness - this.interferenceVelocity * damping;
        this.interferenceVelocity += force * cdt;
        this.interferenceLevel = Math.max(0, Math.min(1.5, this.interferenceLevel + this.interferenceVelocity * cdt));
        const energyTarget = Math.min(1, this.interferenceLevel * 0.80 + this.resonancePulse * 0.35 + this.criticalTension * 0.65);
        const energyRate = energyTarget > this.accumulatedEnergy ? 0.65 : 0.14;
        this.accumulatedEnergy += (energyTarget - this.accumulatedEnergy) * Math.min(1, cdt * energyRate);
        this.accumulatedEnergy = Math.max(0, Math.min(1, this.accumulatedEnergy));
        const tt = touch.active ? touch.position : [
            0,
            0
        ];
        const follow = Math.min(1, cdt * (touch.active ? 10 : 2.5));
        this.smoothedTouch = [
            this.smoothedTouch[0] + (tt[0] - this.smoothedTouch[0]) * follow,
            this.smoothedTouch[1] + (tt[1] - this.smoothedTouch[1]) * follow
        ];
        const tf = Math.min(1, cdt * 6);
        this.smoothedTilt = [
            this.smoothedTilt[0] + (motion.tilt[0] - this.smoothedTilt[0]) * tf,
            this.smoothedTilt[1] + (motion.tilt[1] - this.smoothedTilt[1]) * tf
        ];
        this.smoothedHeading += (motion.headingRadians - this.smoothedHeading) * Math.min(1, cdt * 2);
        const targets = computeTargetModules(this.dna, this.continuousTime, this.pulseEnvelope, this.interferenceLevel, this.criticalTension, this.evolutionMeter, this.tapShock, this.shockOrigin, this.smoothedTouch, this.smoothedTilt, context);
        const lerpRate = Math.min(1, cdt * (3.4 + this.evolutionFlash * 6.0 + this.tapShock * 14.0));
        for(let i = 0; i < MODULE_COUNT; i++){
            const m = this.modules[i], t = targets[i];
            for(let k = 0; k < 3; k++){
                m.position[k] += (t.position[k] - m.position[k]) * lerpRate;
                m.scale[k] += (t.scale[k] - m.scale[k]) * lerpRate;
                m.euler[k] += (t.euler[k] - m.euler[k]) * lerpRate;
            }
            m.energy += (t.energy - m.energy) * Math.min(1, cdt * 6);
            m.subdivision += (t.subdivision - m.subdivision) * Math.min(1, cdt * 4);
        }
        return ev;
    }
    triggerIrreversibleEvolution(context, touch = zeroTouch, forceAnomaly = null) {
        this.evolutionCount++;
        const timeBits = BigInt.asUintN(64, BigInt(Math.trunc(context.unixTime * 1000)));
        const tx = BigInt.asUintN(64, BigInt(Math.trunc(F(F(touch.position[0] + 2) * 10000))));
        const ty = BigInt.asUintN(64, BigInt(Math.trunc(F(F(touch.position[1] + 2) * 10000))));
        const touchBits = tx ^ ty << 21n & MASK;
        const nextSeed = this.dna.seed ^ timeBits ^ entropyBits(context.environment) ^ BigInt(this.evolutionCount) * 0x9E3779B97F4A7C15n & MASK ^ touchBits;
        this.dnaPreviousDominant = this.dna.dominantState;
        this.dnaForcedAnomaly = forceAnomaly;
        this.dna = generateDNA(nextSeed, this.dna.dominantState, forceAnomaly);
        this.evolutionMeter = 0;
        this.evolutionFlash = 1.0;
        this.evolutionCooldown = 1.6;
        this.resonancePulse = 1.0;
    }
    makeSave(unixTime) {
        return {
            version: WORLD_SAVE_VERSION,
            seed: this.dna.seed,
            previousDominant: this.dnaPreviousDominant,
            forcedAnomaly: this.dnaForcedAnomaly,
            generation: BigInt(this.evolutionCount),
            meter: this.evolutionMeter,
            savedAt: unixTime
        };
    }
    advance(seconds, context) {
        if (seconds <= 0) return false;
        const total = this.evolutionMeter + seconds / IDLE_SECONDS_PER_GENERATION;
        const whole = Math.floor(total);
        const passed = Math.min(whole, Number(MAX_GENERATIONS_PER_RESUME));
        this.evolutionMeter = Math.fround(total - whole);
        if (passed <= 0) return false;
        this.evolutionCount += passed - 1;
        const meter = this.evolutionMeter;
        this.triggerIrreversibleEvolution(context, zeroTouch, null);
        this.evolutionMeter = meter;
        return true;
    }
}
export const resonanceGrid = (state)=>state === 3 ? 8 : 4;
function computeTargetModules(dna, time, pulse, interference, tension, evolutionMeter, tapShock, shockOrigin, touch, tilt, context) {
    const driftB = context.driftPhaseB * 2 * Math.PI;
    const driftC = context.driftPhaseC * 2 * Math.PI;
    const compression = 1 - tension * 0.48;
    const autoGrowth = 0.5 - 0.5 * Math.cos(driftC);
    const activeFraction = dna.dominantState === 0 ? Math.min(1, 0.36 + autoGrowth * 0.36 + evolutionMeter * 0.38 + interference * 0.18) : 1.0;
    const stateSubdivBase = [
        0.45,
        0.20,
        0.15,
        0.05,
        0.60
    ][dna.dominantState];
    const out = [];
    for(let i = 0; i < MODULE_COUNT; i++){
        const u = i / (MODULE_COUNT - 1);
        const primary = sampleMatterPose(dna.dominantState, i, dna, time, pulse, interference, tapShock, touch);
        const secondary = sampleMatterPose(dna.secondaryState, i, dna, time, pulse, interference, tapShock, touch);
        const blend = dna.isAnomaly ? i % 2 === 0 ? dna.secondaryBlend * 0.35 : 1 - dna.secondaryBlend * 0.35 : dna.secondaryBlend;
        let pos = mix3(primary.pos, secondary.pos, blend).map((v)=>v * compression * dna.scaleFactor);
        let scale = mix3(primary.scale, secondary.scale, blend);
        let rot = mix3(primary.rot, secondary.rot, blend);
        pos = [
            pos[0] * dna.mutationStretch[0],
            pos[1] * dna.mutationStretch[1],
            pos[2] * dna.mutationStretch[2]
        ];
        if (Math.abs(dna.mutationTwist) > 0.01) {
            const a = pos[1] * dna.mutationTwist, ct = Math.cos(a), st = Math.sin(a);
            pos = [
                ct * pos[0] + st * pos[2],
                pos[1],
                -st * pos[0] + ct * pos[2]
            ];
        }
        if (tapShock > 0.01) {
            const len = Math.hypot(pos[0], pos[1], pos[2]);
            const radial = len > 0.001 ? [
                pos[0] / len,
                pos[1] / len,
                pos[2] / len
            ] : [
                0,
                1,
                0
            ];
            const waveBias = 0.55 + 0.45 * Math.sin(i * 0.6 + time * 12.0);
            const k = tapShock * 0.68 * waveBias;
            pos = [
                pos[0] + radial[0] * k,
                pos[1] + radial[1] * k,
                pos[2] + radial[2] * k
            ];
            pos[0] += shockOrigin[0] * tapShock * 0.35;
            pos[1] += shockOrigin[1] * tapShock * 0.35;
            const sgn = i % 2 === 0 ? 1 : -1;
            rot = [
                rot[0] + tapShock * 1.15 * sgn,
                rot[1] + tapShock * 0.85 * sgn,
                rot[2] - tapShock * 1.05 * sgn
            ];
            scale = scale.map((v)=>v * (1 + tapShock * 0.32));
        }
        if (dna.isAnomaly) {
            const glitchStep = Math.floor(time * 8 + i * 0.37);
            const spike = Math.sin(glitchStep * 43.17) > 0.86 ? dna.bugIntensity : 0;
            pos[0] += spike * Math.sin(i * 9.1) * 0.75;
            pos[1] += spike * Math.cos(i * 7.3) * 0.45;
            rot[2] += spike * 1.57;
        }
        if (tension > 0.05) {
            const j = tension * 0.08;
            pos[0] += Math.sin(time * 36 + i * 2.9) * j;
            pos[1] += Math.cos(time * 39 + i * 2.3) * j;
            pos[2] += Math.sin(time * 33 + i * 1.7) * j;
        }
        const pull = interference * 0.32;
        pos[0] += touch[0] * pull * (0.4 + 0.6 * Math.sin(i)) + tilt[0] * 0.28 * u;
        pos[1] += touch[1] * pull * (0.4 + 0.6 * Math.cos(i)) + tilt[1] * 0.24 * u;
        const birth = Math.max(0, Math.min(1, (activeFraction - u * 0.82) / 0.18));
        scale = scale.map((v)=>v * birth);
        const energy = Math.min(1.5, primary.energy + pulse * 0.25 + tapShock * 0.95 + tension * 0.85 + (dna.isAnomaly ? 0.35 : 0));
        const nx = pos[0] + 0.0001, ny = pos[1];
        const nl = Math.hypot(nx, ny);
        const touchAlign = Math.max(0, nx / nl * touch[0] + ny / nl * touch[1]) * interference;
        const waveSubdiv = (0.5 + 0.5 * Math.sin(u * 6 + driftB)) * (stateSubdivBase + evolutionMeter * 0.45);
        const subdivision = Math.min(1, Math.max(0, waveSubdiv + touchAlign * 0.95 + tapShock * 0.90 + tension * 0.4));
        out.push({
            position: pos,
            scale,
            euler: rot,
            energy,
            subdivision
        });
    }
    return out;
}
function sampleMatterPose(state, i, dna, time, pulse, interference, tapShock, touch) {
    const fi = i;
    switch(state){
        case 0:
            {
                const y = 1 - 2 * (fi + 0.5) / 64;
                const r = Math.sqrt(Math.max(0, 1 - y * y));
                const theta = fi * 2.3999632 + time * 0.25;
                let pos;
                if (dna.cellularNuclei === 2) {
                    const side = i % 2 === 0 ? 1 : -1;
                    const oa = time * 0.45;
                    const c = [
                        Math.cos(oa) * 1.15 * side,
                        Math.sin(oa * 1.3) * 0.4 * side,
                        Math.sin(oa) * 1.15 * side
                    ];
                    const lr = 0.65 + Math.sin(fi + time * 1.6) * 0.18 + pulse * 0.14;
                    pos = [
                        c[0] + Math.cos(theta) * r * lr,
                        c[1] + y * lr,
                        c[2] + Math.sin(theta) * r * lr
                    ];
                } else if (dna.cellularNuclei === 3) {
                    const u = fi / 63;
                    const a = u * 4.5 * Math.PI + time * 0.55;
                    pos = [
                        Math.sin(a) * (0.85 + pulse * 0.2),
                        (u - 0.5) * 3.8,
                        Math.cos(a) * 0.85
                    ];
                } else {
                    const radius = 1.15 + Math.sin(fi * 0.65 + time * 1.4) * 0.28 + pulse * 0.22;
                    pos = [
                        Math.cos(theta) * r * radius,
                        y * radius,
                        Math.sin(theta) * r * radius
                    ];
                }
                const sc = 0.22 + 0.10 * Math.sin(fi + time * 1.8) + pulse * 0.06;
                return {
                    pos,
                    scale: [
                        sc,
                        sc * 1.15,
                        sc
                    ],
                    rot: [
                        theta * 0.5,
                        -theta,
                        y * 1.4
                    ],
                    energy: 0.4 + 0.3 * Math.sin(fi + time)
                };
            }
        case 1:
            {
                const count = Math.max(2, dna.ringCount);
                const perRing = Math.max(4, Math.floor(64 / count));
                const ringIdx = Math.min(count - 1, Math.floor(i / perRing));
                const segIdx = i % perRing;
                const angle = segIdx / perRing * 2 * Math.PI + time * (ringIdx % 2 === 0 ? 0.55 : -0.45);
                const baseR = 0.75 + ringIdx * (1.8 / count) + pulse * 0.16 + tapShock * 0.25;
                let p = [
                    Math.cos(angle) * baseR * dna.ringEccentricity,
                    (ringIdx / Math.max(1, count - 1) - 0.5) * dna.ringSpiralZ,
                    Math.sin(angle) * baseR
                ];
                const tiltX = ringIdx * (2.2 / count) + time * 0.20;
                const tiltZ = ringIdx * (1.6 / count) - time * 0.15;
                p = rotateX(rotateZ(p, tiltZ), tiltX);
                const arcLen = 2 * Math.PI * baseR * dna.ringEccentricity / perRing * 0.95;
                return {
                    pos: p,
                    scale: [
                        arcLen,
                        dna.ringThickness * 0.55,
                        dna.ringThickness + pulse * 0.05
                    ],
                    rot: [
                        tiltX,
                        -angle + Math.PI * 0.5,
                        tiltZ
                    ],
                    energy: 0.48 + 0.25 * ringIdx / count
                };
            }
        case 2:
            {
                const strands = Math.max(1, dna.filamentCount);
                const strand = i % strands;
                const perStrand = Math.max(2, Math.floor(64 / strands));
                const sIdx = Math.floor(i / strands) / (perStrand - 1);
                const phaseOff = strand / strands * 2 * Math.PI;
                const tWave = sIdx * 2.8 * Math.PI + time * 0.80 + phaseOff;
                const f = dna.lissajousFreq;
                const x = Math.sin(tWave * f[0]) * 1.65;
                const y = (sIdx - 0.5) * 3.6 + Math.sin(tWave * f[1]) * 0.55;
                const z = Math.cos(tWave * f[2]) * 1.55;
                return {
                    pos: [
                        x,
                        y,
                        z
                    ],
                    scale: [
                        0.055,
                        1.30 + pulse * 0.25,
                        0.055
                    ],
                    rot: [
                        Math.cos(tWave * f[0]) * 0.8,
                        -tWave * 0.5,
                        Math.sin(tWave * f[2]) * 0.8
                    ],
                    energy: 0.55 + 0.35 * Math.sin(sIdx * Math.PI)
                };
            }
        case 3:
            {
                const isVoid = (dna.solidVoidMaskLo >>> i % 32 & 1) === 1 && i % 5 === 0;
                const gx = i % 4 - 1.5, gy = Math.floor(i / 4) % 4 - 1.5, gz = Math.floor(i / 16) - 1.5;
                const spacing = 0.52 + tapShock * 0.26;
                let pos, bs = [
                    0.60,
                    0.60,
                    0.60
                ];
                switch(dna.solidArchType){
                    case 0:
                        pos = [
                            gx * 0.42,
                            (fi / 63 - 0.5) * 4.4,
                            gz * 0.42
                        ];
                        bs = [
                            0.50,
                            0.72,
                            0.50
                        ];
                        break;
                    case 1:
                        pos = [
                            (fi / 63 - 0.5) * 4.6,
                            gy * 0.65,
                            gz * 0.22
                        ];
                        bs = [
                            0.75,
                            0.45,
                            0.28
                        ];
                        break;
                    case 2:
                        {
                            const inner = Math.abs(gx) < 1 && Math.abs(gy) < 1 && Math.abs(gz) < 1;
                            pos = [
                                gx * spacing * 1.25,
                                gy * spacing * 1.25,
                                gz * spacing * 1.25
                            ];
                            bs = inner ? [
                                0,
                                0,
                                0
                            ] : [
                                0.62,
                                0.62,
                                0.62
                            ];
                            break;
                        }
                    default:
                        {
                            const a = fi / 63 * 3 * Math.PI + time * 0.25;
                            pos = [
                                Math.cos(a) * 1.25,
                                (fi / 63 - 0.5) * 3.8,
                                Math.sin(a) * 1.25
                            ];
                            bs = [
                                0.85,
                                0.26,
                                0.42
                            ];
                        }
                }
                if (isVoid) bs = [
                    0,
                    0,
                    0
                ];
                return {
                    pos,
                    scale: bs,
                    rot: [
                        0,
                        0,
                        0
                    ],
                    energy: 0.34 + (Math.abs(gx) + Math.abs(gy)) * 0.12
                };
            }
        default:
            {
                const group = i % 16;
                const phase = group * 1.17 + time * (0.65 + 0.14 * Math.sin(group));
                const orbit = group === 0 ? 0.15 + tapShock * 0.35 : 0.75 + 0.62 * Math.sin(time * 0.52 + group * 1.7) + tapShock * 0.95;
                const x = Math.cos(phase) * orbit + touch[0] * (0.55 * interference);
                const y = Math.sin(phase * 1.21 + group) * orbit * 0.80 + dna.liquidGravityBias + touch[1] * (0.55 * interference);
                const z = Math.sin(phase * 0.83 - group) * orbit;
                const r = (group === 0 ? 0.68 : 0.36 + 0.16 * Math.sin(time * 1.3 + group)) * (1 + pulse * 0.16);
                return {
                    pos: [
                        x,
                        y,
                        z
                    ],
                    scale: [
                        r,
                        r,
                        r
                    ],
                    rot: [
                        time * 0.3,
                        phase,
                        0
                    ],
                    energy: 0.45
                };
            }
    }
}
const rotateX = (p, a)=>{
    const c = Math.cos(a), s = Math.sin(a);
    return [
        p[0],
        c * p[1] - s * p[2],
        s * p[1] + c * p[2]
    ];
};
const rotateZ = (p, a)=>{
    const c = Math.cos(a), s = Math.sin(a);
    return [
        c * p[0] - s * p[1],
        s * p[0] + c * p[1],
        p[2]
    ];
};
export const WORLD_SAVE_VERSION = 1;
export const IDLE_SECONDS_PER_GENERATION = 180;
export const MAX_GENERATIONS_PER_RESUME = 1_000_000n;
export function worldProgress(save, unixTime) {
    const elapsed = Math.max(0, unixTime - save.savedAt);
    const total = Math.min(Math.max(save.meter, 0), 1) + elapsed / IDLE_SECONDS_PER_GENERATION;
    const whole = Math.floor(total);
    const passed = BigInt(Math.min(whole, Number(MAX_GENERATIONS_PER_RESUME)));
    return {
        passed,
        meter: Math.fround(total - whole)
    };
}
export function mixWorldSeed(seed, generation, passed) {
    const M = (1n << 64n) - 1n;
    let z = (seed ^ generation * 0x9E3779B97F4A7C15n & M ^ passed * 0xBF58476D1CE4E5B9n & M) & M;
    z = (z ^ z >> 30n) * 0xBF58476D1CE4E5B9n & M;
    z = (z ^ z >> 27n) * 0x94D049BB133111EBn & M;
    return z ^ z >> 31n;
}
export const encodeWorldSave = (w)=>JSON.stringify({
        version: w.version,
        seed: w.seed.toString(),
        previousDominant: w.previousDominant ?? undefined,
        forcedAnomaly: w.forcedAnomaly ?? undefined,
        generation: w.generation.toString(),
        meter: w.meter,
        savedAt: w.savedAt
    });
export function decodeWorldSave(text) {
    if (!text) return null;
    try {
        const o = JSON.parse(text);
        return {
            version: o.version,
            seed: BigInt(o.seed),
            previousDominant: o.previousDominant ?? null,
            forcedAnomaly: o.forcedAnomaly ?? null,
            generation: BigInt(o.generation),
            meter: o.meter,
            savedAt: o.savedAt
        };
    } catch  {
        return null;
    }
}
export class PerformanceGovernor {
    budgetLevel = 0.72;
    cullingCount = 0;
    smoothedGpuMs = 6.0;
    smoothedDtMs = 16.67;
    highPressureFrames = 0;
    recoveryCooldown = 0;
    update(dt, s, didEvolve) {
        const cdt = Math.min(Math.max(dt, 0), 0.1);
        let didCull = false;
        if (s.gpuTimeMs > 0) this.smoothedGpuMs += (s.gpuTimeMs - this.smoothedGpuMs) * 0.25;
        this.smoothedDtMs += (s.frameDtMs - this.smoothedDtMs) * 0.20;
        if (this.recoveryCooldown > 0) this.recoveryCooldown = Math.max(0, this.recoveryCooldown - cdt);
        const gpuHeavy = s.gpuTimeMs > 0 && this.smoothedGpuMs > 11.5;
        const dtHeavy = this.smoothedDtMs > 19.2;
        const thermalHeavy = s.thermal >= 2;
        if (gpuHeavy || dtHeavy || thermalHeavy) this.highPressureFrames++;
        else this.highPressureFrames = Math.max(0, this.highPressureFrames - 1);
        if (this.highPressureFrames >= 6 && this.budgetLevel > 0.36 && this.recoveryCooldown <= 0) {
            this.budgetLevel = s.thermal === 3 ? 0.24 : 0.28;
            this.cullingCount++;
            this.highPressureFrames = 0;
            this.recoveryCooldown = 3.0;
            didCull = true;
        } else if (this.recoveryCooldown <= 0) {
            const canGrow = !gpuHeavy && !dtHeavy && s.thermal <= 1;
            if (canGrow) {
                const growth = s.thermal === 1 ? 0.014 : 0.028;
                this.budgetLevel = Math.min(1, this.budgetLevel + cdt * growth);
                if (didEvolve) this.budgetLevel = Math.min(1, this.budgetLevel + 0.12);
            }
        }
        return this.currentBudget(didCull);
    }
    currentBudget(didCull = false) {
        const t = Math.min(1, Math.max(0, (this.budgetLevel - 0.24) / 0.76));
        return {
            budgetLevel: this.budgetLevel,
            activeModuleCount: Math.max(16, Math.min(64, Math.round(16 + t * 48))),
            particleCount: Math.max(32, Math.min(256, Math.round(32 + t * 224))),
            maxSynapseSegments: Math.max(36, Math.min(220, Math.round(36 + t * 184))),
            enableGhost: this.budgetLevel >= 0.48,
            didCull
        };
    }
}
export function makeCrystalModuleMesh() {
    const top = [
        0,
        1,
        0
    ], bot = [
        0,
        -1,
        0
    ];
    const px = [
        0.68,
        0,
        0
    ], nx = [
        -0.68,
        0,
        0
    ], pz = [
        0,
        0,
        0.68
    ], nz = [
        0,
        0,
        -0.68
    ];
    const faces = [
        [
            top,
            pz,
            px
        ],
        [
            top,
            px,
            nz
        ],
        [
            top,
            nz,
            nx
        ],
        [
            top,
            nx,
            pz
        ],
        [
            bot,
            px,
            pz
        ],
        [
            bot,
            nz,
            px
        ],
        [
            bot,
            nx,
            nz
        ],
        [
            bot,
            pz,
            nx
        ]
    ];
    const barys = [
        [
            1,
            0,
            0
        ],
        [
            0,
            1,
            0
        ],
        [
            0,
            0,
            1
        ]
    ];
    const mid = (a, b)=>[
            (a[0] + b[0]) * 0.5,
            (a[1] + b[1]) * 0.5,
            (a[2] + b[2]) * 0.5
        ];
    const expand = (p)=>{
        const n = normalize(p);
        return [
            n[0] * 0.78,
            n[1] * 1.04,
            n[2] * 0.78
        ];
    };
    const out = [];
    for (const [a, b, c] of faces){
        const ab0 = mid(a, b), bc0 = mid(b, c), ca0 = mid(c, a);
        const ab1 = expand(ab0), bc1 = expand(bc0), ca1 = expand(ca0);
        const sub = [
            [
                [
                    a,
                    ab0,
                    ca0
                ],
                [
                    a,
                    ab1,
                    ca1
                ],
                [
                    1,
                    0,
                    0
                ]
            ],
            [
                [
                    ab0,
                    b,
                    bc0
                ],
                [
                    ab1,
                    b,
                    bc1
                ],
                [
                    0,
                    1,
                    0
                ]
            ],
            [
                [
                    ca0,
                    bc0,
                    c
                ],
                [
                    ca1,
                    bc1,
                    c
                ],
                [
                    0,
                    0,
                    1
                ]
            ],
            [
                [
                    ab0,
                    bc0,
                    ca0
                ],
                [
                    ab1,
                    bc1,
                    ca1
                ],
                [
                    1,
                    1,
                    1
                ]
            ]
        ];
        for (const [l0, l1, reveal] of sub){
            const n = normalize(cross(sub3(l1[1], l1[0]), sub3(l1[2], l1[0])));
            for(let k = 0; k < 3; k++)out.push({
                l0: l0[k],
                l1: l1[k],
                normal: n,
                bary: barys[k],
                reveal
            });
        }
    }
    return out;
}
export function makeIcoWire(radius = 0.38, layer = 1) {
    const t = (1 + Math.sqrt(5)) / 2;
    const P = [
        [
            -1,
            t,
            0
        ],
        [
            1,
            t,
            0
        ],
        [
            -1,
            -t,
            0
        ],
        [
            1,
            -t,
            0
        ],
        [
            0,
            -1,
            t
        ],
        [
            0,
            1,
            t
        ],
        [
            0,
            -1,
            -t
        ],
        [
            0,
            1,
            -t
        ],
        [
            t,
            0,
            -1
        ],
        [
            t,
            0,
            1
        ],
        [
            -t,
            0,
            -1
        ],
        [
            -t,
            0,
            1
        ]
    ].map(normalize);
    const T = [
        [
            0,
            11,
            5
        ],
        [
            0,
            5,
            1
        ],
        [
            0,
            1,
            7
        ],
        [
            0,
            7,
            10
        ],
        [
            0,
            10,
            11
        ],
        [
            1,
            5,
            9
        ],
        [
            5,
            11,
            4
        ],
        [
            11,
            10,
            2
        ],
        [
            10,
            7,
            6
        ],
        [
            7,
            1,
            8
        ],
        [
            3,
            9,
            4
        ],
        [
            3,
            4,
            2
        ],
        [
            3,
            2,
            6
        ],
        [
            3,
            6,
            8
        ],
        [
            3,
            8,
            9
        ],
        [
            4,
            9,
            5
        ],
        [
            2,
            4,
            11
        ],
        [
            6,
            2,
            10
        ],
        [
            8,
            6,
            7
        ],
        [
            9,
            8,
            1
        ]
    ];
    const seen = new Set(), v = [];
    const add = (a, b)=>{
        const key = Math.min(a, b) * 64 + Math.max(a, b);
        if (seen.has(key)) return;
        seen.add(key);
        for (const i of [
            a,
            b
        ])v.push(P[i][0] * radius, P[i][1] * radius, P[i][2] * radius, layer);
    };
    for (const [a, b, c] of T){
        add(a, b);
        add(b, c);
        add(c, a);
    }
    return v;
}
export function makeSpaceMarkers(count = 120, radius = 13.0) {
    const v = [], arm = 0.22;
    for(let i = 0; i < count; i++){
        const y = 1 - 2 * (i + 0.5) / count;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = i * 2.3999632;
        const dist = radius * (0.78 + 0.44 * Math.sin(i * 3.7));
        const c = [
            Math.cos(theta) * r * dist,
            y * dist,
            Math.sin(theta) * r * dist
        ];
        for (const ax of [
            [
                arm,
                0,
                0
            ],
            [
                0,
                arm,
                0
            ],
            [
                0,
                0,
                arm
            ]
        ]){
            v.push(c[0] - ax[0], c[1] - ax[1], c[2] - ax[2], 2);
            v.push(c[0] + ax[0], c[1] + ax[1], c[2] + ax[2], 2);
        }
    }
    return v;
}
export const beatDecaySeconds = (state)=>state === 4 ? 0.42 : 0.28;
export class SoundVisualSync {
    beatHit = 0;
    lastBeat = null;
    update(dt, beatCount, dna) {
        const step = Math.min(Math.max(dt, 0), 0.1);
        this.beatHit *= Math.exp(-step / beatDecaySeconds(dna.dominantState));
        if (this.lastBeat !== null && beatCount !== this.lastBeat) this.beatHit = 1;
        this.lastBeat = beatCount;
    }
}
const distSq = (a, b)=>(a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
export const linkKey = (a, b)=>a < b ? `${a}-${b}` : `${b}-${a}`;
export class LinkEventTracker {
    static connectRatio = 0.85;
    static minNoteInterval = 0.14;
    connected = new Set();
    sinceNote = Infinity;
    hasUpdated = false;
    update(dt, nodes, threshold) {
        this.sinceNote += dt;
        const maxSq = threshold * threshold;
        const connectSq = maxSq * LinkEventTracker.connectRatio ** 2;
        const next = new Set();
        let pick = null, pickSq = Infinity;
        for(let i = 0; i < nodes.length; i++){
            for(let j = i + 1; j < nodes.length; j++){
                const dSq = distSq(nodes[i][1], nodes[j][1]);
                const a = nodes[i][0], b = nodes[j][0], key = linkKey(a, b);
                if (this.connected.has(key)) {
                    if (dSq <= maxSq) next.add(key);
                } else if (dSq <= connectSq && dSq > 0.0001) {
                    next.add(key);
                    if (dSq < pickSq) {
                        pickSq = dSq;
                        pick = [
                            Math.min(a, b),
                            Math.max(a, b)
                        ];
                    }
                }
            }
        }
        this.connected = next;
        if (!this.hasUpdated) {
            this.hasUpdated = true;
            return null;
        }
        if (this.sinceNote < LinkEventTracker.minNoteInterval || !pick) return null;
        this.sinceNote = 0;
        return pick;
    }
    static degree(height, degreeCount) {
        const unit = Math.min(Math.max((height + 1) * 0.5, 0), 0.999);
        return Math.floor(unit * Math.max(degreeCount, 1));
    }
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const normalize = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export { add, sub3, cross, len, normalize };
