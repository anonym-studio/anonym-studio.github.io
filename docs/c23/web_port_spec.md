# C23 Web 版 実装仕様書（TypeScript + WebGL2 + Web Audio）

この 1 枚だけで、C23（iOS 版 v1.0.1）の映像・音の生成を、Web ブラウザ上で再現できるようにまとめた仕様書。
元のソースは `App/Sources/`（描画・入力）と `Packages/C23Kit/Sources/`（コア・音声）。この文書は、そのアルゴリズムと定数を、省略せずに書き出したもの。

> 基準: 本体 `v1.0.1`（コードはコミット `5d16e36` 時点）。本体の動作が変わった場合は、この文書も更新する。
> v1.0.0 からの変更: 拍の映像反応（`beatHit`、11.6）、固体の共鳴の 8 分割（7.3）、接続線がつながる瞬間のアルペジオ（11.7、13.3。ユークリッドのアルペジオを置き換え）、被写体の引き戻しの効果（11.2、11.8、13.3）、世界の引き継ぎ（7.7）。経緯は [releases/v1.0.1.md](releases/v1.0.1.md) 3.7〜3.12。
> 状態: Web 版のテストデモを [c23/demo/](../../c23/demo/) に実装済み（2026-12-12）。素の JavaScript（ES モジュール）で、2 章の Vite + TypeScript の構成は使っていない。実機（iPhone、Android）では未確認。
> 検証: DNA 生成・自律コア（世界の引き継ぎを含む）・接続線の検出・音声エンジンの TypeScript は、v1.0.1 の Swift 版の出力と照合済み（2026-12-12、[16 章](#16-検証swift-版の出力との比較)）。デモの JavaScript でも、DNA、コアの 120 フレーム、世界の引き継ぎ、接続線の検出、音声を再照合した。GLSL シェーダーと描画の組み立ては、ブラウザで 5 状態とアノマリーが描画されることと、iOS 版の画面写真と傾向が似ていることを確認した（同じ DNA を並べた比較はしていない）。

---

## 0. 目次

1. 目的と範囲
2. 全体構成
3. 数値の扱い（再現性の方針）
4. Web 特有の差異と代替
5. 時間コンテキスト
6. 乱数と DNA
7. 自律コア（進化・拍動・64 モジュールの造形）
8. 負荷ガバナー
9. ジオメトリ
10. 入力（タッチ・姿勢・振り）
11. 描画（パス構成・カメラ・波紋・ゴースト）
12. シェーダー（GLSL ES 3.00）
13. 音声（Web Audio / AudioWorklet）
14. アプリのループと状態の受け渡し
15. 最小 UI
16. 検証（正解データとの比較）
17. 実装の順序
18. 元のソースの対応表

---

## 1. 目的と範囲

**目的**: 同じ DNA（種）から、iOS 版と同じ世界（形・色・動き・音）を、ブラウザで生成する。サイトへの埋め込みと、別プロジェクトでの利用を想定する。

**含める**: 5 つの物質状態（細胞・環状・紐・固体・液体）、アノマリー、アルビノ、DNA 生成、不可逆進化、拍動と共鳴、64 モジュールの造形、動的シナプス線、パーティクル、メタボール（液体）、波紋、Bloom、色収差・グリッチ、音声合成一式（パッド・サブ・アルペジオ・タップ共鳴・アノマリー音・ライザー・インパクト・エコー・リミッター）、負荷ガバナー。v1.0.1 の拍の映像反応、接続線がつながる瞬間のアルペジオと光、被写体の引き戻しの効果、世界の引き継ぎ（`localStorage`）。

**含めない（別途）**:

| 項目 | 理由 |
| --- | --- |
| 起動画面（ANSI ロゴ、5 枚のチュートリアル、コマンドメニュー）、v1.0.1 の実画面チュートリアルと放置ヒント | UI。[15 章](#15-最小-ui) の最小構成を使う。忠実に再現するなら `TerminalUIView.swift`（590 行）と `C23App.swift` を別途読む |
| 画面録画（ReplayKit）、録画中のアプリ名表示、録画停止バー | iOS 固有 |
| 触覚（CoreHaptics） | iOS Safari は Vibration API 非対応。Android Chrome のみ `navigator.vibrate` で代替可 |
| 画面の向きの固定 | Web では `screen.orientation.lock` が限定的 |
| 課金・課題（`Entitlements`） | Web 版には不要 |

---

## 2. 全体構成

```
src/
├─ core/
│  ├─ rng.ts          SplitMix64（BigInt）
│  ├─ dna.ts          WorldDNA と generateDNA
│  ├─ time.ts         WorldTimeContext
│  ├─ autonomous.ts   AutonomousCore（進化・拍動・64 モジュール）
│  ├─ governor.ts     PerformanceGovernor
│  ├─ geometry.ts     結晶メッシュ・二十面体・シナプス線・空間マーカー
│  ├─ worldSave.ts    世界の引き継ぎ（保存値と経過世代の計算）
│  ├─ soundSync.ts    拍の映像反応（beatHit）
│  └─ linkEvents.ts   接続線がつながった出来事の検出
├─ render/
│  ├─ renderer.ts     パス構成、カメラ、波紋、ゴースト
│  ├─ shaders.ts      GLSL ES 3.00 一式
│  └─ math.ts         mat4・quat
├─ input/
│  ├─ touch.ts        TouchInterference
│  └─ motion.ts       MotionInterference（DeviceOrientation）
├─ audio/
│  ├─ worklet.ts      AudioWorkletProcessor（AmbientSynthEngine）
│  ├─ dsp.ts          PolyBLEP・ラダーフィルタ・エコー・リミッター
│  └─ host.ts         AudioContext・メインスレッドからの制御の送信
└─ main.ts
```

- ビルドは Vite + TypeScript を想定。依存パッケージは不要。
- `core/` は DOM に依存させない（Node で単体テストできる）。
- `audio/worklet.ts` は別ファイルとしてバンドルし、`audioContext.audioWorklet.addModule(url)` で読み込む。

### 2.1 フレームの流れ（`requestAnimationFrame`、約 60fps）

```
dt を計算（初回は 1/60）
motion = サンプル取得（姿勢・傾き・振り）
context = WorldTimeContext(現在時刻, 環境)
events = core.step(dt, context, touch, motion)
if events.didEvolveWorld: saveWorld(context.unixTime)          // 7.7
soundSync.update(dt, core.beatCount, core.dna)                  // 11.6
budget = governor.update(dt, {gpuTimeMs: 0, frameDtMs: dt*1000, thermal: nominal}, events.didEvolveWorld)
if budget.didCull: spawnRipple((0,0), 0.55)
updateTapRipples(dt, events)
audio.postControls(snapshot)            // メインスレッド → Worklet。motionChase と接続線の音は前のフレームの値
camera = updateDimensionalCameraAndSubject(dt, aspect, motion)   // motionChase も更新（11.2）
updateLinkEvents(dt, camera, budget.activeModuleCount)           // 11.7
instances = buildModuleInstances(anchor); recordHistory(instances)
synapse = updateSynapseLines(anchor, budget.activeModuleCount, budget.maxSynapseSegments)
smoothPrimary/Accent を補間
描画（11 章のパス 1〜4）
```

---

## 3. 数値の扱い（再現性の方針）

iOS 版は、コアと描画に `Float`（32 ビット）、音声に `Double`（64 ビット）、乱数に `UInt64` を使う。

| 項目 | 方針 |
| --- | --- |
| 乱数・DNA の生成 | **ビット単位で同じにする**。`BigInt` で SplitMix64 を実装し、`Float` の演算は `Math.fround` で丸める（6 章） |
| DNA 内の `Float` の比較 | リテラルも `Math.fround` する（例: `rng.nextFloat < F(0.10)`） |
| 自律コア、描画 | `number`（64 ビット）で計算してよい。32 ビットとの差は見た目に出ない |
| 音声 | `number`（`Double` と同じ）。`Float32Array` へ書き出すのは出力時のみ |
| 時刻 | ミリ秒の整数化は `Math.trunc(unixTime * 1000)` |

**同じ種から同じ DNA ができること**を、16 章の正解データで検証する。コアの動作（モジュールの位置など）は、数フレームで微差が出ても許容する。

---

## 4. Web 特有の差異と代替

| iOS の機能 | Web での代替 |
| --- | --- |
| Metal | WebGL2。`EXT_color_buffer_float`（または `EXT_color_buffer_half_float`）で `RGBA16F` の描画先を使う。**HDR（1.0 超）の値を保持するために必須**。非対応端末は `RGBA8` にフォールバックするが、見た目が変わる |
| 画面の `bgra8Unorm` 出力 | キャンバス（既定の sRGB 非変換）へ、コンポジットの出力をそのまま書く |
| GPU 実測時間 | 取得しない。ガバナーへ `gpuTimeMs: 0` を渡す（`gpuHeavy` は常に偽）。フレーム間隔だけで判定する |
| 熱状態 | 取得しない。常に `nominal` |
| 電池残量・画面の明るさ | Safari では取得不可。固定値 `0.5` を使う（種の一部にするだけで、見た目には影響しない） |
| 方位 | `DeviceOrientation` の `alpha` から近似。種の一部にするだけ |
| CoreMotion の姿勢 | `deviceorientation`。iOS Safari は、`DeviceOrientationEvent.requestPermission()` を**ユーザー操作の中**で呼ぶ必要がある |
| CoreMotion の重力・ユーザー加速度 | 重力は姿勢から導出する（10.2 節）。ユーザー加速度は `devicemotion` の `acceleration`（重力を除く、m/s²）を 9.80665 で割る |
| 音声 `AVAudioEngine` | `AudioContext` + `AudioWorklet`。ユーザー操作（タップ）の後に `resume()` する |
| サンプルレート | `audioContext.sampleRate`（44.1k または 48k）をエンジンへ渡す。エコーのバッファは `sampleRate * 1.4` |
| マルチタッチと 2 本指スワイプ | Pointer Events / Touch Events。10.1 節 |
| バックグラウンド停止 | `document.visibilitychange` で描画と音声を止める |
| 解像度 | シーンは「キャンバスの実ピクセル × 0.85」。`devicePixelRatio` は 2 を上限にすることを推奨（性能のため。見た目の差は小さい） |

---

## 5. 時間コンテキスト（`WorldTimeContext`）

毎フレーム、現在時刻から作る。

```ts
export interface DeviceEnvironment { batteryLevel: number; screenBrightness: number; headingRadians: number; }

export interface WorldTimeContext {
  unixTime: number;      // 秒（小数）
  dayPhase: number;      // 0..1（ローカル時刻の 1 日）
  lunarPhase: number;    // 0..1（朔望月）
  driftPhaseA: number;   // 周期 37 秒
  driftPhaseB: number;   // 周期 53 秒
  driftPhaseC: number;   // 周期 79 秒
  environment: DeviceEnvironment;
  basePulseHz: number;
}

const positivePhase = (value: number, period: number) => {
  const mod = value % period;                    // JS の % は符号を保つ（Swift の truncatingRemainder と同じ）
  return (mod < 0 ? mod + period : mod) / period;
};

export function makeContext(unixTime: number, env: DeviceEnvironment): WorldTimeContext {
  const tzOffsetSeconds = -new Date(unixTime * 1000).getTimezoneOffset() * 60;
  const local = unixTime + tzOffsetSeconds;
  const day = 86400;
  const dayPhase = positivePhase(local, day);
  const lunarPhase = positivePhase(unixTime - 947182440.0, 29.530588853 * day);
  const daylight = 0.5 - 0.5 * Math.cos(dayPhase * 2 * Math.PI);
  return {
    unixTime, dayPhase, lunarPhase,
    driftPhaseA: positivePhase(unixTime, 37),
    driftPhaseB: positivePhase(unixTime, 53),
    driftPhaseC: positivePhase(unixTime, 79),
    environment: env,
    basePulseHz: 0.76 + 0.28 * daylight,
  };
}
```

`DeviceEnvironment.entropyBits`（種の一部）:

```ts
const MASK = (1n << 64n) - 1n;
export function entropyBits(e: DeviceEnvironment): bigint {
  const b = BigInt(Math.max(0, Math.min(1000, Math.trunc(e.batteryLevel * 1000))));
  const s = BigInt(Math.max(0, Math.min(1000, Math.trunc(e.screenBrightness * 1000))));
  const h = BigInt.asUintN(64, BigInt(Math.trunc(e.headingRadians * 10000)));   // 負数は 2 の補数
  return ((b * 0x9E3779B97F4A7C15n) & MASK) ^ ((s * 0xBF58476D1CE4E5B9n) & MASK) ^ h;
}
```

---

## 6. 乱数と DNA

### 6.1 SplitMix64

```ts
const GOLDEN = 0x9E3779B97F4A7C15n;
export const F = Math.fround;

export class SplitMix64 {
  state: bigint;
  constructor(seed: bigint) { this.state = seed === 0n ? GOLDEN : seed; }

  nextU64(): bigint {
    this.state = (this.state + GOLDEN) & MASK;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & MASK;
    z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & MASK;
    return z ^ (z >> 31n);
  }
  /** Swift: Float(x >> 40) / Float(1 << 24) を lo...hi へ写す。Float の演算は各段で丸める。 */
  nextFloat(lo: number, hi: number): number {
    const unit = Number(this.nextU64() >> 40n) / 16777216;          // 24 ビットなので厳密
    const l = F(lo), h = F(hi);
    return F(l + F(unit * F(h - l)));
  }
  /** Swift: Int(nextUInt64() % UInt64(n)) */
  nextInt(n: number): number { return Number(this.nextU64() % BigInt(n)); }
}
```

### 6.2 DNA の型

```ts
export const enum MatterState { Cellular = 0, Ring = 1, Filament = 2, Solid = 3, Liquid = 4 }
type V3 = [number, number, number];

export interface WorldDNA {
  seed: bigint;
  dominantState: MatterState; secondaryState: MatterState; secondaryBlend: number;
  isAnomaly: boolean; bugIntensity: number; isAlbinoMutation: boolean;
  symmetry: number; scaleFactor: number; waveFreq: number; synapseThreshold: number;
  effectVariant: number;            // 0..2
  particleDensity: number;
  ringCount: number; ringEccentricity: number; ringSpiralZ: number; ringThickness: number;
  filamentCount: number; lissajousFreq: V3;
  solidArchType: number;            // 0..3
  solidVoidMaskLo: number;          // 64 ビットマスクの下位 32 ビット（造形で使うのは下位 32 ビットのみ）
  solidVoidMask: bigint;
  cellularNuclei: number;           // 1..3
  liquidViscosity: number; liquidGravityBias: number;
  mutationStretch: V3; mutationTwist: number;
  primaryColor: V3; accentColor: V3;
  cameraDistance: number; cameraElevationAmp: number; cameraFov: number;
  tempoMultiplier: number; rootSemitoneOffset: number; scaleMode: number;
  euclideanPulses: number; euclideanRotation: number;
  echoBeatRatio: number; echoDepth: number; acidSquare: boolean; acidResonance: number;
}
```

`waveFreq`、`liquidViscosity`、`cameraElevationAmp`、`acidSquare`、`acidResonance` は、v1.0.1 でも描画・音声のどちらからも読まれていない（生成のみ）。ただし**乱数の消費順序に影響する**ので、必ず生成する。`solidVoidMask` は、固体の造形（7.6 節）で使う。

### 6.3 `generateDNA`（乱数の消費順序は 1 つも変えないこと）

順序と条件（短絡評価）が、そのまま DNA を決める。

```ts
export function generateDNA(seed: bigint, previousDominant: MatterState | null = null, forceAnomaly: boolean | null = null): WorldDNA {
  const rng = new SplitMix64(seed);
  const all = [0, 1, 2, 3, 4] as MatterState[];

  const candidates = all.filter(s => s !== previousDominant);
  const dominant = candidates[rng.nextInt(candidates.length)];
  const secCandidates = all.filter(s => s !== dominant);
  const secondary = secCandidates[rng.nextInt(secCandidates.length)];

  // forceAnomaly が null のときだけ乱数を引く。さらに previousDominant が null のときは引かない。
  const isAnomaly = forceAnomaly ?? (previousDominant !== null && rng.nextFloat(0, 1) < F(0.10));
  // アノマリーでないときだけ引く
  const isAlbino = !isAnomaly && (rng.nextFloat(0, 1) < F(0.12));

  const secondaryBlend = isAnomaly ? rng.nextFloat(0.42, 0.58) : rng.nextFloat(0.04, 0.24);
  const bugIntensity = isAnomaly ? rng.nextFloat(0.65, 1.0) : 0.0;     // アノマリーのときだけ引く

  const symChoices = [2, 3, 4, 5, 6, 8];
  const symmetry = symChoices[rng.nextInt(symChoices.length)];
  const scaleFactor = rng.nextFloat(0.85, 1.28);
  const waveFreq = rng.nextFloat(1.4, 4.8);
  const effectVariant = rng.nextInt(3);
  const particleDensity = rng.nextFloat(0.20, 1.0);

  const ringCount = [2, 3, 4, 5, 6, 8][rng.nextInt(6)];
  const ringEccentricity = rng.nextFloat(1.0, 2.05);
  const ringSpiralZ = rng.nextFloat(0, 1) > F(0.55) ? rng.nextFloat(1.1, 2.5) : 0.0;   // 後者は条件が真のときだけ引く
  const ringThickness = rng.nextFloat(0.05, 0.24);

  const filamentCount = [1, 2, 3, 4, 6][rng.nextInt(5)];
  const lissajousFreq: V3 = [rng.nextInt(4) + 1, rng.nextInt(4) + 1, rng.nextInt(5) + 1];   // x, y, z の順

  const solidArchType = rng.nextInt(4);
  const solidVoidMask = rng.nextU64();

  const cellularNuclei = rng.nextInt(3) + 1;

  const liquidViscosity = rng.nextFloat(0.35, 0.95);
  const liquidGravityBias = rng.nextFloat(-0.45, 0.45);

  const strongMutation = rng.nextFloat(0, 1) < F(0.28);
  const mutationStretch: V3 = strongMutation
    ? [rng.nextFloat(0.65, 1.45), rng.nextFloat(0.65, 1.55), rng.nextFloat(0.65, 1.45)]
    : [rng.nextFloat(0.90, 1.12), rng.nextFloat(0.90, 1.12), rng.nextFloat(0.90, 1.12)];
  const mutationTwist = strongMutation ? rng.nextFloat(-0.85, 0.85) : rng.nextFloat(-0.18, 0.18);

  let synapseThreshold: number;
  switch (dominant) {
    case MatterState.Cellular: synapseThreshold = rng.nextFloat(0.80, 1.25); break;
    case MatterState.Ring:     synapseThreshold = rng.nextFloat(0.65, 1.05); break;
    case MatterState.Filament: synapseThreshold = rng.nextFloat(1.10, 1.65); break;
    case MatterState.Solid:    synapseThreshold = rng.nextFloat(0.85, 1.35); break;
    default:                   synapseThreshold = rng.nextFloat(0.75, 1.20); break;
  }

  let primaryColor: V3, accentColor: V3;
  if (isAnomaly) {
    primaryColor = [0.95, 0.97, 1.00];   // 純白
    accentColor = [1.00, 0.14, 0.22];    // 警告レッド
  } else if (isAlbino) {
    primaryColor = [0.92, 0.95, 1.00];
    accentColor = [1.00, 1.00, 1.00];
  } else {
    const baseHue = rng.nextFloat(0, 1);
    const offsets = [0.07, 0.15, 0.33, 0.48, 0.62];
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
  const echoBeatRatio = [0.25, 0.375, 0.5, 0.625][rng.nextInt(4)];
  const echoDepth = rng.nextFloat(0.24, 0.50);
  const acidSquare = rng.nextInt(2) === 0;
  const acidResonance = rng.nextFloat(0.58, 0.74);

  return {
    seed, dominantState: dominant, secondaryState: secondary, secondaryBlend, isAnomaly, bugIntensity,
    isAlbinoMutation: isAlbino, symmetry, scaleFactor, waveFreq, synapseThreshold, effectVariant, particleDensity,
    ringCount, ringEccentricity, ringSpiralZ, ringThickness, filamentCount, lissajousFreq,
    solidArchType, solidVoidMask, solidVoidMaskLo: Number(solidVoidMask & 0xFFFFFFFFn), cellularNuclei,
    liquidViscosity, liquidGravityBias, mutationStretch, mutationTwist, primaryColor, accentColor,
    cameraDistance, cameraElevationAmp, cameraFov, tempoMultiplier, rootSemitoneOffset, scaleMode,
    euclideanPulses, euclideanRotation, echoBeatRatio, echoDepth, acidSquare, acidResonance,
  };
}

function hsvToRGB(h: number, s: number, v: number): V3 {
  const c = F(v * s);
  const x = F(c * F(1 - Math.abs(F((h * 6) % 2) - 1)));
  const m = F(v - c);
  let r: number, g: number, b: number;
  switch (Math.trunc(h * 6) % 6) {
    case 0: [r, g, b] = [c, x, 0]; break;
    case 1: [r, g, b] = [x, c, 0]; break;
    case 2: [r, g, b] = [0, c, x]; break;
    case 3: [r, g, b] = [0, x, c]; break;
    case 4: [r, g, b] = [x, 0, c]; break;
    default: [r, g, b] = [c, 0, x]; break;
  }
  return [F(r + m), F(g + m), F(b + m)];
}
```

---

## 7. 自律コア（`AutonomousCore`）

### 7.1 状態

```ts
export interface TouchInterference { active: boolean; position: [number, number]; energy: number; touchCount: number; impulseSequence: number; }
export interface MotionInterference {
  tilt: [number, number]; shakeEnergy: number; headingRadians: number; impulseSequence: number;
  attitudeQuaternion: [number, number, number, number];   // x, y, z, w
  hasAttitude: boolean;
}
export interface StepEvents { didBeat: boolean; didSubBeat: boolean; didResonate: boolean; resonanceIntensity: number; didEvolveWorld: boolean; }
export interface ModuleTransform { position: V3; scale: V3; euler: V3; energy: number; subdivision: number; }

export const MODULE_COUNT = 64;
export const zeroTouch: TouchInterference = { active: false, position: [0, 0], energy: 0, touchCount: 0, impulseSequence: 0 };
```

`AutonomousCore` が持つ値（初期値）:

| 名前 | 初期値 | 意味 |
| --- | --- | --- |
| `pulsePhase` | 初期化式 | 拍動の位相 0..1 |
| `continuousTime` | `unixTime % 86400` | 経過時間（秒）。`step` で `dt` を足す |
| `beatCount`, `subBeatCount`, `resonanceCount` | 0 | 累計 |
| `lastResonanceIntensity`, `resonancePulse`, `tapShock` | 0 | |
| `shockOrigin` | (0,0) | |
| `dna` | 初期 DNA | |
| `evolutionCount` | 0 | 不可逆進化の累計。世界の世代番号（`GEN`）として表示する |
| `generationsPassedWhileAway` | 0 | 引き継ぎ時に、閉じていた間に進んだ世代数（7.7） |
| `evolutionMeter` | 0 | 0..1。1 で自動進化 |
| `evolutionFlash` | 0 | |
| `interferenceLevel`, `accumulatedEnergy` | 0 | |
| `smoothedTouch`, `smoothedTilt` | (0,0) | |
| `smoothedHeading` | 0 | |
| `modules` | 初期の目標値 | 64 個 |
| 内部: `interferenceVelocity`, `pendingResonance`, `lastHandledImpulse`, `lastHandledMotionImpulse`, `evolutionCooldown` | 0 | |
| 内部: `lastSubBeatIndex`, `lastResonanceGridIndex` | 初期化式 | サブ拍と共鳴のグリッドの直前の番号 |
| 内部: `dnaPreviousDominant`, `dnaForcedAnomaly` | `null` | 今の DNA を再生成するための入力（保存用。7.7） |

派生値:

```ts
criticalTension = clamp((evolutionMeter - 0.78) / 0.22, 0, 1)
pulseEnvelope   = Math.pow(Math.sin(x * Math.PI), 3) * Math.exp(-x * 1.4) * 2.2   // x = pulsePhase
```

### 7.2 クラスの骨格と初期化

`step`（7.3）と `triggerIrreversibleEvolution`（7.4）は、このクラスのメソッド。`computeTargetModules`（7.5）と `sampleMatterPose`（7.6）はモジュールの関数。

```ts
import { generateDNA, MatterState } from './dna';
import { WorldSave, WORLD_SAVE_VERSION, worldProgress, mixWorldSeed, IDLE_SECONDS_PER_GENERATION, MAX_GENERATIONS_PER_RESUME } from './worldSave';
// MODULE_COUNT と zeroTouch は 7.1 のもの
const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t];

export class AutonomousCore {
  pulsePhase=0; continuousTime=0; beatCount=0; subBeatCount=0; resonanceCount=0;
  lastResonanceIntensity=0; resonancePulse=0; tapShock=0; shockOrigin:[number,number]=[0,0];
  dna:any; evolutionCount=0; evolutionMeter=0; evolutionFlash=0; interferenceLevel=0; accumulatedEnergy=0;
  smoothedTouch:[number,number]=[0,0]; smoothedTilt:[number,number]=[0,0]; smoothedHeading=0; modules:any[];
  interferenceVelocity=0; pendingResonance=0; lastSubBeatIndex=0; lastResonanceGridIndex=0;
  lastHandledImpulse=0; lastHandledMotionImpulse=0; evolutionCooldown=0;
  generationsPassedWhileAway=0; dnaPreviousDominant:number|null=null; dnaForcedAnomaly:boolean|null=null;
  get criticalTension(){ return Math.max(0, Math.min(1, (this.evolutionMeter - 0.78) / 0.22)); }
  get pulseEnvelope(){ const x=this.pulsePhase; return Math.pow(Math.sin(x*Math.PI),3)*Math.exp(-x*1.4)*2.2; }

  /** 保存がなければ新しい世界。あれば引き継ぐ（7.7）。 */
  constructor(context:any, save: WorldSave | null = null){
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
      // 途中の世代は再現せず、経過した世代数から次の世界を決定的に決める
      const seed = mixWorldSeed(resume.seed, resume.generation, progress.passed);
      this.setup(context, generateDNA(seed, saved.dominantState, null));
      this.dnaPreviousDominant = saved.dominantState;
    }
    this.evolutionCount = Number(resume.generation + progress.passed);
    this.generationsPassedWhileAway = Number(progress.passed);
    this.evolutionMeter = progress.meter;
  }

  private setup(context:any, dna:any){
    this.dna = dna;
    const effectiveHz = context.basePulseHz * this.dna.tempoMultiplier;
    const cycles = context.unixTime * effectiveHz;
    this.pulsePhase = cycles - Math.floor(cycles);
    this.lastSubBeatIndex = Math.floor(this.pulsePhase * 4) % 4;
    const grid = resonanceGrid(this.dna.dominantState);
    this.lastResonanceGridIndex = Math.floor(this.pulsePhase * grid) % grid;
    this.continuousTime = context.unixTime % 86400;
    this.modules = computeTargetModules(this.dna, this.continuousTime, 0, 0, 0, 0, 0, [0,0], [0,0], [0,0], context);
  }
  // step()、triggerIrreversibleEvolution()、makeSave()、advance() は、7.3、7.4、7.7 のメソッド本体をここへ置く
}

/** 操作の共鳴をクオンタイズする、1 拍あたりの分割数。硬い音の固体は細かく、ほかは 4 分割。 */
export const resonanceGrid = (state: number) => state === MatterState.Solid ? 8 : 4;
```

- 初回の DNA は `previousDominant = null` なので、**アノマリーにならない**（アルビノにはなる）。
- `modules` は、初期の目標値そのもの（以後、`step` が目標へ追従させる）。
- `evolutionMeter` は、新しい世界では 0。引き継いだ世界では、閉じていた時間の端数（7.7）。

### 7.3 `step(dt, context, touch, motion)`

`clampedDt = clamp(dt, 0, 0.1)`。次の順に実行する（Swift の順序どおり）。

```ts
step(dt, context, touch, motion): StepEvents {
  const cdt = Math.min(Math.max(dt, 0), 0.1);
  const ev = { didBeat:false, didSubBeat:false, didResonate:false, resonanceIntensity:0, didEvolveWorld:false };

  if (this.evolutionCooldown > 0) this.evolutionCooldown = Math.max(0, this.evolutionCooldown - cdt);
  const canGrow = () => this.evolutionCooldown <= 0;
  const addMeter = (v: number) => { this.evolutionMeter = Math.min(1, this.evolutionMeter + v); };

  if (canGrow()) addMeter(cdt / IDLE_SECONDS_PER_GENERATION);                   // 放置: 180 秒で進化（7.7）

  if (touch.impulseSequence !== this.lastHandledImpulse) {                      // タップ開始
    this.lastHandledImpulse = touch.impulseSequence;
    const intensity = Math.min(1, Math.max(0.38, 0.45 + touch.energy * 0.55));
    this.pendingResonance = Math.max(this.pendingResonance, intensity);
    this.tapShock = Math.max(this.tapShock, 0.85 + touch.energy * 0.15);
    this.shockOrigin = [...touch.position];
    if (canGrow()) addMeter(0.005 + touch.energy * 0.004);
  }
  if (motion.impulseSequence !== this.lastHandledMotionImpulse) {               // 振り
    this.lastHandledMotionImpulse = motion.impulseSequence;
    const intensity = Math.min(1, Math.max(0.45, 0.50 + motion.shakeEnergy * 0.50));
    this.pendingResonance = Math.max(this.pendingResonance, intensity);
    this.tapShock = Math.max(this.tapShock, 0.75 + motion.shakeEnergy * 0.25);
    this.shockOrigin = [0, 0];
    if (canGrow()) addMeter(0.008 + motion.shakeEnergy * 0.008);
  }
  if (touch.active && canGrow()) {                                               // 押している間
    const multi = touch.touchCount >= 2 ? 1.35 : 1.0;
    addMeter(cdt * (0.0095 + touch.energy * 0.0055) * multi);
    if (touch.energy > 0.35) this.pendingResonance = Math.max(this.pendingResonance, Math.min(0.95, 0.35 + touch.energy * 0.5));
  }
  if (motion.shakeEnergy > 0.15 && canGrow()) addMeter(cdt * motion.shakeEnergy * 0.010);

  if (this.evolutionMeter >= 1.0) { this.triggerIrreversibleEvolution(context, touch, null); ev.didEvolveWorld = true; }

  this.evolutionFlash *= Math.exp(-cdt * 2.1);
  if (this.evolutionFlash < 0.001) this.evolutionFlash = 0;

  // 拍動
  const effectiveHz = context.basePulseHz * this.dna.tempoMultiplier;
  const next = this.pulsePhase + cdt * effectiveHz;
  if (next >= 1.0) { this.pulsePhase = next - Math.floor(next); this.beatCount++; ev.didBeat = true; }
  else this.pulsePhase = next;

  const subIdx = Math.floor(this.pulsePhase * 4) % 4;
  const crossed = subIdx !== this.lastSubBeatIndex || ev.didBeat;
  this.lastSubBeatIndex = subIdx;
  if (crossed) { this.subBeatCount++; ev.didSubBeat = true; }

  // 共鳴（拍のグリッドにクオンタイズ。固体は 8 分割、ほかは 4 分割。サブ拍そのものは 4 分割のまま）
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
    ev.didResonate = true; ev.resonanceIntensity = intensity;
    if (canGrow()) addMeter(0.003 * intensity);
  }

  this.resonancePulse *= Math.exp(-cdt * 4.0); if (this.resonancePulse < 0.0005) this.resonancePulse = 0;
  this.tapShock       *= Math.exp(-cdt * 4.8); if (this.tapShock < 0.0005) this.tapShock = 0;

  this.continuousTime += cdt;

  // 干渉レベル（バネ）
  const touchDrive = touch.active ? Math.min(1, 0.45 + touch.energy * 0.55) : 0;
  const motionDrive = Math.min(1, motion.shakeEnergy * 0.95);
  const target = Math.max(touchDrive, motionDrive);
  const excited = touch.active || motion.shakeEnergy > 0.12;
  const stiffness = excited ? 90 : 18, damping = excited ? 14 : 6;
  const force = (target - this.interferenceLevel) * stiffness - this.interferenceVelocity * damping;
  this.interferenceVelocity += force * cdt;
  this.interferenceLevel = Math.max(0, Math.min(1.5, this.interferenceLevel + this.interferenceVelocity * cdt));

  // 蓄積エネルギー
  const energyTarget = Math.min(1, this.interferenceLevel * 0.80 + this.resonancePulse * 0.35 + this.criticalTension * 0.65);
  const energyRate = energyTarget > this.accumulatedEnergy ? 0.65 : 0.14;
  this.accumulatedEnergy += (energyTarget - this.accumulatedEnergy) * Math.min(1, cdt * energyRate);
  this.accumulatedEnergy = Math.max(0, Math.min(1, this.accumulatedEnergy));

  // タッチ・傾き・方位の平滑化
  const tt = touch.active ? touch.position : [0, 0];
  const follow = Math.min(1, cdt * (touch.active ? 10 : 2.5));
  this.smoothedTouch = [this.smoothedTouch[0] + (tt[0] - this.smoothedTouch[0]) * follow,
                        this.smoothedTouch[1] + (tt[1] - this.smoothedTouch[1]) * follow];
  const tf = Math.min(1, cdt * 6);
  this.smoothedTilt = [this.smoothedTilt[0] + (motion.tilt[0] - this.smoothedTilt[0]) * tf,
                       this.smoothedTilt[1] + (motion.tilt[1] - this.smoothedTilt[1]) * tf];
  this.smoothedHeading += (motion.headingRadians - this.smoothedHeading) * Math.min(1, cdt * 2);

  // モジュールを目標へ追従
  const targets = computeTargetModules(this.dna, this.continuousTime, this.pulseEnvelope, this.interferenceLevel,
    this.criticalTension, this.evolutionMeter, this.tapShock, this.shockOrigin, this.smoothedTouch, this.smoothedTilt, context);
  const lerpRate = Math.min(1, cdt * (3.4 + this.evolutionFlash * 6.0 + this.tapShock * 14.0));
  for (let i = 0; i < MODULE_COUNT; i++) {
    const m = this.modules[i], t = targets[i];
    for (let k = 0; k < 3; k++) {
      m.position[k] += (t.position[k] - m.position[k]) * lerpRate;
      m.scale[k]    += (t.scale[k]    - m.scale[k])    * lerpRate;
      m.euler[k]    += (t.euler[k]    - m.euler[k])    * lerpRate;
    }
    m.energy      += (t.energy      - m.energy)      * Math.min(1, cdt * 6);
    m.subdivision += (t.subdivision - m.subdivision) * Math.min(1, cdt * 4);
  }
  return ev;
}
```

### 7.4 不可逆進化

```ts
triggerIrreversibleEvolution(context, touch = zeroTouch, forceAnomaly: boolean | null = null) {
  this.evolutionCount++;
  const timeBits = BigInt.asUintN(64, BigInt(Math.trunc(context.unixTime * 1000)));
  const tx = BigInt.asUintN(64, BigInt(Math.trunc(F(F(touch.position[0] + 2) * 10000))));
  const ty = BigInt.asUintN(64, BigInt(Math.trunc(F(F(touch.position[1] + 2) * 10000))));
  const touchBits = tx ^ ((ty << 21n) & MASK);
  const nextSeed = this.dna.seed ^ timeBits ^ entropyBits(context.environment)
                 ^ ((BigInt(this.evolutionCount) * 0x9E3779B97F4A7C15n) & MASK) ^ touchBits;
  this.dnaPreviousDominant = this.dna.dominantState;      // 保存用（7.7）
  this.dnaForcedAnomaly = forceAnomaly;
  this.dna = generateDNA(nextSeed, this.dna.dominantState, forceAnomaly);
  this.evolutionMeter = 0;
  this.evolutionFlash = 1.0;
  this.evolutionCooldown = 1.6;     // 進化後 1.6 秒は、メーターが増えない
  this.resonancePulse = 1.0;
}
```

- 次の DNA の `dominantState` は、必ず前と異なる（`previousDominant` を候補から除く）。
- `forceAnomaly = true` でアノマリー確定。`null` なら、10% の確率でアノマリー。

### 7.5 目標モジュールの計算（64 個）

```ts
function computeTargetModules(dna, time, pulse, interference, tension, evolutionMeter, tapShock, shockOrigin, touch, tilt, context): ModuleTransform[] {
  const driftB = context.driftPhaseB * 2 * Math.PI;
  const driftC = context.driftPhaseC * 2 * Math.PI;
  const compression = 1 - tension * 0.48;
  const autoGrowth = 0.5 - 0.5 * Math.cos(driftC);
  const activeFraction = dna.dominantState === MatterState.Cellular
    ? Math.min(1, 0.36 + autoGrowth * 0.36 + evolutionMeter * 0.38 + interference * 0.18)
    : 1.0;
  const stateSubdivBase = [0.45, 0.20, 0.15, 0.05, 0.60][dna.dominantState];   // 細胞, 環状, 紐, 固体, 液体
  const out: ModuleTransform[] = [];

  for (let i = 0; i < MODULE_COUNT; i++) {
    const u = i / (MODULE_COUNT - 1);
    const primary = sampleMatterPose(dna.dominantState, i, dna, time, pulse, interference, tapShock, touch);
    const secondary = sampleMatterPose(dna.secondaryState, i, dna, time, pulse, interference, tapShock, touch);

    const blend = dna.isAnomaly
      ? (i % 2 === 0 ? dna.secondaryBlend * 0.35 : 1 - dna.secondaryBlend * 0.35)
      : dna.secondaryBlend;

    let pos = mix3(primary.pos, secondary.pos, blend).map(v => v * compression * dna.scaleFactor) as V3;
    let scale = mix3(primary.scale, secondary.scale, blend);
    let rot = mix3(primary.rot, secondary.rot, blend);

    // 突然変異: 非対称ストレッチとねじれ
    pos = [pos[0] * dna.mutationStretch[0], pos[1] * dna.mutationStretch[1], pos[2] * dna.mutationStretch[2]];
    if (Math.abs(dna.mutationTwist) > 0.01) {
      const a = pos[1] * dna.mutationTwist, ct = Math.cos(a), st = Math.sin(a);
      pos = [ct * pos[0] + st * pos[2], pos[1], -st * pos[0] + ct * pos[2]];
    }

    // タップ・共鳴の衝撃
    if (tapShock > 0.01) {
      const len = Math.hypot(pos[0], pos[1], pos[2]);
      const radial: V3 = len > 0.001 ? [pos[0] / len, pos[1] / len, pos[2] / len] : [0, 1, 0];
      const waveBias = 0.55 + 0.45 * Math.sin(i * 0.6 + time * 12.0);
      const k = tapShock * 0.68 * waveBias;
      pos = [pos[0] + radial[0] * k, pos[1] + radial[1] * k, pos[2] + radial[2] * k];
      pos[0] += shockOrigin[0] * tapShock * 0.35;
      pos[1] += shockOrigin[1] * tapShock * 0.35;
      const sgn = i % 2 === 0 ? 1 : -1;
      rot = [rot[0] + tapShock * 1.15 * sgn, rot[1] + tapShock * 0.85 * sgn, rot[2] - tapShock * 1.05 * sgn];
      scale = scale.map(v => v * (1 + tapShock * 0.32)) as V3;
    }

    // アノマリー: グリッチ
    if (dna.isAnomaly) {
      const glitchStep = Math.floor(time * 8 + i * 0.37);
      const spike = Math.sin(glitchStep * 43.17) > 0.86 ? dna.bugIntensity : 0;
      pos[0] += spike * Math.sin(i * 9.1) * 0.75;
      pos[1] += spike * Math.cos(i * 7.3) * 0.45;
      rot[2] += spike * 1.57;
    }

    // 臨界予兆の震え
    if (tension > 0.05) {
      const j = tension * 0.08;
      pos[0] += Math.sin(time * 36 + i * 2.9) * j;
      pos[1] += Math.cos(time * 39 + i * 2.3) * j;
      pos[2] += Math.sin(time * 33 + i * 1.7) * j;
    }

    // タッチ・傾きによる引き寄せ
    const pull = interference * 0.32;
    pos[0] += touch[0] * pull * (0.4 + 0.6 * Math.sin(i)) + tilt[0] * 0.28 * u;
    pos[1] += touch[1] * pull * (0.4 + 0.6 * Math.cos(i)) + tilt[1] * 0.24 * u;

    // 細胞の誕生（activeFraction まで順に出現）
    const birth = Math.max(0, Math.min(1, (activeFraction - u * 0.82) / 0.18));
    scale = scale.map(v => v * birth) as V3;

    const energy = Math.min(1.5, primary.energy + pulse * 0.25 + tapShock * 0.95 + tension * 0.85 + (dna.isAnomaly ? 0.35 : 0));

    // 細分化度
    const nx = pos[0] + 0.0001, ny = pos[1];
    const nl = Math.hypot(nx, ny);
    const touchAlign = Math.max(0, (nx / nl) * touch[0] + (ny / nl) * touch[1]) * interference;
    const waveSubdiv = (0.5 + 0.5 * Math.sin(u * 6 + driftB)) * (stateSubdivBase + evolutionMeter * 0.45);
    const subdivision = Math.min(1, Math.max(0, waveSubdiv + touchAlign * 0.95 + tapShock * 0.90 + tension * 0.4));

    out.push({ position: pos, scale, euler: rot, energy, subdivision });
  }
  return out;
}
```

`mix3(a, b, t) = a*(1-t) + b*t`（成分ごと）。

### 7.6 物質状態ごとの造形（`sampleMatterPose`）

戻り値は `{pos, scale, rot, energy}`。`fi = i`（数値）、`moduleCount = 64`。

```ts
function sampleMatterPose(state, i, dna, time, pulse, interference, tapShock, touch) {
  const fi = i;
  switch (state) {
    case MatterState.Cellular: {
      const y = 1 - 2 * (fi + 0.5) / 64;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = fi * 2.3999632 + time * 0.25;
      let pos: V3;
      if (dna.cellularNuclei === 2) {                       // 双子星: 2 つの核が公転
        const side = i % 2 === 0 ? 1 : -1;
        const oa = time * 0.45;
        const c: V3 = [Math.cos(oa) * 1.15 * side, Math.sin(oa * 1.3) * 0.4 * side, Math.sin(oa) * 1.15 * side];
        const lr = 0.65 + Math.sin(fi + time * 1.6) * 0.18 + pulse * 0.14;
        pos = [c[0] + Math.cos(theta) * r * lr, c[1] + y * lr, c[2] + Math.sin(theta) * r * lr];
      } else if (dna.cellularNuclei === 3) {                // 脊椎・鎖状
        const u = fi / 63;
        const a = u * 4.5 * Math.PI + time * 0.55;
        pos = [Math.sin(a) * (0.85 + pulse * 0.2), (u - 0.5) * 3.8, Math.cos(a) * 0.85];
      } else {                                              // 単核
        const radius = 1.15 + Math.sin(fi * 0.65 + time * 1.4) * 0.28 + pulse * 0.22;
        pos = [Math.cos(theta) * r * radius, y * radius, Math.sin(theta) * r * radius];
      }
      const sc = 0.22 + 0.10 * Math.sin(fi + time * 1.8) + pulse * 0.06;
      return { pos, scale: [sc, sc * 1.15, sc] as V3, rot: [theta * 0.5, -theta, y * 1.4] as V3,
               energy: 0.4 + 0.3 * Math.sin(fi + time) };
    }
    case MatterState.Ring: {
      const count = Math.max(2, dna.ringCount);
      const perRing = Math.max(4, Math.floor(64 / count));
      const ringIdx = Math.min(count - 1, Math.floor(i / perRing));
      const segIdx = i % perRing;
      const angle = (segIdx / perRing) * 2 * Math.PI + time * (ringIdx % 2 === 0 ? 0.55 : -0.45);
      const baseR = (0.75 + ringIdx * (1.8 / count)) + pulse * 0.16 + tapShock * 0.25;
      let p: V3 = [Math.cos(angle) * baseR * dna.ringEccentricity,
                   (ringIdx / Math.max(1, count - 1) - 0.5) * dna.ringSpiralZ,
                   Math.sin(angle) * baseR];
      const tiltX = ringIdx * (2.2 / count) + time * 0.20;
      const tiltZ = ringIdx * (1.6 / count) - time * 0.15;
      p = rotateX(rotateZ(p, tiltZ), tiltX);                // 先に Z、次に X
      const arcLen = (2 * Math.PI * baseR * dna.ringEccentricity / perRing) * 0.95;
      return { pos: p, scale: [arcLen, dna.ringThickness * 0.55, dna.ringThickness + pulse * 0.05] as V3,
               rot: [tiltX, -angle + Math.PI * 0.5, tiltZ] as V3, energy: 0.48 + 0.25 * ringIdx / count };
    }
    case MatterState.Filament: {
      const strands = Math.max(1, dna.filamentCount);
      const strand = i % strands;
      const perStrand = Math.max(2, Math.floor(64 / strands));
      const sIdx = Math.floor(i / strands) / (perStrand - 1);
      const phaseOff = (strand / strands) * 2 * Math.PI;
      const tWave = sIdx * 2.8 * Math.PI + time * 0.80 + phaseOff;
      const f = dna.lissajousFreq;
      const x = Math.sin(tWave * f[0]) * 1.65;
      const y = (sIdx - 0.5) * 3.6 + Math.sin(tWave * f[1]) * 0.55;
      const z = Math.cos(tWave * f[2]) * 1.55;
      return { pos: [x, y, z] as V3, scale: [0.055, 1.30 + pulse * 0.25, 0.055] as V3,
               rot: [Math.cos(tWave * f[0]) * 0.8, -tWave * 0.5, Math.sin(tWave * f[2]) * 0.8] as V3,
               energy: 0.55 + 0.35 * Math.sin(sIdx * Math.PI) };
    }
    case MatterState.Solid: {
      const isVoid = ((dna.solidVoidMaskLo >>> (i % 32)) & 1) === 1 && (i % 5 === 0);
      const gx = (i % 4) - 1.5, gy = (Math.floor(i / 4) % 4) - 1.5, gz = Math.floor(i / 16) - 1.5;
      const spacing = 0.52 + tapShock * 0.26;
      let pos: V3, bs: V3 = [0.60, 0.60, 0.60];
      switch (dna.solidArchType) {
        case 0: pos = [gx * 0.42, (fi / 63 - 0.5) * 4.4, gz * 0.42]; bs = [0.50, 0.72, 0.50]; break;     // タワー
        case 1: pos = [(fi / 63 - 0.5) * 4.6, gy * 0.65, gz * 0.22]; bs = [0.75, 0.45, 0.28]; break;     // ウォール
        case 2: {                                                                                        // 中空キューブ
          const inner = Math.abs(gx) < 1 && Math.abs(gy) < 1 && Math.abs(gz) < 1;
          pos = [gx * spacing * 1.25, gy * spacing * 1.25, gz * spacing * 1.25];
          bs = inner ? [0, 0, 0] : [0.62, 0.62, 0.62];
          break;
        }
        default: {                                                                                       // 螺旋階段
          const a = (fi / 63) * 3 * Math.PI + time * 0.25;
          pos = [Math.cos(a) * 1.25, (fi / 63 - 0.5) * 3.8, Math.sin(a) * 1.25];
          bs = [0.85, 0.26, 0.42];
        }
      }
      if (isVoid) bs = [0, 0, 0];
      return { pos, scale: bs, rot: [0, 0, 0] as V3, energy: 0.34 + (Math.abs(gx) + Math.abs(gy)) * 0.12 };
    }
    default: { // Liquid: 16 個のメタボール群（i % 16 でグループ化。64 個が 4 個ずつ重なる）
      const group = i % 16;
      const phase = group * 1.17 + time * (0.65 + 0.14 * Math.sin(group));
      const orbit = group === 0 ? (0.15 + tapShock * 0.35)
                                : (0.75 + 0.62 * Math.sin(time * 0.52 + group * 1.7) + tapShock * 0.95);
      const x = Math.cos(phase) * orbit + touch[0] * (0.55 * interference);
      const y = Math.sin(phase * 1.21 + group) * orbit * 0.80 + dna.liquidGravityBias + touch[1] * (0.55 * interference);
      const z = Math.sin(phase * 0.83 - group) * orbit;
      const r = (group === 0 ? 0.68 : 0.36 + 0.16 * Math.sin(time * 1.3 + group)) * (1 + pulse * 0.16);
      return { pos: [x, y, z] as V3, scale: [r, r, r] as V3, rot: [time * 0.3, phase, 0] as V3, energy: 0.45 };
    }
  }
}

const rotateX = (p: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a); return [p[0], c * p[1] - s * p[2], s * p[1] + c * p[2]]; };
const rotateZ = (p: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a); return [c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]]; };
```

注意:
- 細胞の `y` は、`fi + 0.5` を使い、`i` は 0 始まり。`u = fi / 63`（`moduleCount - 1`）。
- 液体のメタボール描画（12 章）は、先頭 16 個（`i = 0..15`）のモジュールだけを使う。
- 液体が主状態のとき、`dna.liquidGravityBias` が `y` に加わる。副状態が液体のときも同じ式を、混合率で混ぜる。

---

### 7.7 世界の引き継ぎ（v1.0.1）

世界を端末内に保存し、次の起動で引き継ぐ。閉じていた時間は、放置と同じ速さ（180 秒で 1 世代）で進める。Web 版は `localStorage` に保存する（キーの例: `c23.world`）。

```ts
// core/worldSave.ts
export const WORLD_SAVE_VERSION = 1;                 // DNA の生成方法が変わったら上げる。違う版の保存は使わない
export const IDLE_SECONDS_PER_GENERATION = 180;
export const MAX_GENERATIONS_PER_RESUME = 1_000_000n;  // 時計の異常に備える

export interface WorldSave {
  version: number;
  seed: bigint;                       // 今の DNA の種
  previousDominant: number | null;    // 今の DNA を生成したときの前の主状態
  forcedAnomaly: boolean | null;      // 今の DNA を生成したときのアノマリーの指定
  generation: bigint;                 // evolutionCount
  meter: number;                      // evolutionMeter
  savedAt: number;                    // 保存した時刻（Unix 秒）
}

/** unixTime までに進んだ世代数と、残りのメーター。時計が戻っていたら進めない。 */
export function worldProgress(save: WorldSave, unixTime: number): { passed: bigint; meter: number } {
  const elapsed = Math.max(0, unixTime - save.savedAt);
  const total = Math.min(Math.max(save.meter, 0), 1) + elapsed / IDLE_SECONDS_PER_GENERATION;
  const whole = Math.floor(total);
  const passed = BigInt(Math.min(whole, Number(MAX_GENERATIONS_PER_RESUME)));
  return { passed, meter: Math.fround(total - whole) };
}

/** 経過した世代数から、次の世界の種を決める（SplitMix64 の仕上げと同じ混ぜ方）。 */
export function mixWorldSeed(seed: bigint, generation: bigint, passed: bigint): bigint {
  const M = (1n << 64n) - 1n;
  let z = (seed ^ ((generation * 0x9E3779B97F4A7C15n) & M) ^ ((passed * 0xBF58476D1CE4E5B9n) & M)) & M;
  z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M;
  z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M;
  return z ^ (z >> 31n);
}

// 64 ビットの値は JSON の数値で精度を失うので、文字列で保存する（iOS 版と同じ形式）
export const encodeWorldSave = (w: WorldSave) => JSON.stringify({
  version: w.version, seed: w.seed.toString(), previousDominant: w.previousDominant ?? undefined,
  forcedAnomaly: w.forcedAnomaly ?? undefined, generation: w.generation.toString(), meter: w.meter, savedAt: w.savedAt });
export function decodeWorldSave(text: string | null): WorldSave | null {
  if (!text) return null;
  try {
    const o = JSON.parse(text);
    return { version: o.version, seed: BigInt(o.seed), previousDominant: o.previousDominant ?? null,
             forcedAnomaly: o.forcedAnomaly ?? null, generation: BigInt(o.generation), meter: o.meter, savedAt: o.savedAt };
  } catch { return null; }
}
```

`AutonomousCore` のメソッド:

```ts
makeSave(unixTime: number): WorldSave {
  return { version: WORLD_SAVE_VERSION, seed: this.dna.seed, previousDominant: this.dnaPreviousDominant,
           forcedAnomaly: this.dnaForcedAnomaly, generation: BigInt(this.evolutionCount),
           meter: this.evolutionMeter, savedAt: unixTime };
}

/** 止まっていた時間を、放置と同じ速さで進める。メーターが満ちれば進化する。戻り値: 進化したか。 */
advance(seconds: number, context): boolean {
  if (seconds <= 0) return false;
  const total = this.evolutionMeter + seconds / IDLE_SECONDS_PER_GENERATION;
  const whole = Math.floor(total);
  const passed = Math.min(whole, Number(MAX_GENERATIONS_PER_RESUME));
  this.evolutionMeter = Math.fround(total - whole);
  if (passed <= 0) return false;
  this.evolutionCount += passed - 1;
  const meter = this.evolutionMeter;
  this.triggerIrreversibleEvolution(context, zeroTouch, null);   // ここで evolutionCount が 1 増える
  this.evolutionMeter = meter;
  return true;
}
```

保存と再開の時機:

| 時機 | 処理 |
| --- | --- |
| 起動 | `localStorage` を読み、`new AutonomousCore(context, decodeWorldSave(...))`。読み込みの時刻と、コアの初期化の時刻は同じ値を使う |
| 自動進化（`events.didEvolveWorld`）、2 本指スワイプの強制進化 | `saveWorld(unixTime)` |
| 非表示（`visibilitychange` で hidden） | `saveWorld(now)`、`pausedAt = now` |
| 再表示 | `if (core.advance(now - pausedAt, context)) saveWorld(now)`。`pausedAt = null` |

```ts
const saveWorld = (t: number) => localStorage.setItem('c23.world', encodeWorldSave(core.makeSave(t)));
```

起動画面の表示（引き継いだときだけ）: `generationsPassedWhileAway` が 0 なら `> WORLD RESUMED`、1 なら `> 1 GENERATION PASSED WHILE YOU WERE AWAY`、2 以上なら `> n GENERATIONS PASSED WHILE YOU WERE AWAY`。

- 保存がない、壊れている、`version` が違う場合は、新しい世界を生む。
- iOS 版と Web 版の保存値は、同じ形式（キー名と、64 ビット値を文字列にする点）。ただし、保存場所が違うので、互いには引き継がない。

## 8. 負荷ガバナー（`PerformanceGovernor`）

フレーム落ちの気配を検知して要素を急に間引き、軽くなったら再び増やす「のこぎり波型」の制御。安定値に落ち着かせないのが意図。

```ts
export class PerformanceGovernor {
  budgetLevel = 0.72;                 // 0.24〜1.0
  cullingCount = 0;
  private smoothedGpuMs = 6.0;
  private smoothedDtMs = 16.67;
  private highPressureFrames = 0;
  private recoveryCooldown = 0;

  update(dt: number, s: { gpuTimeMs: number; frameDtMs: number; thermal: 0 | 1 | 2 | 3 }, didEvolve: boolean) {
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
      this.budgetLevel = s.thermal === 3 ? 0.24 : 0.28;     // 淘汰
      this.cullingCount++;
      this.highPressureFrames = 0;
      this.recoveryCooldown = 3.0;                            // 3 秒は、ミニマル状態を維持
      didCull = true;
    } else if (this.recoveryCooldown <= 0) {
      const canGrow = !gpuHeavy && !dtHeavy && s.thermal <= 1;
      if (canGrow) {
        const growth = s.thermal === 1 ? 0.014 : 0.028;       // 約 25〜50 秒で最大へ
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
      didCull,
    };
  }
}
```

- Swift の `.rounded()` は「四捨五入（0.5 は遠い方へ）」。`Math.round` は 0.5 を切り上げ。正の値では同じ。
- `frameDtMs` が 19.2ms を超える環境（30fps のバッテリー節約モードなど）では、常に淘汰される。`requestAnimationFrame` が 60fps 未満の環境では、品質の下限が低くなる。

---

## 9. ジオメトリ

### 9.1 結晶モジュール（8 面体 ⇄ 32 面体、96 頂点）

頂点ごとに `posL0`（8 面体の位置）、`posL1`（32 面体の位置）、`normal`、`barycentric`、`edgeReveal` を持つ。非インデックスの三角形リスト。

```ts
export function makeCrystalModuleMesh() {
  const top: V3 = [0, 1, 0], bot: V3 = [0, -1, 0];
  const px: V3 = [0.68, 0, 0], nx: V3 = [-0.68, 0, 0], pz: V3 = [0, 0, 0.68], nz: V3 = [0, 0, -0.68];
  const faces: [V3, V3, V3][] = [
    [top, pz, px], [top, px, nz], [top, nz, nx], [top, nx, pz],
    [bot, px, pz], [bot, nz, px], [bot, nx, nz], [bot, pz, nx],
  ];
  const barys: V3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
  const expand = (p: V3): V3 => { const n = normalize(p); return [n[0] * 0.78, n[1] * 1.04, n[2] * 0.78]; };
  const out: { l0: V3; l1: V3; normal: V3; bary: V3; reveal: V3 }[] = [];

  for (const [a, b, c] of faces) {
    const ab0 = mid(a, b), bc0 = mid(b, c), ca0 = mid(c, a);
    const ab1 = expand(ab0), bc1 = expand(bc0), ca1 = expand(ca0);
    const sub: [V3[], V3[], V3][] = [
      [[a, ab0, ca0], [a, ab1, ca1], [1, 0, 0]],
      [[ab0, b, bc0], [ab1, b, bc1], [0, 1, 0]],
      [[ca0, bc0, c], [ca1, bc1, c], [0, 0, 1]],
      [[ab0, bc0, ca0], [ab1, bc1, ca1], [1, 1, 1]],
    ];
    for (const [l0, l1, reveal] of sub) {
      const n = normalize(cross(sub3(l1[1], l1[0]), sub3(l1[2], l1[0])));
      for (let k = 0; k < 3; k++) out.push({ l0: l0[k], l1: l1[k], normal: n, bary: barys[k], reveal });
    }
  }
  return out;                                   // 8 面 × 4 三角形 × 3 頂点 = 96
}
```

頂点バッファの並び（1 頂点 = 15 floats、60 bytes）: `l0(3) l1(3) normal(3) bary(3) reveal(3)`。

### 9.2 中心核（正二十面体のワイヤー、半径 0.38、layer = 1）

```ts
export function makeIcoWire(radius = 0.38, layer = 1): number[] {          // [x,y,z,layer] × 頂点
  const t = (1 + Math.sqrt(5)) / 2;
  const P = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t],
              [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(normalize);
  const T = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
             [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  const seen = new Set<number>(), v: number[] = [];
  const add = (a: number, b: number) => {
    const key = Math.min(a, b) * 64 + Math.max(a, b);
    if (seen.has(key)) return; seen.add(key);
    for (const i of [a, b]) v.push(P[i][0] * radius, P[i][1] * radius, P[i][2] * radius, layer);
  };
  for (const [a, b, c] of T) { add(a, b); add(b, c); add(c, a); }
  return v;                                      // 30 辺 = 60 頂点
}
```

### 9.3 空間の基準点（120 個の十字、半径 13）

```ts
export function makeSpaceMarkers(count = 120, radius = 13.0): number[] {     // layer = 2
  const v: number[] = [], arm = 0.22;
  for (let i = 0; i < count; i++) {
    const y = 1 - 2 * (i + 0.5) / count;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = i * 2.3999632;
    const dist = radius * (0.78 + 0.44 * Math.sin(i * 3.7));
    const c: V3 = [Math.cos(theta) * r * dist, y * dist, Math.sin(theta) * r * dist];
    for (const ax of [[arm, 0, 0], [0, arm, 0], [0, 0, arm]]) {
      v.push(c[0] - ax[0], c[1] - ax[1], c[2] - ax[2], 2);
      v.push(c[0] + ax[0], c[1] + ax[1], c[2] + ax[2], 2);
    }
  }
  return v;                                       // 120 × 6 = 720 頂点
}
```

### 9.4 動的シナプス線

下の関数は、距離の条件の基本形。描画では、音を鳴らした線を光らせるため、モジュールの番号付きで線を作る（11.5 の「シナプス線の更新」）。同じ順序・同じ条件で線を選ぶ。

```ts
export function buildSynapseLines(nodes: V3[], maxDistance: number, maxSegments = 220): number[] {
  if (nodes.length < 2 || maxDistance <= 0.001 || maxSegments <= 0) return [];
  const maxSq = maxDistance * maxDistance, out: number[] = [];       // [x,y,z] を 2 点ずつ
  outer: for (let i = 0; i < nodes.length - 1; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[i][0] - nodes[j][0], dy = nodes[i][1] - nodes[j][1], dz = nodes[i][2] - nodes[j][2];
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq <= maxSq && dSq > 0.0001) {
        out.push(...nodes[i], ...nodes[j]);
        if (out.length / 3 >= maxSegments * 2) break outer;
      }
    }
  }
  return out;
}
```

---

## 10. 入力

### 10.1 タッチ（`TouchInterference`）

`touches` を使う（マルチタッチ）。マウスは 1 本指として扱う。座標は、キャンバスの CSS 座標から正規化する。

```ts
const norm = (x: number, y: number): [number, number] =>
  [(x / Math.max(w, 1)) * 2 - 1, 1 - (y / Math.max(h, 1)) * 2];     // w, h: キャンバスの CSS サイズ
```

| イベント | 動作 |
| --- | --- |
| 開始（`touchstart`） | `lastLocation = 新しく触れた最初の指の座標`、`impulseSequence++`。`{active: true, position: norm(座標), energy: 0.45, touchCount: max(1, event.touches.length), impulseSequence}` |
| 移動（`touchmove`） | 動いた最初の指の座標 `p`。`speed = lastLocation ? min(1, hypot(p - lastLocation) / 28) : 0.2`（単位は CSS px）。`lastLocation = p`。`{active: true, position: norm(p), energy: speed, touchCount: max(1, event.touches.length), impulseSequence}` |
| 終了・キャンセル | `event.touches.length === 0` のときだけ、`lastLocation = null`、`{active: false, position: (0,0), energy: 0, touchCount: 0, impulseSequence}` |

- `lastLocation` は、指ごとではなく**全体で 1 つ**（元の実装のまま）。
- 開始時の `impulseSequence` が、タップごとの共鳴と波紋の起点になる。

**2 本指スワイプ（強制進化）**。iOS は `UISwipeGestureRecognizer`（2 本指）。Web では近似する。

```
2 本目の指が触れた時点で、重心の座標と時刻を記録する。
指が離れて touches.length < 2 になったとき、記録があれば判定する:
  経過 ≤ 0.6 秒 かつ 移動量 ≥ 60 CSS px のとき、主軸の方向で分岐する。
    上   → triggerManualEvolution(true)    // アノマリー確定
    左・右 → triggerManualEvolution(null)    // 通常（10% でアノマリー）
    下   → メニューを開く（任意。最小 UI では省略可）
記録は、判定の有無にかかわらず破棄する。
```

2 本指のタッチも、通常のタッチ（開始・移動）として並行して処理する（`cancelsTouchesInView = false` と同じ）。

`triggerManualEvolution(forceAnomaly)`:

```ts
const ctx = makeContext(Date.now() / 1000, env(core.smoothedHeading));
core.triggerIrreversibleEvolution(ctx, touch, forceAnomaly);
saveWorld(ctx.unixTime);                 // 7.7
spawnRipple([0, 0], 1.0);
```

このとき `events.didEvolveWorld` は立たない（自動進化のときだけ立つ）。音は `evolutionCount` の変化で鳴る。

### 10.2 姿勢・傾き・振り（`MotionInterference`）

イベント: `deviceorientation`（`alpha`, `beta`, `gamma`、度）と `devicemotion`（`acceleration`、m/s²）。

**iOS Safari はユーザー操作の中で許可が必要**:

```ts
async function requestMotionPermission() {
  const DOE = DeviceOrientationEvent as any, DME = DeviceMotionEvent as any;
  if (typeof DOE.requestPermission === 'function') await DOE.requestPermission();
  if (typeof DME.requestPermission === 'function') await DME.requestPermission();
}
// 「START」ボタンの click ハンドラから呼ぶ
```

**姿勢クォータニオン**（端末 → 地球座標。Z が上）。W3C の定義は `R = Rz(alpha) · Rx(beta) · Ry(gamma)`:

```ts
const d2r = Math.PI / 180;
const qAxis = (axis: 'x' | 'y' | 'z', a: number): Quat => {
  const s = Math.sin(a / 2), c = Math.cos(a / 2);
  return axis === 'x' ? [s, 0, 0, c] : axis === 'y' ? [0, s, 0, c] : [0, 0, s, c];     // [x,y,z,w]
};
const deviceQuat = qmul(qmul(qAxis('z', alpha * d2r), qAxis('x', beta * d2r)), qAxis('y', gamma * d2r));
```

**画面の向き**: `roll = -(screen.orientation?.angle ?? 0) * d2r`。
カメラの姿勢は `cameraQuat = deviceQuat * qAxis('z', roll)`（iOS 版の `cameraAttitude(fromDevice:)`）。

> 実機確認が必要な箇所: ① `roll` の符号（横持ちで景色の上下が自然か）、② 傾き（下記）の符号。iOS 版は、縦持ち・左右の横持ちで同じ見え方になるよう調整されている。

**傾き**（重力は姿勢から導出する。Safari と Chrome で `accelerationIncludingGravity` の符号が違うため、使わない）:

```ts
const g = qrotate(qconj(deviceQuat), [0, 0, -1]);          // 端末座標での重力（CoreMotion と同じ向き）
const v: [number, number] =                                  // 画面の右・上を基準へ
  rotation === 'portrait' ? [g[0], g[1]]
  : rotation === 'landscapeLeft' ? [g[1], -g[0]]             // roll = +π/2
  : [-g[1], g[0]];                                           // landscapeRight, roll = -π/2
const tilt: [number, number] = [clamp(v[0] * 1.45, -1, 1), clamp((v[1] + 0.65) * 1.35, -1, 1)];
```

`rotation` は、`angle = 0` → portrait、`angle = 90` → landscapeRight（`roll = -π/2`）、`angle = 270` → landscapeLeft（`roll = +π/2`）。

**振り**（毎フレーム）:

```ts
const mag = Math.hypot(ax, ay, az) / 9.80665;               // devicemotion.acceleration（重力を除く）
const raw = clamp((mag - 0.18) / 1.35, 0, 1);
smoothedShake = Math.max(raw, smoothedShake * 0.86);
if (mag > 0.72 && now - lastShakeTime > 0.22) { lastShakeTime = now; impulseSequence++; }
```

**方位**: `headingRadians = ((alpha + 180) % 360 - 180) * d2r`（種の一部にするだけなので、近似でよい）。

**センサーが無い環境（デスクトップ）**: `hasAttitude = false`、`tilt = (0,0)`、`shakeEnergy = 0`。カメラは自動で回る（11.2 節）。マウスドラッグでの視点移動は、元の実装には無い（任意の拡張）。

---

## 11. 描画

### 11.1 リソース

| 名前 | 内容 |
| --- | --- |
| 結晶メッシュ VBO | 96 頂点 × 15 floats |
| インスタンス VBO ×2（メイン、ゴースト） | 64 個 × 20 floats（`mat4` 16 + `meta` 4）= 80 bytes。毎フレーム `bufferSubData` |
| 中心核ワイヤー VBO | 60 頂点 × 5 floats（xyz + layer + glow。glow は 0） |
| 空間マーカー VBO | 720 頂点 × 5 floats（glow は 0） |
| シナプス VBO | `220 × 2` 頂点 × 5 floats（layer = 3、glow は 11.7。毎フレーム更新） |
| シーン FBO | `RGBA16F`、サイズ `floor(canvasW * 0.85) × floor(canvasH * 0.85)` + `DEPTH_COMPONENT32F` |
| Bloom A / B | `RGBA16F`、`floor(canvasW * 0.25) × floor(canvasH * 0.25)`。リニアフィルタ、`CLAMP_TO_EDGE` |

`canvasW, canvasH` は、キャンバスの実ピクセル（`devicePixelRatio` 込み）。

**インスタンス行列**（`makeTransformMatrix`、列優先）:

```ts
function transformMatrix(pos: V3, e: V3, s: V3): number[] {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(e[0]), Math.sin(e[0]), Math.cos(e[1]), Math.sin(e[1]), Math.cos(e[2]), Math.sin(e[2])];
  // R = Rz · Ry · Rx（列優先 3x3 を列ベクトルで書く）
  const rx = [[1, 0, 0], [0, cx, sx], [0, -sx, cx]];
  const ry = [[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]];
  const rz = [[cz, sz, 0], [-sz, cz, 0], [0, 0, 1]];
  const R = mul3(rz, mul3(ry, rx));                         // mul3(A, B) = A · B（列優先）
  return [
    R[0][0] * s[0], R[0][1] * s[0], R[0][2] * s[0], 0,
    R[1][0] * s[1], R[1][1] * s[1], R[1][2] * s[1], 0,
    R[2][0] * s[2], R[2][1] * s[2], R[2][2] * s[2], 0,
    pos[0], pos[1], pos[2], 1,
  ];
}
```

インスタンスの `meta = [energy, i / 64, 0, subdivision]`（`z` はメインでは 0、ゴーストでは ghostAlpha）。位置は `anchor + module.position`。

v1.0.1 で、拍と接続線の音に合わせて、大きさと明るさを足す（11.6、11.7）:

```ts
const beatScale = 1 + soundSync.beatHit * 0.09;
// i 番目のモジュール
matrix = transformMatrix(add(anchor, m.position), m.euler, scale(m.scale, beatScale));
energy = m.energy + soundSync.beatHit * 0.45 + linkGlow(i) * 1.2;
```

**ゴースト履歴**: 直近 24 フレームの `instances` をリングバッファに保存する。ゴーストは**12 フレーム前**（履歴が 13 以上あるときだけ）。

```ts
record(instances) { if (hist.length < 24) { hist.push(instances); w = hist.length % 24; } else { hist[w] = instances; w = (w + 1) % 24; } }
snapshot(framesAgo = 12) { if (hist.length <= framesAgo) return null; return hist[(w - 1 - framesAgo + hist.length * 2) % hist.length]; }
```

### 11.2 異次元カメラと被写体アンカー

```ts
updateCamera(dt, aspect, motion) {
  const dna = core.dna, cdt = clamp(dt, 0.001, 0.1);
  const q: Quat = motion.hasAttitude ? qnormalize(motion.attitudeQuaternion)           // [x,y,z,w]
                                      : qAxis('y', core.continuousTime * 0.18);        // 自動で回る
  const view = quatToMat4(qconj(q));                                                   // 回転のみ（位置は原点）
  const fwd = qrotate(q, [0, 0, -1]), right = qrotate(q, [1, 0, 0]), up = qrotate(q, [0, 1, 0]);

  const dist = Math.max(1.7, dna.cameraDistance - core.criticalTension * 0.85 - core.pulseEnvelope * 0.18 - soundSync.beatHit * 0.14);
  const desired = add(add(scale(fwd, dist), scale(right, core.smoothedTouch[0] * 0.65)), scale(up, core.smoothedTouch[1] * 0.65));

  if (!initialized) { anchor = desired; velocity = [0, 0, 0]; initialized = true; }
  else {
    const [k, c] = [[13.5, 6.4], [9.0, 5.4], [6.8, 4.6], [10.5, 6.2], [5.5, 4.2]][dna.dominantState];   // 細胞, 環状, 紐, 固体, 液体
    const boost = dna.isAnomaly ? 1.55 : 1.0;
    const accel = sub(scale(sub(desired, anchor), k * boost), scale(velocity, c));
    velocity = add(velocity, scale(accel, cdt));
    anchor = add(anchor, scale(velocity, cdt));
  }
  // 被写体の引き戻しの強さ（11.8）。中心からの遅れと、戻る速さから決める。手ぶれ程度（4% 未満）は無視する
  const offset = sub(anchor, desired);
  const lag = len(offset) / Math.max(dist, 0.1);
  const speed = len(velocity) / Math.max(dist, 0.1);
  const chaseTarget = Math.min(1, Math.max(0, lag - 0.04) * 2.4 + Math.max(0, speed - 0.15) * 0.35);
  motionChase += (chaseTarget - motionChase) * Math.min(1, cdt * (chaseTarget > motionChase ? 14 : 3.5));
  const panTarget = clamp(dot(offset, right) / Math.max(dist, 0.1) * 2.5, -1, 1);
  motionChasePan += (panTarget - motionChasePan) * Math.min(1, cdt * 8);
  // 縦持ち基準の画角を、画面比率に合わせる（横長は短辺側に保つ）
  const fov = aspect > 1 ? 2 * Math.atan(Math.tan(dna.cameraFov * 0.5) / aspect) : dna.cameraFov;
  const proj = perspective(fov, aspect, 0.08, 60.0);
  return { viewProjection: mul4(proj, view), right, up, forward: fwd, fov };
}

function perspective(fovY: number, aspect: number, n: number, f: number): number[] {      // 列優先、OpenGL 形式
  const y = 1 / Math.tan(fovY * 0.5), x = y / aspect, r = f - n;
  return [x, 0, 0, 0,  0, y, 0, 0,  0, 0, -(f + n) / r, -1,  0, 0, -2 * f * n / r, 0];
}

function quatToMat4([x, y, z, w]: Quat): number[] {                                       // 回転行列（列優先）
  return [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y), 0,
          2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x), 0,
          2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y), 0,
          0, 0, 0, 1];
}
```

- 世界座標の Z 軸は「上」（地球座標）。カメラは常に原点にあり、向きだけが姿勢で決まる。
- 元の実装の `perspective` は OpenGL 形式の Z。Metal は、近い側 0.16 まで（`2fn/(f+n)`）がクリップされるが、見た目への影響はない。WebGL では OpenGL 形式のまま使える。

### 11.3 色の補間

```ts
const rate = Math.min(1, dt * 3.5);
smoothPrimary += (core.dna.primaryColor - smoothPrimary) * rate;      // 各成分
smoothAccent  += (core.dna.accentColor  - smoothAccent)  * rate;
```

初期値は、初期 DNA の主色・アクセント色。

### 11.4 波紋（最大 8 個）

```ts
ripples: {origin: [x,y], age: number, intensity: number}[8]     // age < 0 で非アクティブ。初期 age = -1
nextSlot = 0; lastRippleImpulse = 0; lastDragPos = [0,0];

spawnRipple(origin, intensity) { ripples[nextSlot] = {origin, age: 0, intensity: clamp(intensity, 0.3, 1)}; nextSlot = (nextSlot + 1) % 8; }

updateTapRipples(dt, events) {
  for (const r of ripples) if (r.age >= 0) { r.age += dt / 0.85; if (r.age >= 1) r.age = -1; }
  if (touch.impulseSequence !== lastRippleImpulse) {
    lastRippleImpulse = touch.impulseSequence; lastDragPos = touch.position;
    spawnRipple(touch.position, 0.65);
  } else if (touch.active) {
    if (dist(touch.position, lastDragPos) > 0.24) { lastDragPos = touch.position; spawnRipple(touch.position, 0.45 + touch.energy * 0.25); }
  }
  if (events.didResonate && touch.active) spawnRipple(touch.position, 0.85 + events.resonanceIntensity * 0.15);
}
```

波紋は、`ripples` のうち `0 <= age < 1` が 1 つでもあるときだけ描画する。

### 11.5 パス構成

**状態の定義**:

| 名前 | 深度テスト | 深度書き込み | ブレンド |
| --- | --- | --- | --- |
| `solid` | `LESS` | する | なし |
| `additiveRO` | `LEQUAL` | しない | `blendFuncSeparate(SRC_ALPHA, ONE, ONE, ONE_MINUS_SRC_ALPHA)` |
| `additiveW`（核ワイヤー） | `LESS` | する | 同上 |

**パス 1: シーン（シーン FBO、クリア色 (0,0,0,1)、深度 1.0）**

```
A. 空間マーカー        additiveRO   LINES, 720 頂点（レイヤー 2）
B. 液体メタボール      additiveRO   フルスクリーン三角形 1 つ。liquidWeight > 0.08 のときだけ
C. （液体が主状態でないときだけ）
   C1. 中心核          additiveW    LINES, 60 頂点（レイヤー 1）
   C2. 64 モジュール   solid        TRIANGLES, 96 頂点 × activeModuleCount インスタンス
   C3. ゴースト        additiveRO   同じメッシュ。budget.enableGhost && 12 フレーム前の履歴があるときだけ
D. シナプス線          additiveRO   LINES, synapseVertexCount 頂点（レイヤー 3）。0 のときは描かない
E. パーティクル        additiveRO   POINTS, budget.particleCount 頂点
F. 波紋                additiveRO   フルスクリーン三角形 1 つ。アクティブな波紋があるときだけ
```

```ts
liquidWeight = dominant === Liquid ? 1 - secondaryBlend * 0.45
             : secondary === Liquid ? secondaryBlend : 0;
isPureLiquid = dominant === Liquid;
ghostAlpha = (0.22 + interference * 0.16 + evolutionFlash * 0.35 + motionChase * 0.5) * (effectVariant === 0 ? 1.35 : 0.75);   // ゴーストの meta.z
```

**パス 2: Bloom 抽出＋横ブラー**（Bloom A へ）: シーンのテクスチャを入力。
**パス 3: 縦ブラー**（Bloom B へ）: Bloom A を入力。
**パス 4: 合成**（キャンバスへ）: シーンと Bloom B を入力。

```ts
const variantBloom  = dna.effectVariant === 1 ? 0.95 : 0.42;
const variantChroma = dna.effectVariant === 2 ? 0.008 : 0.001;
post = {
  bloomIntensity: variantBloom + soundSync.beatHit * 0.10 + resonancePulse * 0.28 + tapShock * 0.45 + evolutionFlash * 0.65 + dna.bugIntensity * 0.25,
  chromaShift:    variantChroma + tapShock * 0.009 + criticalTension * 0.008 + evolutionFlash * 0.015 + dna.bugIntensity * 0.014 + motionChase * 0.012,
  flashAmount:    evolutionFlash + tapShock * 0.14,
  bugIntensity:   dna.bugIntensity,
  time:           core.continuousTime,
  pulse:          core.pulseEnvelope,          // 合成パスの pulse は、拍の反応を足さない
};
```

各パスで `gl.viewport` を、出力先のサイズに合わせる。

**フレームユニフォーム**（シーンのシェーダー共通）:

```ts
frame = {
  viewProjection, primary: smoothPrimary, accent: smoothAccent, anchor,
  time: core.continuousTime, pulse: core.pulseEnvelope + soundSync.beatHit * 0.6, interference: core.interferenceLevel,
  resonancePulse: core.resonancePulse, criticalTension: core.criticalTension,
  evolutionFlash: core.evolutionFlash, evolutionMeter: core.evolutionMeter,
};
```

**シナプス線の更新**（モジュールの番号付き。音を鳴らした線は `glow` を入れて明るく描く。11.7）:

```ts
const capped = Math.min(budget.activeModuleCount, 64);
const indices = [...Array(capped).keys()].filter(i => Math.hypot(...core.modules[i].scale) > 0.05);
const maxSq = core.dna.synapseThreshold ** 2, limit = Math.min(budget.maxSynapseSegments, 220);
let count = 0;                                         // 頂点数
outer: for (let n = 0; n < indices.length; n++) {
  for (let m = n + 1; m < indices.length; m++) {
    const i = indices[n], j = indices[m];
    const a = core.modules[i].position, b = core.modules[j].position;
    const dSq = distSq(a, b);
    if (dSq > maxSq || dSq <= 0.0001) continue;
    const glow = linkFlashes.get(linkKey(i, j)) ?? 0;
    writeVertex(count++, [...add(anchor, a), 3, glow]);  // xyz, layer, glow
    writeVertex(count++, [...add(anchor, b), 3, glow]);
    if (count >= limit * 2) break outer;
  }
}
```

**メタボールのユニフォーム**:

```ts
const tanHalf = Math.tan(camera.fov * 0.5);
const ball = (i) => { const m = core.modules[i]; return [...m.position, clamp((m.scale[0] + m.scale[1] + m.scale[2]) / 3, 0.22, 0.78) * beatScale]; };   // アンカー相対。beatScale は 11.1
uCamRight = [...camera.right, aspect * tanHalf];
uCamUp    = [...camera.up, tanHalf];
uCamFwd   = [...camera.forward, liquidWeight];
uAnchorT  = [...anchor, core.continuousTime];
uPrimaryPulse = [...smoothPrimary, core.pulseEnvelope];
uAccentInter  = [...smoothAccent, core.interferenceLevel];
uBalls    = ball(0)..ball(15);            // 16 個
```

**波紋のユニフォーム**: `uRipples[i] = [origin.x, origin.y, age, intensity]`（8 個）、`uColorAspect = [...smoothAccent, aspect]`。

**WebGL の注意**:

- `RGBA16F` へ描画するため、`gl.getExtension('EXT_color_buffer_float')`（なければ `EXT_color_buffer_half_float`）が必要。
- 点の大きさ（`gl_PointSize`）の上限は端末依存（多くは 64 以上）。ここでは 5〜8px なので問題ない。
- 線の太さは 1px 固定（Metal も同じ）。
- フルスクリーンの頂点シェーダーは、`gl_Position.z = -1.0`（Metal の深度 0 と同じ位置）にする。深度テスト付きの波紋・メタボールが、モジュールに遮られないようにするため。

### 11.6 拍の映像反応（`beatHit`、v1.0.1）

拍の頭で鳴る低音に合わせて、構造体を膨らませ、明るくする。`pulseEnvelope` は拍の約 45% でピークになり、低音より遅れて見えるため、拍の頭で立ち上がる値を別に持つ。`pulseEnvelope` は呼吸として残す（音でも使うので変えない）。

```ts
// core/soundSync.ts
export const beatDecaySeconds = (state: number) => state === MatterState.Liquid ? 0.42 : 0.28;   // 拍の低音と同じ長さ

export class SoundVisualSync {
  beatHit = 0;
  private lastBeat: number | null = null;
  update(dt: number, beatCount: number, dna) {
    const step = Math.min(Math.max(dt, 0), 0.1);
    this.beatHit *= Math.exp(-step / beatDecaySeconds(dna.dominantState));
    if (this.lastBeat !== null && beatCount !== this.lastBeat) this.beatHit = 1;
    this.lastBeat = beatCount;
  }
}
```

使う場所（まとめ）:

| 対象 | 式 |
| --- | --- |
| モジュールの大きさ、メタボールの半径 | `× (1 + beatHit × 0.09)` |
| モジュールの明るさ（`meta.x`） | `+ beatHit × 0.45` |
| シーンのフレームユニフォームの `pulse` | `pulseEnvelope + beatHit × 0.6`（中心核、空間マーカー、シナプス線、モジュールの発光に効く） |
| 合成の Bloom の強さ | `+ beatHit × 0.10` |
| カメラと被写体の距離 | `− beatHit × 0.14` |

画面全体を点滅させない（光への配慮）。

### 11.7 接続線がつながる瞬間（光とアルペジオ、v1.0.1）

見えているモジュールの間で、接続線が**新しくつながった瞬間**に、その線と両端のモジュールを光らせ、アルペジオを 1 音鳴らす（13.3）。音程は線の中点の画面上の高さ、左右は位置から決める。「見えている出来事が音を鳴らす」ので、音と映像の対応が伝わる。

```ts
// core/linkEvents.ts
const distSq = (a: V3, b: V3) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
export const linkKey = (a: number, b: number) => a < b ? `${a}-${b}` : `${b}-${a}`;

export class LinkEventTracker {
  static readonly connectRatio = 0.85;      // つながる距離（しきい値に対する比）。切れる距離は 1.0（ちらつき防止）
  static readonly minNoteInterval = 0.14;   // 鳴らす間隔の下限（秒）
  connected = new Set<string>();
  private sinceNote = Infinity;
  private hasUpdated = false;

  /** nodes: 見えているモジュールの [番号, 位置]。戻り値: このフレームで鳴らす接続（新しくつながったうちの最短の 1 本）。 */
  update(dt: number, nodes: [number, V3][], threshold: number): [number, number] | null {
    this.sinceNote += dt;
    const maxSq = threshold * threshold;
    const connectSq = maxSq * LinkEventTracker.connectRatio ** 2;
    const next = new Set<string>();
    let pick: [number, number] | null = null, pickSq = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dSq = distSq(nodes[i][1], nodes[j][1]);
        const a = nodes[i][0], b = nodes[j][0], key = linkKey(a, b);
        if (this.connected.has(key)) { if (dSq <= maxSq) next.add(key); }
        else if (dSq <= connectSq && dSq > 0.0001) {
          next.add(key);
          if (dSq < pickSq) { pickSq = dSq; pick = [Math.min(a, b), Math.max(a, b)]; }
        }
      }
    }
    this.connected = next;
    if (!this.hasUpdated) { this.hasUpdated = true; return null; }   // 最初の呼び出しでつながっていた線は鳴らさない
    if (this.sinceNote < LinkEventTracker.minNoteInterval || !pick) return null;
    this.sinceNote = 0;
    return pick;
  }

  /** 画面上の高さ（-1〜1）から音階の度数を選ぶ。高い位置ほど高い音。 */
  static degree(height: number, degreeCount: number) {
    const unit = Math.min(Math.max((height + 1) * 0.5, 0), 0.999);
    return Math.floor(unit * Math.max(degreeCount, 1));
  }
}
```

描画側（毎フレーム、カメラの更新の後に呼ぶ）:

```ts
linkFlashes: Map<string, number>;          // 鳴らした線の光（0〜1）
linkNoteCount = 0; linkNoteDegree = 0; linkNotePan = 0;   // 音声へ送る（13.2）

updateLinkEvents(dt, camera, activeCount) {
  for (const [k, v] of linkFlashes) { const n = v * Math.exp(-dt / 0.25); if (n < 0.02) linkFlashes.delete(k); else linkFlashes.set(k, n); }
  const isPureLiquid = core.dna.dominantState === MatterState.Liquid;
  const visible = Math.min(isPureLiquid ? 16 : activeCount, 64);       // 液体で見えるのはメタボールの 16 個
  const nodes: [number, V3][] = [];
  for (let i = 0; i < visible; i++) if (Math.hypot(...core.modules[i].scale) > 0.05) nodes.push([i, core.modules[i].position]);
  const link = tracker.update(dt, nodes, core.dna.synapseThreshold);
  if (!link) return;
  const mid = scale(add(core.modules[link[0]].position, core.modules[link[1]].position), 0.5);
  const extent = nodes.reduce((e, [, p]) => Math.max(e, len(p)), 0.3);
  const x = clamp(dot(mid, camera.right) / extent, -1, 1);
  const y = clamp(dot(mid, camera.up) / extent, -1, 1);
  linkNoteDegree = LinkEventTracker.degree(y, MODE_SCALES[Math.abs(core.dna.scaleMode) % 5].length);
  linkNotePan = x;
  linkNoteCount++;
  linkFlashes.set(linkKey(link[0], link[1]), 1);
}

// モジュールの光（端のモジュール）
linkGlow(i) { let g = 0; for (const [k, v] of linkFlashes) { const [a, b] = k.split('-').map(Number); if (a === i || b === i) g = Math.max(g, v); } return g; }
```

- 線の光は、シナプス VBO の `glow`（11.5）と、ワイヤーのシェーダー（12.4）で描く。
- `MODE_SCALES` は 13.3 と同じ表。
- 世界が切り替わった直後は、モジュールが移動するので、線が次々につながり、音が続けて鳴る（間隔の下限 0.14 秒で間引く）。iOS 版と同じ挙動。

### 11.8 被写体の引き戻しの効果（v1.0.1）

端末を動かすと、被写体は一瞬取り残され、バネのように中心へ戻る（11.2）。その強さ `motionChase`（0〜1）と、ずれている左右 `motionChasePan`（-1〜1）で、映像と音に効果をかける。

| 対象 | 式 |
| --- | --- |
| ゴーストの濃さ（`ghostAlpha`） | `+ motionChase × 0.5`（`effectVariant` の倍率の前に足す） |
| 合成の色収差（`chromaShift`） | `+ motionChase × 0.012` |
| 音（13.3） | パッドのフィルター最大 +1600Hz、エコーの量とフィードバックの増加、音程を最大 3% 下げる、パッドの定位を `motionChasePan` 側へ寄せる |

センサーが無い環境（自動で回るカメラ）では、遅れがほぼ一定なので、効果はほとんど出ない。

---

## 12. シェーダー（GLSL ES 3.00）

Metal 版の式をそのまま移植したもの。**UV の向きに注意**: Metal の `uv` は、左上が (0,0)。WebGL のテクスチャは、左下が (0,0)。そこで、フルスクリーンの頂点シェーダーが Metal 流の `vUv` を出し、テクスチャを引くときだけ `S()` で反転する。

### 12.1 共通

```glsl
// すべてのシェーダーの先頭
#version 300 es
precision highp float;
precision highp int;
```

フルスクリーン頂点シェーダー（メタボール・波紋・Bloom・合成で共用）:

```glsl
out vec2 vUv;
void main() {
  vec2 p = (gl_VertexID == 0) ? vec2(-1.0, -1.0) : (gl_VertexID == 1) ? vec2(3.0, -1.0) : vec2(-1.0, 3.0);
  vUv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);      // Metal: (0,1) (2,1) (0,-1)
  gl_Position = vec4(p, -1.0, 1.0);
}
```

テクスチャを引く関数（Bloom と合成のフラグメントシェーダーに入れる）:

```glsl
vec4 S(sampler2D t, vec2 uv) { return texture(t, vec2(uv.x, 1.0 - uv.y)); }
```

共通ユニフォーム（シーンの各シェーダーで必要なものだけ宣言）:

```glsl
uniform mat4 uViewProj;
uniform vec3 uPrimary, uAccent, uAnchor;
uniform float uTime, uPulse, uInterference, uResonance, uTension, uFlash, uMeter;
```

### 12.2 モジュール（頂点）

```glsl
layout(location = 0) in vec3 aL0;
layout(location = 1) in vec3 aL1;
layout(location = 2) in vec3 aNormal;
layout(location = 3) in vec3 aBary;
layout(location = 4) in vec3 aReveal;
layout(location = 5) in mat4 aModel;      // location 5〜8、divisor = 1
layout(location = 9) in vec4 aMeta;       // x: energy, y: instanceId, z: ghostAlpha, w: subdivision、divisor = 1
uniform mat4 uViewProj;
out vec3 vNormal; out vec3 vBary; out vec3 vReveal;
out float vEnergy; out float vInstanceId; out float vGhost; out float vSub;
void main() {
  float sub = smoothstep(0.0, 1.0, clamp(aMeta.w, 0.0, 1.0));
  vec3 lp = mix(aL0, aL1, sub);
  vec4 wp = aModel * vec4(lp, 1.0);
  vNormal = normalize((aModel * vec4(aNormal, 0.0)).xyz);
  vBary = aBary; vReveal = aReveal;
  vEnergy = aMeta.x; vInstanceId = aMeta.y; vGhost = aMeta.z; vSub = aMeta.w;
  gl_Position = uViewProj * wp;
}
```

### 12.3 モジュール（フラグメント）

```glsl
in vec3 vNormal; in vec3 vBary; in vec3 vReveal;
in float vEnergy; in float vInstanceId; in float vGhost; in float vSub;
uniform vec3 uPrimary, uAccent;
uniform float uPulse, uResonance, uTension, uFlash;
out vec4 fragColor;
void main() {
  vec3 vis = vec3(smoothstep(vReveal.x - 0.18, vReveal.x + 0.12, vSub),
                  smoothstep(vReveal.y - 0.18, vReveal.y + 0.12, vSub),
                  smoothstep(vReveal.z - 0.18, vReveal.z + 0.12, vSub));
  vec3 dB = fwidth(vBary);
  vec3 edgeDist = smoothstep(vec3(0.0), dB * 1.45, vBary);
  vec3 edgeMask = (1.0 - edgeDist) * vis;
  float edgeStrength = max(edgeMask.x, max(edgeMask.y, edgeMask.z));

  vec3 baseTint = mix(uPrimary, uAccent, clamp(vInstanceId * 0.65 + uResonance * 0.5, 0.0, 1.0));
  float whiteHot = clamp(uTension * 0.85 + uFlash * 0.95, 0.0, 1.0);
  vec3 edgeColor = mix(baseTint, vec3(1.0, 0.99, 0.98), whiteHot * 0.78);

  if (vGhost > 0.001) {                                  // ゴースト: 骨格のエッジだけ
    if (edgeStrength < 0.08) discard;
    fragColor = vec4(uAccent * edgeStrength * vGhost * 1.4, edgeStrength * vGhost);
    return;
  }
  vec3 L = normalize(vec3(0.4, 0.8, 0.55));
  float ndl = abs(dot(normalize(vNormal), L));
  vec3 faceFill = uPrimary * (0.025 + ndl * 0.075 + uTension * 0.08);
  float edgeGain = 0.95 + vEnergy * 0.55 + uPulse * 0.35 + whiteHot * 0.9;
  fragColor = vec4(mix(faceFill, edgeColor * edgeGain, edgeStrength), 1.0);
}
```

### 12.4 ワイヤー（中心核・空間マーカー・シナプス線）

```glsl
// 頂点
layout(location = 0) in vec4 aPosLayer;           // xyz, w = layer（1: 核, 2: 空間マーカー, 3: シナプス）
layout(location = 1) in float aGlow;              // 音を鳴らした接続線の光（0〜1）。核とマーカーは 0
uniform mat4 uViewProj;
uniform vec3 uPrimary, uAccent, uAnchor;
uniform float uTime, uPulse, uResonance, uTension, uFlash, uMeter;
out vec4 vColor;
void main() {
  vec3 pos = aPosLayer.xyz; float layer = aPosLayer.w;
  if (layer < 1.5) {                                // 中心核
    float a = -uTime * (0.5 + uMeter * 1.6 + uTension * 3.0);
    float c = cos(a), s = sin(a);
    vec3 r = vec3(c * pos.x + s * pos.z, pos.y, -s * pos.x + c * pos.z);
    float sc = (0.85 + uMeter * 0.35 + uPulse * 0.22 + uFlash * 0.6) * (1.0 - uTension * 0.42);
    gl_Position = uViewProj * vec4(uAnchor + r * sc, 1.0);
    vec3 col = mix(uAccent, vec3(1.0), clamp(uTension + uFlash, 0.0, 1.0));
    vColor = vec4(col * (1.05 + uMeter * 0.5 + uPulse * 0.7), 0.92);
  } else if (layer < 2.5) {                         // 空間マーカー
    gl_Position = uViewProj * vec4(pos, 1.0);
    vColor = vec4(mix(uPrimary, vec3(0.85, 0.92, 1.0), 0.55) * 0.75, 0.20 + uPulse * 0.08);
  } else {                                          // シナプス線（ワールド座標）
    gl_Position = uViewProj * vec4(pos, 1.0);
    float glow = clamp(aGlow, 0.0, 1.0);
    vec3 col = mix(mix(uPrimary, uAccent, 0.5 + 0.5 * uResonance), vec3(1.0), glow * 0.7);
    float alpha = min(1.0, 0.24 + uPulse * 0.14 + uResonance * 0.32 + uTension * 0.45 + glow * 0.7);
    vColor = vec4(col * (0.85 + uResonance * 0.65 + glow * 2.2), alpha);
  }
}
// フラグメント: fragColor = vColor;
```

### 12.5 パーティクル

```glsl
// 頂点（属性なし。gl_VertexID を使う。drawArrays(POINTS, 0, count)）
uniform mat4 uViewProj;
uniform vec3 uPrimary, uAccent, uAnchor;
uniform float uTime, uPulse;
uniform vec2 uMeta;                               // x: density, y: tapShock
out vec4 vColor;
void main() {
  float fi = float(gl_VertexID);
  float density = uMeta.x, shock = uMeta.y;
  float y = 1.0 - 2.0 * (fi + 0.5) / 256.0;
  float rBase = sqrt(max(0.0, 1.0 - y * y));
  float theta = fi * 2.3999632 + uTime * (0.12 + 0.08 * sin(fi * 0.7));
  float radial = (1.35 + 1.85 * fract(sin(fi * 12.9898) * 43758.5453))
               + sin(uTime * 0.9 + fi) * 0.28
               + shock * (0.65 + 0.5 * fract(fi * 0.37));
  vec3 localP = vec3(cos(theta) * rBase, y, sin(theta) * rBase) * radial;
  gl_Position = uViewProj * vec4(uAnchor + localP, 1.0);
  float twinkle = 0.45 + 0.55 * sin(uTime * 3.1 + fi * 1.7);
  float visible = step(fi / 256.0, density);
  gl_PointSize = (2.2 + twinkle * 2.8 + shock * 2.5) * visible;
  vec3 col = mix(uPrimary, uAccent, fract(fi * 0.13));
  vColor = vec4(col * (0.85 + uPulse * 0.5 + shock * 0.8), visible * twinkle * (0.45 + shock * 0.45));
}
// フラグメント
in vec4 vColor; out vec4 fragColor;
void main() {
  float d = length(gl_PointCoord - vec2(0.5));
  if (d > 0.5) discard;
  float soft = pow(1.0 - d * 2.0, 1.8);
  fragColor = vec4(vColor.rgb * soft, vColor.a * soft);
}
```

### 12.6 液体メタボール（レイマーチング、フルスクリーン）

```glsl
in vec2 vUv; out vec4 fragColor;
uniform vec4 uCamRight, uCamUp, uCamFwd, uAnchorT, uPrimaryPulse, uAccentInter;
uniform vec4 uBalls[16];

float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float sdf(vec3 p) {
  float d = 1e5, k = 0.62 + uPrimaryPulse.w * 0.14;
  for (int i = 0; i < 16; ++i) d = smin(d, length(p - uBalls[i].xyz) - uBalls[i].w, k);
  return d;
}
vec3 nrm(vec3 p) {
  const float e = 0.008; vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * sdf(p + k.xyy * e) + k.yyx * sdf(p + k.yyx * e) + k.yxy * sdf(p + k.yxy * e) + k.xxx * sdf(p + k.xxx * e));
}
void main() {
  float weight = uCamFwd.w;
  if (weight < 0.05) discard;
  vec2 ndc = vec2(vUv.x * 2.0 - 1.0, 1.0 - vUv.y * 2.0);
  vec3 rd = normalize(uCamFwd.xyz + uCamRight.xyz * (ndc.x * uCamRight.w) + uCamUp.xyz * (ndc.y * uCamUp.w));

  vec3 anchor = uAnchorT.xyz;
  float proj = dot(anchor, rd);
  if (proj < 0.0) discard;
  float distSq = dot(anchor, anchor) - proj * proj;
  if (distSq > 3.2 * 3.2) discard;
  float halfChord = sqrt(max(0.0, 3.2 * 3.2 - distSq));
  float t = max(0.1, proj - halfChord), tMax = proj + halfChord;

  bool hit = false; vec3 lh = vec3(0.0);
  for (int s = 0; s < 28; ++s) {
    vec3 p = rd * t - anchor;
    float d = sdf(p);
    if (d < 0.006) { hit = true; lh = p; break; }
    t += max(d, 0.02);
    if (t > tMax) break;
  }
  if (!hit) discard;

  vec3 n = nrm(lh), vd = -rd;
  float fres = pow(1.0 - max(0.0, dot(n, vd)), 2.6);
  vec3 L = normalize(vec3(0.4, 0.85, 0.5));
  float spec = pow(max(0.0, dot(reflect(-L, n), vd)), 28.0);
  float contour = smoothstep(0.92, 0.99, abs(sin(lh.y * 16.0 - uAnchorT.w * 2.4)));
  vec3 P = uPrimaryPulse.xyz, A = uAccentInter.xyz;
  vec3 dark = P * (0.04 + 0.08 * max(0.0, dot(n, L)));
  vec3 rim = mix(P, A, fres) * (fres * 1.45 + spec * 0.95);
  vec3 line = A * contour * 0.45;
  vec3 rgb = (dark + rim + line) * (0.75 + uPrimaryPulse.w * 0.35);
  fragColor = vec4(rgb * weight, clamp(0.88 * weight, 0.0, 1.0));
}
```

### 12.7 波紋

```glsl
in vec2 vUv; out vec4 fragColor;
uniform vec4 uRipples[8];          // xy: origin(NDC), z: age(0..1, <0 で非アクティブ), w: intensity
uniform vec4 uColorAspect;         // xyz: color, w: aspect
void main() {
  vec2 ndc = vec2(vUv.x * 2.0 - 1.0, 1.0 - vUv.y * 2.0);
  float aspect = uColorAspect.w; vec3 base = uColorAspect.xyz;
  float total = 0.0;
  for (int i = 0; i < 8; ++i) {
    float age = uRipples[i].z;
    if (age < 0.0 || age >= 1.0) continue;
    vec2 o = uRipples[i].xy; float inten = uRipples[i].w;
    vec2 delta = vec2((ndc.x - o.x) * aspect, ndc.y - o.y);
    float dist = length(delta);
    float ease = pow(age, 0.72);
    float fade = pow(1.0 - age, 1.6) * inten;
    float r1 = 0.025 + ease * 0.58;
    float ring1 = smoothstep(0.0042, 0.0008, abs(dist - r1));
    float r2 = 0.015 + ease * 0.36;
    float ring2 = smoothstep(0.0032, 0.0006, abs(dist - r2)) * smoothstep(0.55, 0.95, inten) * 0.65;
    float crossFade = max(0.0, 1.0 - age * 4.2) * inten;
    float cH = smoothstep(0.0025, 0.0005, abs(delta.y)) * step(abs(delta.x), 0.028);
    float cV = smoothstep(0.0025, 0.0005, abs(delta.x)) * step(abs(delta.y), 0.028);
    total += (ring1 + ring2) * fade + max(cH, cV) * crossFade * 0.75;
  }
  if (total < 0.002) discard;
  vec3 rgb = mix(base, vec3(1.0), clamp(total * 0.45, 0.0, 0.75)) * (total * 1.15);
  fragColor = vec4(rgb, clamp(total, 0.0, 1.0));
}
```

### 12.8 Bloom（横）・Bloom（縦）

```glsl
// 横: 入力 = シーン。texel = (1 / シーンの幅, 0)。出力先 = Bloom A（サイズが小さい）
uniform sampler2D uTex; uniform vec2 uTexel;
in vec2 vUv; out vec4 fragColor;
const float W[5] = float[5](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
void main() {
  vec3 sum = vec3(0.0);
  for (int i = -4; i <= 4; ++i) {
    vec3 c = S(uTex, vUv + uTexel * float(i) * 1.5).rgb;
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    sum += c * smoothstep(0.65, 1.35, luma) * W[abs(i)];
  }
  fragColor = vec4(sum, 1.0);
}
// 縦: 入力 = Bloom A。uTexel = (0, 1 / Bloom A の高さ)。出力先 = Bloom B。輝度の抽出なし
//   sum += S(uTex, vUv + uTexel * float(i) * 1.5).rgb * W[abs(i)];
```

横パスは、シーン（大きい）を、Bloom A（小さい）へ書く。縮小時の折り返しは、元の実装と同じ。

### 12.9 合成

```glsl
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uScene, uBloom;
uniform float uBloomIntensity, uChroma, uFlashAmount, uBug, uTime, uPulse;

vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec2 uv = vUv;
  if (uBug > 0.01) {                                 // アノマリー: 水平スライスのズレ
    float band = floor(uv.y * 28.0);
    float trig = step(0.84, fract(sin(band * 91.7 + floor(uTime * 10.0) * 17.3) * 43758.5453));
    float shift = (fract(sin(band * 12.9 + uTime) * 12345.6) - 0.5) * 0.065 * uBug * trig * (0.4 + uPulse);
    uv.x = clamp(uv.x + shift, 0.0, 1.0);
  }
  vec2 off = (uv - 0.5) * uChroma;
  vec3 scene = vec3(S(uScene, uv + off).r, S(uScene, uv).g, S(uScene, uv - off).b);
  vec3 bloom = S(uBloom, uv).rgb;
  vec3 hdr = scene + bloom * uBloomIntensity + vec3(uFlashAmount * 0.45);
  vec3 mapped = aces(hdr);
  if (uBug > 0.01) {                                 // 走査線とコントラスト
    float scan = 0.86 + 0.14 * sin(uv.y * 420.0 + uTime * 14.0);
    mapped *= mix(1.0, scan, uBug);
    mapped = pow(max(mapped, 0.0), vec3(1.0 - uBug * 0.14));
  }
  float dist = length(vUv - 0.5);
  mapped *= (0.78 + 0.22 * smoothstep(0.98, 0.35, dist));
  fragColor = vec4(mapped, 1.0);
}
```

---

## 13. 音声（Web Audio / AudioWorklet）

### 13.1 構成

```
メインスレッド（60fps）: core の状態 → AudioControls を作り、port.postMessage で Worklet へ送る
AudioWorklet（128 フレームごと）: 最新の AudioControls を使い、AmbientSynthEngine.render() で L/R を埋める
```

iOS 版は、映像側が 60fps で共有状態を更新し、音声スレッドが各バッファの先頭で読む。Web 版も同じ方式。**バッファごとの定数**（ディレイ長、減衰係数など）は、バッファの先頭で 1 回だけ計算する（元の実装のまま）。

### 13.2 `AudioControls` の作り方（毎フレーム）

```ts
function audioDNA(d: WorldDNA): AudioDNA {
  return { dominantState: d.dominantState, isAnomaly: d.isAnomaly, scaleMode: d.scaleMode,
           euclideanPulses: d.euclideanPulses, euclideanRotation: d.euclideanRotation, tempoMultiplier: d.tempoMultiplier,
           rootSemitoneOffset: d.rootSemitoneOffset, echoBeatRatio: d.echoBeatRatio, echoDepth: d.echoDepth };
}
const controls: AudioControls = {
  pulsePhase: core.pulsePhase, pulseEnvelope: core.pulseEnvelope, basePulseHz: context.basePulseHz,
  interferenceLevel: core.interferenceLevel, accumulatedEnergy: core.accumulatedEnergy, dayPhase: context.dayPhase,
  touchX: core.smoothedTouch[0], touchY: core.smoothedTouch[1], touchActive: touch.active,
  beatCount: core.beatCount, subBeatCount: core.subBeatCount, resonanceCount: core.resonanceCount,
  resonanceIntensity: core.lastResonanceIntensity,
  dna: audioDNA(core.dna), evolutionCount: core.evolutionCount, criticalTension: core.criticalTension, muted,
  motionChase, motionChasePan,                         // 11.2、11.8（前のフレームの値）
  linkNoteCount, linkNoteDegree, linkNotePan,          // 11.7（前のフレームの値）
};
audioNode.port.postMessage({ type: 'controls', controls });
```

- `touchX / touchY` は、タッチ位置そのものではなく、**平滑化済み**（`smoothedTouch`）。
- カウンター（`beatCount`、`linkNoteCount` など）は、前回との差で音を鳴らす合図になる。`number`（2^53 まで）で十分。
- iOS 版は、音声へ送る値を、カメラの更新（`motionChase`）と接続線の検出（`linkNote*`）の**前**に組み立てる。そのため、この 2 つは前のフレームの値になる。Web 版も同じ順序にする（2.1 節）。

### 13.3 合成エンジン（検証済みのコード）

下のコードは、iOS 版（v1.0.1）の `AmbientSynthEngine` と `AnalogDSP` を、そのまま移植したもの。**16 章のとおり、Swift 版と同じ出力になることを確認済み。** 構造と定数は変えないこと。

v1.0.0 からの変更: 通常時のアルペジオは、ユークリッドリズムではなく、接続線がつながった合図（`linkNoteCount`）で鳴る。アノマリー時のマイクロクリックは、今までどおりユークリッドリズムで刻む。被写体の引き戻し（`motionChase`）で、パッドの音程・定位・フィルターと、エコーが変わる。

状態の番号は、`0` 細胞、`1` 環状、`2` 紐、`3` 固体、`4` 液体。

```ts
export interface AudioDNA {
  dominantState: number; isAnomaly: boolean; scaleMode: number;
  euclideanPulses: number; euclideanRotation: number; tempoMultiplier: number; rootSemitoneOffset: number;
  echoBeatRatio: number; echoDepth: number;
}
export interface AudioControls {
  pulsePhase: number; pulseEnvelope: number; basePulseHz: number; interferenceLevel: number; accumulatedEnergy: number;
  dayPhase: number; touchX: number; touchY: number; touchActive: boolean;
  beatCount: number; subBeatCount: number; resonanceCount: number; resonanceIntensity: number;
  dna: AudioDNA; evolutionCount: number; criticalTension: number; muted: boolean;
  motionChase: number; motionChasePan: number;
  linkNoteCount: number; linkNoteDegree: number; linkNotePan: number;
}

const TWO_PI = 2 * Math.PI;

class PolyBLEP {
  phase: number;
  constructor(phase = 0) { this.phase = phase; }
  private advance(f: number, sr: number) {
    this.phase += f / sr;
    if (this.phase >= 1) this.phase -= Math.floor(this.phase);
    if (this.phase < 0) this.phase += 1;
  }
  private blep(t: number, dt: number) {
    if (dt <= 0) return 0;
    if (t < dt) { const x = t / dt; return x + x - x * x - 1; }
    if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1; }
    return 0;
  }
  sine(f: number, sr: number) { const o = Math.sin(this.phase * TWO_PI); this.advance(f, sr); return o; }
  saw(f: number, sr: number) {
    const dt = f / sr; const v = 2 * this.phase - 1 - this.blep(this.phase, dt); this.advance(f, sr); return v;
  }
  pulse(f: number, pw: number, sr: number) {
    const dt = f / sr; const w = Math.min(Math.max(pw, 0.08), 0.92);
    let v = (this.phase < w ? 1 : -1) + this.blep(this.phase, dt);
    let sh = this.phase - w; if (sh < 0) sh += 1;
    v -= this.blep(sh, dt); this.advance(f, sr); return v;
  }
  softTriangle(f: number, sr: number) {
    const tri = 1 - 4 * Math.abs(this.phase - 0.5), sine = Math.sin(this.phase * TWO_PI);
    this.advance(f, sr); return tri * 0.65 + sine * 0.35;
  }
}

class Ladder {
  s1 = 0; s2 = 0; s3 = 0; s4 = 0;
  reset() { this.s1 = this.s2 = this.s3 = this.s4 = 0; }
  process(input: number, cutoffHz: number, resonance: number, sr: number) {
    const c = Math.min(Math.max(cutoffHz, 60), sr * 0.42), r = Math.min(Math.max(resonance, 0), 0.78);
    const g = Math.min(0.85, Math.tan(Math.PI * c / (sr * 2))), k = r * 3.2;
    this.step(input, g, k);
    return this.step(input, g, k);
  }
  private step(input: number, g: number, k: number) {
    const u = Math.tanh(input - k * this.s4), a = g / (1 + g);
    const v1 = (u - this.s1) * a, y1 = v1 + this.s1; this.s1 = y1 + v1;
    const v2 = (y1 - this.s2) * a, y2 = v2 + this.s2; this.s2 = y2 + v2;
    const v3 = (y2 - this.s3) * a, y3 = v3 + this.s3; this.s3 = y3 + v3;
    const v4 = (y3 - this.s4) * a, y4 = v4 + this.s4; this.s4 = y4 + v4;
    return y4;
  }
}

class PingPongEcho {
  bl: Float64Array; br: Float64Array; w = 0; dl = 0; dr = 0;
  constructor(max: number) { const n = Math.max(64, max); this.bl = new Float64Array(n); this.br = new Float64Array(n); }
  reset() { this.bl.fill(0); this.br.fill(0); this.w = 0; this.dl = 0; this.dr = 0; }
  process(l: number, r: number, delay: number, feedback: number, mix: number): [number, number] {
    const size = this.bl.length, d = Math.min(Math.max(delay, 32), size - 1), ri = (this.w - d + size) % size;
    this.dl += (this.bl[ri] - this.dl) * 0.35; this.dr += (this.br[ri] - this.dr) * 0.35;
    const fb = Math.min(Math.max(feedback, 0), 0.72);
    this.bl[this.w] = l + this.dr * fb; this.br[this.w] = r + this.dl * fb;
    if (++this.w >= size) this.w = 0;
    const wet = Math.min(Math.max(mix, 0), 0.65);
    return [l + this.dl * wet, r + this.dr * wet];
  }
}

class SoftLimiter {
  env = 0;
  reset() { this.env = 0; }
  process(l: number, r: number): [number, number] {
    const peak = Math.max(Math.abs(l), Math.abs(r));
    this.env += (peak - this.env) * (peak > this.env ? 0.15 : 0.0008);
    const gain = this.env > 0.85 ? 0.85 / this.env : 1;
    return [Math.fround(Math.tanh(l * gain)), Math.fround(Math.tanh(r * gain))];
  }
}

const MODE_SCALES = [
  [1.0, 1.125, 1.5, 1.6667, 2.0, 2.25],
  [1.0, 1.125, 1.25, 1.406, 1.5, 1.875, 2.0],
  [1.0, 1.2, 1.3333, 1.5, 1.8, 2.0, 2.4],
  [1.0, 1.5, 2.0, 2.25, 3.0, 4.0],
  [1.0, 1.0667, 1.3333, 1.5, 1.6, 2.0],
];
const ANOMALY_RATIOS = [1.0, 1.25, 1.5, 2.0, 2.5, 3.0, 4.0];
// 状態の番号: 0 細胞, 1 環状, 2 紐, 3 固体, 4 液体
const CELL = 0, RING = 1, FIL = 2, SOLID = 3, LIQ = 4;

export class AmbientSynthEngine {
  private sr: number;
  private subPhase = 0; private subEnv = 0; private clickEnv = 0;
  private noiseHi = 0xC2301234; private noiseLo = 0x56789ABC;           // xorshift64 の状態（上位・下位 32 ビット）
  private padA = [new PolyBLEP(0.0), new PolyBLEP(0.33), new PolyBLEP(0.67)];
  private padB = [new PolyBLEP(0.17), new PolyBLEP(0.51), new PolyBLEP(0.83)];
  private chord = [1.0, 1.5, 2.25];
  private padFL = new Ladder(); private padFR = new Ladder();
  private liquidLfo = 0; private solidPluck = 0;
  private pingPhase = 0; private pingPhase2 = 0; private pingMod = 0; private pingEnv = 0; private pingFreq = 440; private pingPan = 0;
  private pingFilter = new Ladder();
  private arpPhase = 0; private arpEnv = 0; private arpFreq = 330; private arpPan = 0;
  private anSub = 0; private anTone = 0; private anToneFreq = 220; private anToneTarget = 220; private anToneEnv = 0;
  private anClick = 0; private anPan = 0;
  private riserPhase = 0; private impactPhase = 0; private impactEnv = 0;
  private echo: PingPongEcho; private limiter = new SoftLimiter();
  private sInter = 0; private sEnergy = 0; private sTension = 0; private sTouchX = 0; private sTouchY = 0; private sPulse = 0;
  private sChase = 0; private sChasePan = 0;
  private lastBeat = 0; private lastSub = 0; private lastRes = 0; private lastEvo = 0; private lastLink = 0; private inited = false;

  constructor(sampleRate: number) { this.sr = sampleRate; this.echo = new PingPongEcho(Math.floor(sampleRate * 1.4)); }

  reset() {
    this.subPhase = 0; this.subEnv = 0; this.clickEnv = 0;
    this.padFL.reset(); this.padFR.reset();
    this.pingPhase = 0; this.pingMod = 0; this.pingEnv = 0;
    this.arpPhase = 0; this.arpEnv = 0;
    this.anSub = 0; this.anTone = 0; this.anToneEnv = 0; this.anClick = 0;
    this.riserPhase = 0; this.impactPhase = 0; this.impactEnv = 0;
    this.echo.reset(); this.limiter.reset(); this.inited = false;
  }

  private noise(): number {                                          // xorshift64: x ^= x<<13; x ^= x>>7; x ^= x<<17
    let hi = this.noiseHi, lo = this.noiseLo, th: number, tl: number;
    th = ((hi << 13) | (lo >>> 19)) >>> 0; tl = (lo << 13) >>> 0; hi = (hi ^ th) >>> 0; lo = (lo ^ tl) >>> 0;
    tl = ((lo >>> 7) | (hi << 25)) >>> 0; th = hi >>> 7; hi = (hi ^ th) >>> 0; lo = (lo ^ tl) >>> 0;
    th = ((hi << 17) | (lo >>> 15)) >>> 0; tl = (lo << 17) >>> 0; hi = (hi ^ th) >>> 0; lo = (lo ^ tl) >>> 0;
    this.noiseHi = hi; this.noiseLo = lo;
    return lo / 2147483647 - 1;
  }

  private rootFrequency(dna: AudioDNA, dayPhase: number) {
    const daylight = (0.5 - 0.5 * Math.cos(dayPhase * TWO_PI)) * 1.5;
    return 65.40639 * Math.pow(2, (dna.rootSemitoneOffset + daylight) / 12);
  }

  render(left: Float32Array, right: Float32Array | null, c: AudioControls) {
    const n = left.length;
    if (n === 0) return;
    if (c.muted) { left.fill(0); right?.fill(0); return; }
    const sr = this.sr;

    if (!this.inited) {
      this.lastBeat = c.beatCount; this.lastSub = c.subBeatCount; this.lastRes = c.resonanceCount; this.lastEvo = c.evolutionCount;
      this.lastLink = c.linkNoteCount;
      this.inited = true;
    }
    const dna = c.dna, state = dna.dominantState, anomaly = dna.isAnomaly;
    const scale = MODE_SCALES[Math.abs(dna.scaleMode) % MODE_SCALES.length];
    const baseHz = this.rootFrequency(dna, c.dayPhase);

    if (c.evolutionCount !== this.lastEvo) {
      this.lastEvo = c.evolutionCount;
      this.impactEnv = 1; this.subEnv = 1; this.anToneEnv = 0;
      this.pingFreq = baseHz * 4 * scale[Math.min(3, scale.length - 1)];
      this.pingPan = 0; this.pingEnv = 1;
    }
    if (c.beatCount !== this.lastBeat) {
      this.lastBeat = c.beatCount;
      this.subEnv = 1; this.solidPluck = 1;
      this.clickEnv = (state === SOLID || anomaly) ? 0.50 : 0.22;
    }

    const normY = Math.min(Math.max((c.touchY + 1) * 0.5, 0), 0.999);
    this.anToneTarget = baseHz * 2 * ANOMALY_RATIOS[Math.floor(normY * ANOMALY_RATIOS.length)];
    if (anomaly && c.touchActive) this.anPan = Math.min(Math.max(c.touchX, -0.85), 0.85);

    // アノマリー時は、ユークリッドリズムでマイクロクリックを刻む
    if (c.subBeatCount !== this.lastSub) {
      this.lastSub = c.subBeatCount;
      const step = (c.subBeatCount + dna.euclideanRotation) % 16;
      const pulses = Math.min(Math.max(dna.euclideanPulses, 2), 13);
      if (anomaly && (step * pulses) % 16 < pulses) {
        this.anClick = 0.75 + c.interferenceLevel * 0.25;
        this.anPan = Math.sin(c.subBeatCount * 1.7) * 0.82;
      }
    }

    // 通常時のアルペジオは、接続線が新しくつながった瞬間に鳴らす（11.7）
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
      scale[(chordStep + 4) % scale.length],
    ];
    const delaySamples = Math.trunc(sr / Math.max(c.basePulseHz * dna.tempoMultiplier, 0.5) * dna.echoBeatRatio);

    const smoothCoeff = 1 - Math.exp(-1 / (sr * 0.025));
    const glideSec = state === FIL ? 1.10 : state === LIQ ? 0.75 : state === SOLID ? 0.04 : 0.35;
    const glideCoeff = 1 - Math.exp(-1 / (sr * glideSec));
    const subDecay = Math.exp(-1 / (sr * (state === LIQ ? 0.42 : 0.28)));
    const clickDecay = Math.exp(-1 / (sr * 0.010));
    const pluckDecay = Math.exp(-1 / (sr * 0.14));
    const pingSec = [0.34, 1.15, 0.78, 0.13, 0.58][state];
    const pingDecay = Math.exp(-1 / (sr * pingSec));
    const arpDecay = Math.exp(-1 / (sr * (state === SOLID ? 0.08 : 0.18)));
    const impactDecay = Math.exp(-1 / (sr * 0.65));
    const detune = state === FIL ? 1.0065 : state === RING ? 1.0012 : 1.0030;
    const stateRes = state === LIQ ? 0.36 : state === SOLID ? 0.28 : 0.18;
    const toneDecay = c.touchActive ? Math.exp(-1 / (sr * 0.85)) : Math.exp(-1 / (sr * 0.18));
    const toneGlide = 1 - Math.exp(-1 / (sr * 0.025));
    const padGain = anomaly ? 0.14 : 0.22;
    const echoFbBase = (state === RING || state === LIQ) ? 0.50 : dna.echoDepth + 0.10;
    const echoMixBase = state === RING ? 0.45 : dna.echoDepth;

    for (let i = 0; i < n; i++) {
      this.sInter += (c.interferenceLevel - this.sInter) * smoothCoeff;
      this.sEnergy += (c.accumulatedEnergy - this.sEnergy) * smoothCoeff;
      this.sTension += (c.criticalTension - this.sTension) * smoothCoeff;
      this.sTouchX += (c.touchX - this.sTouchX) * smoothCoeff;
      this.sTouchY += (c.touchY - this.sTouchY) * smoothCoeff;
      this.sPulse += (c.pulseEnvelope - this.sPulse) * smoothCoeff;
      this.sChase += (c.motionChase - this.sChase) * smoothCoeff;
      this.sChasePan += (c.motionChasePan - this.sChasePan) * smoothCoeff;
      const chaseBend = 1 - this.sChase * 0.03;          // 引き戻される間、テープが伸びるように音程が下がる
      for (let v = 0; v < 3; v++) this.chord[v] += (target[v] - this.chord[v]) * glideCoeff;

      // 1. 胎動サブパルス
      const subFreq = (state === LIQ ? 36 : 44) + this.subEnv * 28;
      const subSample = Math.sin(this.subPhase * TWO_PI) * this.subEnv * (anomaly ? 0.30 : 0.36);
      this.subPhase += subFreq / sr; if (this.subPhase >= 1) this.subPhase -= 1;
      this.subEnv *= subDecay;
      const clickSample = this.noise() * this.clickEnv * (state === SOLID ? 0.055 : 0.032);
      this.clickEnv *= clickDecay;
      this.solidPluck *= pluckDecay;

      // 2. パッド（3 和音）
      let padL = 0, padR = 0;
      this.liquidLfo += 0.42 / sr; if (this.liquidLfo >= 1) this.liquidLfo -= 1;
      const lfo = 0.5 + 0.5 * Math.sin(this.liquidLfo * TWO_PI);
      const pwm = 0.5 + (state === FIL ? 0.28 : 0.16) * Math.sin(c.pulsePhase * TWO_PI);
      for (let v = 0; v < 3; v++) {
        const f = baseHz * this.chord[v] * chaseBend, A = this.padA[v], B = this.padB[v];
        let mix: number;
        switch (state) {
          case CELL: mix = A.sine(f, sr) * 0.65 + B.softTriangle(f * detune, sr) * 0.35; break;
          case RING: mix = A.sine(f, sr) * 0.55 + B.sine(f * 3 * detune, sr) * 0.28; break;
          case FIL:  mix = A.softTriangle(f, sr) * 0.50 + B.pulse(f * detune, pwm, sr) * 0.45; break;
          case SOLID: {
            const saw = A.saw(f, sr) * 0.65 + B.pulse(f * 0.5, 0.35, sr) * 0.30;
            mix = saw * (0.28 + this.solidPluck * 0.72); break;
          }
          default:   mix = A.sine(f * 0.5, sr) * 0.55 + B.softTriangle(f * detune, sr) * 0.40; break;
        }
        const pan = (v - 1) * 0.44 + this.sTouchX * 0.25 + this.sChasePan * 0.35;
        padL += mix * Math.sqrt(Math.max(0, 0.5 * (1 - pan)));
        padR += mix * Math.sqrt(Math.max(0, 0.5 * (1 + pan)));
      }
      padL *= padGain; padR *= padGain;

      const stateCutoff = state === CELL ? 360 : state === RING ? 520 : state === FIL ? 440
                        : state === SOLID ? 190 + this.solidPluck * 1450 : 180 + lfo * 420;
      const cutoffBase = anomaly ? 180 : stateCutoff;
      const cutoff = cutoffBase + this.sPulse * (anomaly ? 120 : 280) + this.sInter * (anomaly ? 280 : 950)
                   + this.sTension * 1200 + Math.max(0, this.sTouchY) * (anomaly ? 140 : 380) + this.sChase * 1600;
      const res = stateRes + this.sTension * 0.22 + this.sInter * 0.16;
      padL = this.padFL.process(padL, cutoff, res, sr);
      padR = this.padFR.process(padR, cutoff * 1.03, res, sr);

      // 3. アノマリー専用
      let anL = 0, anR = 0;
      if (anomaly) {
        const droneHz = Math.max(40, baseHz * 0.75);
        const drone = Math.sin(this.anSub * TWO_PI) * (0.18 + this.sPulse * 0.08);
        this.anSub += droneHz / sr; if (this.anSub >= 1) this.anSub -= 1;
        this.anToneFreq += (this.anToneTarget - this.anToneFreq) * toneGlide;
        const tone = Math.sin(this.anTone * TWO_PI) * this.anToneEnv * 0.22;
        this.anTone += this.anToneFreq / sr; if (this.anTone >= 1) this.anTone -= 1;
        this.anToneEnv *= toneDecay;
        const micro = Math.sin(this.anTone * 8 * Math.PI) * this.anClick * 0.14;
        this.anClick *= Math.exp(-1 / (sr * 0.003));
        const pl = Math.sqrt(Math.max(0, 0.5 * (1 - this.anPan))), pr = Math.sqrt(Math.max(0, 0.5 * (1 + this.anPan)));
        anL = drone + (tone + micro) * pl; anR = drone + (tone + micro) * pr;
      }

      // 4. アルペジオ（接続線の合図で鳴る）
      let arpL = 0, arpR = 0;
      if (this.arpEnv > 0.0005) {
        const s = Math.sin(this.arpPhase * TWO_PI) * this.arpEnv * 0.12;
        this.arpPhase += this.arpFreq / sr; if (this.arpPhase >= 1) this.arpPhase -= 1;
        this.arpEnv *= arpDecay;
        arpL = s * Math.sqrt(Math.max(0, 0.5 * (1 - this.arpPan))); arpR = s * Math.sqrt(Math.max(0, 0.5 * (1 + this.arpPan)));
      }

      // 5. タップ共鳴インストゥルメント
      let pL = 0, pR = 0;
      if (this.pingEnv > 0.0005) {
        let sig: number; const e = this.pingEnv;
        switch (state) {
          case CELL: {
            const f = this.pingFreq * (1 + (1 - e) * 0.06);
            const mod = Math.sin(this.pingMod * TWO_PI) * 0.35 * e;
            sig = Math.sin(this.pingPhase * TWO_PI + mod) * e * 0.24;
            this.pingPhase += f / sr; this.pingMod += (f * 2) / sr; break;
          }
          case RING: {
            const mod = Math.sin(this.pingMod * TWO_PI) * (1.35 * e * e);
            const bell = Math.sin(this.pingPhase * TWO_PI + mod) * 0.75 + Math.sin(this.pingPhase2 * TWO_PI) * 0.25;
            sig = bell * e * 0.22;
            this.pingPhase += this.pingFreq / sr; this.pingPhase2 += (this.pingFreq * 2.003) / sr; this.pingMod += (this.pingFreq * 2.756) / sr; break;
          }
          case FIL: {
            const vib = 1 + Math.sin(this.liquidLfo * 12 * Math.PI) * 0.008;
            const f = this.pingFreq * 0.5 * vib;
            const raw = ((2 * this.pingPhase - 1) + (2 * this.pingPhase2 - 1)) * 0.5 * e * 0.28;
            sig = this.pingFilter.process(raw, 380 + e * 1900, 0.22, sr);
            this.pingPhase += f / sr; this.pingPhase2 += (f * 1.007) / sr; break;
          }
          case SOLID: {
            const f = this.pingFreq * 0.5;
            const click = this.noise() * Math.pow(e, 4) * 0.35;
            const body = (Math.sin(this.pingPhase * TWO_PI) * 0.65 + (this.pingPhase < 0.3 ? 0.35 : -0.35)) * e;
            sig = this.pingFilter.process((body + click) * 0.34, 260 + Math.pow(e, 2) * 2800, 0.35, sr);
            this.pingPhase += f / sr; break;
          }
          default: {
            const drop = this.pingFreq * 0.5 * (0.72 + 0.52 * (1 - e));
            const raw = (Math.sin(this.pingPhase * TWO_PI) * 0.55 + (1 - 4 * Math.abs(this.pingPhase2 - 0.5)) * 0.45) * e * 0.32;
            const wah = 220 + Math.sin((1 - e) * Math.PI) * 1800;
            sig = this.pingFilter.process(raw, wah, 0.56, sr);
            this.pingPhase += drop / sr; this.pingPhase2 += (drop * 1.5) / sr;
          }
        }
        if (this.pingPhase >= 1) this.pingPhase -= Math.floor(this.pingPhase);
        if (this.pingPhase2 >= 1) this.pingPhase2 -= Math.floor(this.pingPhase2);
        if (this.pingMod >= 1) this.pingMod -= Math.floor(this.pingMod);
        this.pingEnv *= pingDecay;
        pL = sig * Math.sqrt(Math.max(0, 0.5 * (1 - this.pingPan))); pR = sig * Math.sqrt(Math.max(0, 0.5 * (1 + this.pingPan)));
      }

      // 6. 臨界予兆ライザー と 進化インパクト
      let riser = 0;
      if (this.sTension > 0.02) {
        const rf = baseHz * 2 * Math.pow(2, this.sTension * 2);
        riser = Math.sin(this.riserPhase * TWO_PI) * this.sTension * 0.15;
        this.riserPhase += rf / sr; if (this.riserPhase >= 1) this.riserPhase -= 1;
      }
      let impact = 0;
      if (this.impactEnv > 0.001) {
        impact = Math.sin(this.impactPhase * TWO_PI) * this.impactEnv * 0.42;
        this.impactPhase += (36 + this.impactEnv * 95) / sr; if (this.impactPhase >= 1) this.impactPhase -= 1;
        this.impactEnv *= impactDecay;
      }

      // 7. エコーとリミッター
      const echoFb = Math.min(0.70, echoFbBase + this.sEnergy * 0.12 + this.sChase * 0.12);
      const echoMix = Math.min(0.58, echoMixBase + this.sEnergy * 0.10 + this.sChase * 0.18);
      const [wetL, wetR] = this.echo.process(
        padL + pL + arpL + clickSample + riser + anL * 0.45,
        padR + pR + arpR + clickSample + riser + anR * 0.45,
        delaySamples, echoFb, echoMix);
      const [oL, oR] = this.limiter.process(subSample + impact + anL * 0.70 + wetL, subSample + impact + anR * 0.70 + wetR);
      left[i] = oL; if (right) right[i] = oR;
    }
  }
}
```

### 13.4 Worklet と、メインスレッド側

```ts
// audio/worklet.ts（別ファイルとしてバンドルする）
import { AmbientSynthEngine, AudioControls } from './engine';
declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: any): void;
declare class AudioWorkletProcessor { port: MessagePort; }

class C23Processor extends AudioWorkletProcessor {
  engine = new AmbientSynthEngine(sampleRate);       // 44100 または 48000
  controls: AudioControls | null = null;
  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent) => {
      if (e.data.type === 'controls') this.controls = e.data.controls;
      else if (e.data.type === 'reset') this.engine.reset();
    };
  }
  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    const out = outputs[0];
    if (this.controls) this.engine.render(out[0], out[1] ?? null, this.controls);
    return true;
  }
}
registerProcessor('c23-synth', C23Processor);
```

```ts
// audio/host.ts
export async function startAudio(workletUrl: URL) {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  await ctx.audioWorklet.addModule(workletUrl);
  const node = new AudioWorkletNode(ctx, 'c23-synth', { numberOfInputs: 0, outputChannelCount: [2] });
  node.connect(ctx.destination);
  await ctx.resume();                    // ユーザー操作（タップ）の中で呼ぶ
  return { ctx, node };
}
```

- `document.visibilitychange` で、非表示になったら `ctx.suspend()`、戻ったら `ctx.resume()` と `node.port.postMessage({type: 'reset'})`。
- iOS Safari は、サイレントスイッチ（マナーモード）の影響で音が出ないことがある。`<audio>` 要素を無音で再生する回避策が知られている（任意）。
- 元のアプリは、起動画面ではミュートで待機し、本編に入ると鳴る。v1.0.1 は、起動画面の `[ ENTER SPACE ]` の下に `AUDIO:ON // TAP TO MUTE` を出し、入る前に切り替えられる。Web 版も、START の近くに同じ切り替えを置く（15 章）。

---

## 14. アプリのループと状態の受け渡し

`requestAnimationFrame` のコールバックの中身（2.1 節を詳しくしたもの）:

```ts
function frame(nowMs: number) {
  const now = nowMs / 1000;
  const dt = lastNow === null ? 1 / 60 : now - lastNow; lastNow = now;

  const motion = motionSensor.sample(rotationOf(screen.orientation?.angle ?? 0));
  const unix = Date.now() / 1000;
  const context = makeContext(unix, { batteryLevel: 0.5, screenBrightness: 0.5, headingRadians: motion.headingRadians });
  const events = core.step(dt, context, touch, motion);
  if (events.didEvolveWorld) saveWorld(context.unixTime);       // 7.7
  soundSync.update(dt, core.beatCount, core.dna);                // 11.6

  const budget = governor.update(dt, { gpuTimeMs: 0, frameDtMs: dt * 1000, thermal: 0 }, events.didEvolveWorld);
  if (budget.didCull) spawnRipple([0, 0], 0.55);
  updateTapRipples(dt, events);

  postAudioControls(core, context, touch, muted);                 // motionChase と linkNote* は前のフレームの値
  const camera = updateCamera(dt, aspect, motion);                // motionChase を更新（11.2）
  updateLinkEvents(dt, camera, budget.activeModuleCount);         // 11.7
  const instances = buildModuleInstances(anchor); recordHistory(instances);
  const synapseCount = updateSynapseLines(anchor, budget.activeModuleCount, budget.maxSynapseSegments);
  updateSmoothColors(dt);
  drawScene(camera, budget, synapseCount);        // 11.5 のパス 1〜4
  requestAnimationFrame(frame);
}
```

- `dt` は、`step` の中で 0〜0.1 秒に制限される。タブが非表示から戻った直後の巨大な `dt` は、これで吸収される（ガバナーも同様）。
- 非表示（`visibilitychange`）では、ループを止め、世界を保存する。再開時は `lastNow = null` にし、止まっていた時間を `core.advance` で進める（7.7）。
- `webglcontextlost` / `webglcontextrestored` で、バッファとテクスチャを作り直す。

---

## 15. 最小 UI

元のアプリは、起動画面（ANSI ロゴ、5 枚のチュートリアル）とコマンドメニューを持つ。Web 版の最小構成は次のとおり。忠実な再現は、`TerminalUIView.swift` と `C23App.swift` を読んで追加する。

- 背景は黒、文字は等幅（`Menlo, ui-monospace, SFMono-Regular, monospace`）、主色 `#38FF70`、補助色 `#2EE0F5`、アノマリーの赤 `#FF3847`。
- 起動画面: ANSI ロゴ（下記）と、「TAP TO START」。押したら、1) `requestMotionPermission()`、2) `startAudio()`、3) 本編へ。
  - START の下に `AUDIO:ON // TAP TO MUTE`（ミュート中は `AUDIO:OFF // TAP TO UNMUTE`）を置き、入る前に音を切り替えられるようにする（v1.0.1）。
  - 前の世界を引き継いだときは、ロゴの上に `> WORLD RESUMED` または `> n GENERATIONS PASSED WHILE YOU WERE AWAY` を出す（7.7）。
