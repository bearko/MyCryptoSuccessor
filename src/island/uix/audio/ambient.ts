/**
 * 束 Q（W2D）：環境音（所見 R5-14）。音はすべて合成。環境のバス（engine.env。音量は設定の「環境音」）に鳴らす。
 * ・波（地図）：ゆっくり揺れるノイズ。低域だけを通し、7〜11 秒の周期で寄せては返す。
 * ・槌（工房・発掘の画面）：曲の拍に合わせて、2 拍に 1 回「コン」。
 * どちらも曲より 12dB 以上小さく（docs/ISLAND_UIX_SOUND.md の環境音の表。tools/R5 の描き出しで測る）。
 */
import type { Engine } from './engine';

export type AmbKind = 'waves' | 'hammer' | null;

/** 波の大きさ（ノイズの音量）。曲の 5 層との差が −12dB 以下になる値（測った値は設計書の表） */
export const WAVE_VOL = 0.05;
/** 槌の大きさ */
export const HAMMER_VOL = 0.05;
/** 波のうねりの周期（秒）。2 つの揺れを重ねて、同じ繰り返しに聞こえないように */
export const WAVE_PERIODS = [7.3, 11.1];

export class Ambient {
  readonly eng: Engine;
  kind: AmbKind = null;
  private wave: { src: AudioBufferSourceNode; g: GainNode; lfos: OscillatorNode[] } | null = null;
  /** 槌を最後に予約した拍の時刻 */
  private lastHit = -1;
  /** 確かめ用：槌を打った数 */
  hits = 0;

  constructor(eng: Engine) {
    this.eng = eng;
  }

  /** 鳴らす環境音を替える（同じなら何もしない） */
  set(kind: AmbKind): void {
    if (kind === this.kind) return;
    this.kind = kind;
    if (kind === 'waves') this.startWaves();
    else this.stopWaves();
    this.lastHit = -1;
  }

  private startWaves(): void {
    if (this.wave) return;
    const c = this.eng.ctx;
    const t = this.eng.now;
    // 2 秒の白いノイズを回す（決まった乱数）
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let r = 12345;
    let lp = 0;
    for (let i = 0; i < len; i++) {
      r = (r * 16807) % 2147483647;
      // 少し低くした（ピンクに近い）ノイズ
      lp = lp * 0.86 + ((r / 2147483647) * 2 - 1) * 0.14;
      d[i] = lp * 3;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 520;
    f.Q.value = 0.3;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(WAVE_VOL * 0.6, t + 1.5);
    // うねり：音量と、フィルタの高さを、ゆっくり揺らす
    const lfos = WAVE_PERIODS.map((p, k) => {
      const o = c.createOscillator();
      o.frequency.value = 1 / p;
      const og = c.createGain();
      og.gain.value = k === 0 ? WAVE_VOL * 0.4 : 0;
      o.connect(og).connect(g.gain);
      if (k === 1) {
        const fg = c.createGain();
        fg.gain.value = 180;
        o.connect(fg).connect(f.frequency);
      }
      o.start(t);
      return o;
    });
    src.connect(f).connect(g).connect(this.eng.env);
    src.start(t);
    this.wave = { src, g, lfos };
  }

  private stopWaves(): void {
    const w = this.wave;
    if (!w) return;
    this.wave = null;
    const t = this.eng.now;
    w.g.gain.cancelScheduledValues(0);
    w.g.gain.setValueAtTime(w.g.gain.value, t);
    w.g.gain.linearRampToValueAtTime(0.0001, t + 0.6);
    w.src.stop(t + 0.7);
    w.lfos.forEach((o) => o.stop(t + 0.7));
  }

  /**
   * 1 秒に 4 回（core の tick）：槌の拍を先に予約する。beat：曲の 1 拍の秒・t0：曲の 0 拍目の時刻（曲が止まっていれば null）
   */
  tick(beat: number | null, t0: number): void {
    if (this.kind !== 'hammer' || !beat) return;
    const now = this.eng.now;
    const every = beat * 2;
    let k = Math.ceil((Math.max(now + 0.02, this.lastHit + every * 0.5) - t0) / every);
    for (let guard = 0; guard < 4; guard++, k++) {
      const t = t0 + k * every;
      if (t > now + 0.6) break;
      if (t <= this.lastHit + 1e-3) continue;
      this.hit(t, k);
      this.lastHit = t;
    }
  }

  /** 槌の 1 打（「コン」：金物の頭と、木の胴） */
  hit(t: number, k = 0): void {
    const e = this.eng;
    const pan = k % 2 ? 0.35 : -0.35;
    e.noise({ t, dur: 0.03, vol: HAMMER_VOL, bp: 2300 + (k % 3) * 200, q: 2.5, bus: e.env, pan, seed: 0.07 * (k % 7) });
    e.tone({ t, f: 190 - (k % 2) * 20, to: 120, toT: 0.06, dur: 0.05, vol: HAMMER_VOL * 1.2, wave: 'tri', r: 0.05, bus: e.env, pan });
    this.hits++;
  }

  stop(): void {
    this.set(null);
  }
}