- 本編: 全画面キャンバス（`touch-action: none`、`user-select: none`）。左上などに小さく、音のオン・オフと、状態の表示（`> GEN 0042 // DNA #XXXX // DOM+SEC`、アノマリーは ` // ANOMALY`、アルビノは ` // ALBINO`）を置く。
- `GEN` は `evolutionCount` を 4 桁でゼロ埋めしたもの（`String(n).padStart(4, '0')`）。
- iOS 版 v1.0.1 の実画面チュートリアル（タップ、ドラッグ、2 本指の左右・上・下）と放置ヒントは、この仕様書の範囲外。再現するなら `App/Sources/Tutorial.swift` と `Packages/C23Kit/Sources/C23Core/TutorialFlow.swift` を読む。
- DNA の表示は、`hex = (seed & 0xFFFFn).toString(16).toUpperCase().padStart(4, '0')`。状態の略称は、`CELL` `RING` `FILA` `SOLID` `LIQ`。

```
 ██████╗██████╗ ██████╗
██╔════╝╚════██╗╚════██╗
██║      █████╔╝ █████╔╝
██║     ██╔═══╝  ╚═══██╗
╚██████╗███████╗██████╔╝
 ╚═════╝╚══════╝╚═════╝
```

---

## 16. 検証（Swift 版の出力との比較）

この仕様書のコードは、下の正解データと照合して確認した。v1.0.0 は 2026-12-06、v1.0.1 は 2026-12-12（Node 22、`--experimental-strip-types`。この文書の `ts` ブロックをそのまま抜き出して実行）。

| 対象 | 結果 |
| --- | --- |
| SplitMix64 と `generateDNA`（5 つの種・条件） | **全項目が一致**（`Float` の下位ビットまで） |
| 時間コンテキスト、`AutonomousCore` の初期化と 120 フレーム | 拍・サブ拍・共鳴の回数は一致。進化メーター・干渉・蓄積エネルギーは **相対 1e-5 程度の差**（Web 版は `number`、iOS 版は `Float`）。モジュールの位置は **最大約 2e-3 の差**（iOS 版は時刻を `Float` に落とすため） |
| 固体の共鳴（8 分割）、世界の引き継ぎ（再開・経過世代・`advance`・保存値の往復） | **回数・発生フレーム・種・世代数が完全一致**（16.2） |
| `LinkEventTracker`（10 個の点が動く 300 フレーム） | **鳴らす接続とフレームが完全一致**（16.7） |
| `AmbientSynthEngine`（5 状態＋アノマリー、100 ブロック × 512 フレーム。接続線の音と引き戻しの効果を含む） | **RMS・ピーク・個別サンプルが小数 5〜6 桁まで一致** |
| GLSL シェーダー、描画の組み立て | ブラウザでの描画を確認。**iOS 版との厳密な比較と、実機の確認は未実施**（16.6 節） |

### 16.1 DNA（Swift の出力。`generateDNA(seed, previousDominant, forceAnomaly)`）

比較は、このとおりの値になること（`Float` は 7 桁）。

```
seed=1 prev=nil force=nil
 dom=0 sec=4 blend=0.1288718 anomaly=false bug=0 albino=false
 sym=5 scale=1.178045 wave=4.382986 syn=0.8196867 fx=0 dens=0.4284069
 ring=6,1.424349,1.736913,0.150715 fil=2,[4,4,2]
 solid=2,16312908901713405192 nuclei=2 liq=0.3988488,-0.003708035
 stretch=[0.8795291,0.693111,1.062416] twist=0.3634102 pri=[1,0.2205577,0.2310904] acc=[1,0.9377286,0.4514154]
 cam=3.596277,0.5019639,1.155851 tempo=1.0500885248184204 root=5.0 mode=3
 euc=7,6 echo=0.625,0.30145370960235596 acid=true,0.7190254330635071
seed=3 prev=0(Cellular) force=true
 dom=2 sec=1 blend=0.5180759 anomaly=true bug=0.6755033 albino=false
 sym=2 scale=1.123576 wave=1.859496 syn=1.45267 fx=1 dens=0.5928499
 ring=2,1.733358,1.77223,0.1138401 fil=3,[3,3,3]
 solid=0,10846560294973656877 nuclei=3 liq=0.9114201,0.1526802
 stretch=[1.147948,1.451125,0.8226309] twist=-0.6444117 pri=[0.95,0.97,1] acc=[1,0.14,0.22]
 cam=4.332283,0.7670972,1.396263 tempo=1.3539049625396729 root=5.0 mode=3
 euc=8,2 echo=0.625,0.41409820318222046 acid=true,0.6391502618789673
seed=2 prev=4(Liquid) force=nil
 dom=2 sec=3 blend=0.1023177 solid=1,889123970333042369 tempo=0.8049264550209045 root=-1 mode=2 euc=5,10
seed=13992783385139107448 (= 0xC2305A5A12345678) prev=nil force=nil
 dom=3 sec=0 blend=0.1358251 solid=3,6021523002365004426 tempo=0.9775675535202026 root=3 mode=0 euc=4,13
seed=16045690984503111693 (= 0xDEADBEEFCAFEF00D) prev=1(Ring) force=false
 dom=4 sec=3 albino=true pri=[0.92,0.95,1] acc=[1,1,1] tempo=0.9303309321403503 root=6 mode=2 euc=7,15
```

### 16.2 コア（固定の入力）

条件: `unixTime = 1_800_000_000`、タイムゾーン +9 時間（32400 秒）、環境は電池 0.5・明るさ 0.5・方位 0。`dt = 1/60` で 120 フレーム。フレーム 30 から 89 までタッチ（位置 (0.3, -0.2)、エネルギー 0.45、`impulseSequence = 1`）。

フレーム `f` の時刻は `unixTime + f / 60`。

```
ctx day=0.7083333 lunar=0.2491293 A=0.6486486 B=0.1509434 C=0.1265823 hz=0.9362347 entropy=13560971044863013968
init seed=9079930479905534504 dom=2 phase=0.3459866
frame 31:  beat=0 sub=2 res=0 meter=0.01006954 inter=0.04780781 energy=0.0005638 tap=0.7818419
frame 120: beat=2 sub=9 res=5 meter=0.03887853 inter=0.1395708 energy=0.3405134 tap=0.04815231
```

**固体の世界の再開と、共鳴の 8 分割**（v1.0.1）。同じ時刻と環境で、`new AutonomousCore(ctx, save)`。`save = {version: 1, seed: 13992783385139107448n, previousDominant: null, forcedAnomaly: null, generation: 7n, meter: 0.5, savedAt: unixTime}`。240 フレーム。`f % 37 === 0` のフレームで `impulseSequence` を 1 増やし、`f >= 37 && f % 37 < 4` のフレームだけタッチ（位置 (-0.4, 0.5)、エネルギー 0.45）。

```
init dom=3 gen=7 away=0 meter=0.5 phase=0.08550549
frame 240: beat=3 sub=14 res=7 meter=0.5820851 resFrames=[44, 77, 118, 151, 192, 224, 233]
```

`resFrames` は、`didResonate` が立ったフレーム。

**世界の引き継ぎ**（v1.0.1）。`core = new AutonomousCore(ctx(t))`、`core.triggerIrreversibleEvolution(ctx(t+1), zeroTouch, true)`、`core.triggerIrreversibleEvolution(ctx(t+2), zeroTouch, null)`、`save = core.makeSave(t+10)`:

```
save seed=15878547017943511599 prev=1 forced=nil gen=2 meter=0
再開（t+10）:            同じ DNA、gen=2、away=0
再開（t+10+3×180+30）:   away=3 gen=5 seed=11389903301496774043 dom=1 anomaly=false meter=0.1666667
再開（t+10+30 日）:       away=14400 seed=17254485761529275003 dom=1 meter=0
advance（新しい世界で 60 秒 → false、さらに 400 秒 → true）: gen=2 seed=18329273493325079698 meter=0.5555556
```

### 16.3 音声（固定の入力）

サンプルレート 48000。DNA は、種 1・10・7・3・17（物質状態が 0〜4 の通常個体）と、種 5・`previousDominant = 液体`・`forceAnomaly = true`。100 ブロック × 512 フレーム。ブロック `b` ごとの `AudioControls`（iOS 版で `Float` の項目は `F` で丸める）:

```ts
const F = Math.fround;
const touchActive = b >= 30 && b < 60;
const c = { pulsePhase: (b % 20) / 20, pulseEnvelope: F(Math.abs(Math.sin(b * 0.2))), basePulseHz: 0.9,
  interferenceLevel: touchActive ? F(0.5) : F(0.1), accumulatedEnergy: F(b / 150), dayPhase: 0.6,
  touchX: F(Math.sin(b * 0.1) * 0.6), touchY: F(Math.sin(b * 0.07)), touchActive,
  beatCount: Math.floor(b / 20), subBeatCount: Math.floor(b / 5), resonanceCount: (b >= 10 ? 1 : 0) + (b >= 55 ? 1 : 0),
  resonanceIntensity: F(0.7), dna, evolutionCount: b >= 80 ? 1 : 0, criticalTension: b < 60 ? 0 : F((b - 60) / 40), muted: false,
  // v1.0.1
  linkNoteCount: b >= 5 ? Math.floor((b - 5) / 7) + 1 : 0, linkNoteDegree: b % 5, linkNotePan: F(Math.sin(b * 0.3) * 0.9),
  motionChase: (b >= 40 && b < 70) ? F(0.6) : 0, motionChasePan: F(0.5) };
```

ブロック 15 のサンプル（左）、全体のピーク、10 ブロックごとの RMS（左/右）:

```
seed=1  (細胞)      [s0=0.142867 s100=-0.029163 s511=0.143850]  peak=0.74633
  rms=0.09309/0.11430 0.11102/0.16316 0.22794/0.24442 0.17022/0.17912 0.21722/0.21914 0.18157/0.16913 0.24533/0.23462 0.17505/0.17368 0.34080/0.34333 0.28782/0.29221
seed=10 (環状)      [s0=0.041567 s100=0.055873 s511=-0.031269]  peak=0.71167
  rms=0.06604/0.08254 0.08090/0.11901 0.21113/0.22484 0.17558/0.18390 0.23504/0.24029 0.14901/0.15473 0.22924/0.22368 0.15912/0.16445 0.33383/0.33603 0.29470/0.29836
seed=7  (紐)        [s0=-0.047161 s100=-0.100636 s511=-0.074005] peak=0.69442
  rms=0.07847/0.09746 0.06188/0.09288 0.21347/0.22070 0.16483/0.17598 0.21852/0.22511 0.17352/0.18160 0.22135/0.23022 0.17031/0.17706 0.33224/0.33232 0.28074/0.28235
seed=3  (固体)      [s0=-0.002131 s100=-0.060049 s511=-0.057141] peak=0.71129
  rms=0.01762/0.02804 0.06389/0.09037 0.21705/0.22039 0.15503/0.16054 0.19936/0.20548 0.16899/0.16301 0.24199/0.23410 0.15773/0.15886 0.33083/0.33166 0.27879/0.28329
seed=17 (液体)      [s0=0.057623 s100=-0.052469 s511=0.000087]  peak=0.65884
  rms=0.04926/0.06325 0.05415/0.07311 0.21192/0.22064 0.18423/0.19059 0.23106/0.23288 0.18055/0.18314 0.22929/0.22918 0.15843/0.15538 0.32740/0.32969 0.27674/0.27488
seed=5  (アノマリー) [s0=0.115698 s100=0.033684 s511=0.145230]  peak=0.68603
  rms=0.17863/0.17989 0.19392/0.21241 0.28834/0.29365 0.21577/0.21788 0.18141/0.18257 0.24528/0.23800 0.30665/0.30834 0.20762/0.20356 0.29887/0.29927 0.30983/0.30942
```

RMS は、10 ブロック = 5120 フレームごとに `sqrt(Σ(l²)/5120)` / `sqrt(Σ(r²)/5120)`（`l²` は `Float` で計算）。v1.0.0 の値とは異なる（アルペジオの鳴らし方と引き戻しの効果が変わったため）。

### 16.4 正解データの作り方（Swift 側）

本体のコア・音声は、単独の `swiftc` で、Xcode のプロジェクトなしにビルドできる（`simd` と `Foundation` だけに依存する）。

```sh
mkdir -p /tmp/golden/src && cd /tmp/golden
cp <C23>/Packages/C23Kit/Sources/C23Core/*.swift src/
# 音声を含めるときは、C23Audio の AmbientSynthEngine・AnalogDSP・AudioSharedState も置き、`import C23Core` の行を削除する
swiftc -O -o golden src/*.swift main.swift && ./golden
```

`main.swift` は、`WorldDNA.generate(seed:previousDominant:forceAnomaly:)`、`AutonomousCore(context:)`、`AutonomousCore(context:resuming:)`、`core.step(dt:context:touch:)`、`core.makeSave(at:)`、`core.advance(bySeconds:context:)`、`LinkEventTracker.update(dt:nodes:threshold:)`、`AmbientSynthEngine.render(left:right:controls:)` を、上の固定の入力で呼び、`print` する。タイムゾーンは `WorldTimeContext(unixTime:timeZoneOffsetSeconds: 32400, environment:)` で固定する（Web 側は `TZ=Asia/Tokyo` で実行）。

### 16.5 許容誤差

| 対象 | 許容 |
| --- | --- |
| DNA の全項目 | `Float` の値は、Swift の出力（7 桁）と一致。整数・真偽・`UInt64` は完全一致 |
| コアのカウンター（拍、サブ拍、共鳴、進化回数）、共鳴の発生フレーム | 完全一致 |
| 世界の引き継ぎ（種、世代数、経過世代）、接続線の検出（鳴らす接続とフレーム） | 完全一致 |
| 進化メーター、干渉、蓄積エネルギー | 相対誤差 1e-4 以内 |
| コアのモジュールの位置・スケール | 絶対誤差 5e-3 以内 |
| 音声の RMS | 相対誤差 1% 以内（検証では 5 桁一致） |
| 描画 | 目視。同じ DNA・同じ時刻の映像を並べて、形・色・動きが同じ傾向であること |

### 16.6 描画の確認（未検証の部分）

1. **シェーダーのコンパイル**: GLSL を、ブラウザで実際にコンパイルして確認する。
2. **見た目の比較**: 同じ種を使って、iOS 版と Web 版を並べる。DNA を固定するデバッグ用の入口（`?seed=1&t=…` など）を、Web 版に用意する。
3. **確認する項目**: 5 つの物質状態の形、アノマリーのグリッチ（スライス・走査線・赤）、アルビノ、メタボール（液体）、Bloom の強さ（`effectVariant` 1）、色収差（同 2）、ゴースト（同 0）、波紋、進化時のフラッシュ。v1.0.1 の拍の膨らみ、接続線がつながる瞬間の光（音と同時か）、端末を振ったときの残像と色収差。
4. **姿勢**: 縦・横持ちで、景色の上下とドラッグ・傾きの向きが自然であること（10.2 節の 2 つの符号）。

### 16.7 接続線の検出（`LinkEventTracker`、v1.0.1）

10 個の点（番号は `i * 3`）。フレーム `f`（0〜299）、`t = F(f / 60)`、`dt = 1/60`、しきい値 0.9。点 `i` の位置（各段を `F` で丸める）:

```ts
[F(Math.sin(F(t * F(0.7 + i * 0.13)) + i) * 1.6), F(Math.cos(F(t * F(0.5 + i * 0.11)) + i * 2) * 1.3), F(Math.sin(F(t * 0.3) + F(i * 0.7)) * 0.8)]
```

鳴らす接続（`フレーム:番号-番号`）:

```
count=14 1:0-27 11:12-15 44:15-24 74:24-27 83:15-18 93:12-21 112:6-9 121:3-27 178:0-24 189:12-24 198:9-27 220:9-24 252:0-24 288:18-21
degree(-1, 6)=0  degree(F(0.37), 7)=4  degree(1, 6)=5
```

---

## 17. 実装の順序

各段階で、16 章の検証を通してから次へ進む。

1. **`core/`（rng、dna、time、autonomous、governor、geometry）**: Node の単体テストで、16 章の値と一致させる。
2. **描画の骨組み**: WebGL2、`RGBA16F` の FBO、フルスクリーン三角形。まず**合成パスだけ**で、色が出ることを確認。
3. **モジュールと中心核**: 結晶メッシュ、インスタンシング、深度。固体の状態（種 3）で、形を確認。
4. **ワイヤー、パーティクル、空間マーカー**
5. **Bloom と合成**（ACES、色収差、ビネット）
6. **メタボール（液体）**（種 17）、**波紋**、**ゴースト**
6a. **v1.0.1 の映像反応**: 拍の反応（11.6）、接続線の光（11.7）、引き戻しの効果（11.8）
7. **アノマリー**（種 5 など）: グリッチ、走査線
8. **入力**: タッチ → 姿勢・傾き・振り → 2 本指スワイプ
9. **音声**: Worklet → 制御の送信 → ミュート → 可視性の制御 → 接続線の音と引き戻しの効果の確認
9a. **世界の引き継ぎ**（7.7）: 保存、再読み込みで同じ世界、時間を空けると世代が進む
10. **最小 UI、ガバナー、リサイズ、コンテキストロスト**
11. **実機確認**: iPhone Safari、Android Chrome、デスクトップ。60fps と発熱

---

## 18. 元のソースの対応表

| この文書の章 | 元のソース |
| --- | --- |
| 5〜7 時間・DNA・コア | `Packages/C23Kit/Sources/C23Core/AutonomousState.swift` |
| 7.7 世界の引き継ぎ | `Packages/C23Kit/Sources/C23Core/WorldSave.swift`、`App/Sources/WorldStore.swift` |
| 11.6 拍の映像反応 | `Packages/C23Kit/Sources/C23Core/SoundVisualSync.swift`、`SoundScore.swift` |
| 11.7 接続線がつながる瞬間 | `Packages/C23Kit/Sources/C23Core/LinkEvents.swift`、`App/Sources/Renderer.swift`（`updateLinkEvents`、`updateSynapseLines`） |
| 8 ガバナー | `Packages/C23Kit/Sources/C23Core/PerformanceGovernor.swift` |
| 9 ジオメトリ | `Packages/C23Kit/Sources/C23Core/Geometry.swift`、`App/Sources/Renderer.swift`（`makeSpaceReferenceMarkers`） |
| 10 入力 | `App/Sources/MetalView.swift`（タッチ）、`App/Sources/MotionEngine.swift`、`Packages/C23Kit/Sources/C23Core/ScreenRotation.swift` |
| 11 描画 | `App/Sources/Renderer.swift` |
| 12 シェーダー | `App/Sources/Shaders.metal` |
| 13 音声 | `Packages/C23Kit/Sources/C23Audio/AmbientSynthEngine.swift`、`AnalogDSP.swift`、`AudioSharedState.swift`、`AudioHost.swift` |
| 15 UI | `App/Sources/TerminalUIView.swift`、`App/Sources/C23App.swift`、`App/Sources/Tutorial.swift`（この仕様書の範囲外） |

### 18.1 この仕様書が前提とする挙動と、変わりうる点

- v1.0.1 の挙動。本体を更新したら、差分を確認して、この文書とコードを更新する。版ごとの変更は `docs/releases/` の方針書にある。
- `Shaders.metal` の定数を変えたときは、12 章の GLSL も同じ値に変える。
- 公開サイトや別プロジェクトへ載せるときは、**C23 のブランド・名称・ロゴの扱い**を、自分の方針で決める。このリポジトリには `LICENSE` が無いので、コードの再利用条件も、公開前に決める。
