// Procedural audio: every sound and all music are synthesized with Web Audio. No audio files ship.

type Sfx =
  | 'tap' | 'select' | 'place' | 'invalid' | 'ping' | 'pay' | 'mult' | 'score' | 'clear' | 'fail'
  | 'reveal' | 'moss' | 'junk' | 'buy' | 'card' | 'modem' | 'burnout' | 'drill' | 'lore' | 'fullbars' | 'whoosh';

interface MusicStyle {
  root: number; // midi
  scale: number[];
  bpm: number;
  bright: number; // lowpass base Hz
  prog: number[]; // scale degrees for chord roots
}

const STYLES: MusicStyle[] = [
  { root: 45, scale: [0, 3, 5, 7, 10], bpm: 92, bright: 900, prog: [0, 3, 1, 4] }, // junk: minor pentatonic, A
  { root: 43, scale: [0, 2, 3, 7, 9], bpm: 76, bright: 700, prog: [0, 2, 4, 2] }, // myc: dorian-ish, G
  { root: 40, scale: [0, 1, 4, 5, 7, 8], bpm: 84, bright: 1100, prog: [0, 3, 5, 3] }, // magma: phrygian dominant, E
  { root: 50, scale: [0, 2, 4, 7, 9], bpm: 68, bright: 1600, prog: [0, 3, 4, 1] }, // choir: major pentatonic, D
  { root: 38, scale: [0, 2, 3, 5, 7, 8, 11], bpm: 100, bright: 1300, prog: [0, 5, 3, 6] }, // core: harmonic minor, D
  { root: 48, scale: [0, 2, 4, 7, 9], bpm: 80, bright: 1000, prog: [0, 4, 3, 2] }, // menu
];

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  musicBus!: GainNode;
  sfxBus!: GainNode;
  delay!: DelayNode;
  delayFb!: GainNode;
  noiseBuf!: AudioBuffer;
  musicVol = 0.6;
  sfxVol = 0.8;
  style = 5;
  private timer: number | null = null;
  private nextBeat = 0;
  private beat = 0;
  private suspendedByApp = false;
  intensity = 0; // 0..1, raised during pings

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = 0.9;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(c.destination);
      this.musicBus = c.createGain();
      this.sfxBus = c.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      // cave echo shared by music and sfx
      this.delay = c.createDelay(1.5);
      this.delay.delayTime.value = 0.36;
      this.delayFb = c.createGain();
      this.delayFb.gain.value = 0.38;
      const dlp = c.createBiquadFilter();
      dlp.type = 'lowpass';
      dlp.frequency.value = 2200;
      this.delay.connect(dlp).connect(this.delayFb).connect(this.delay);
      const wet = c.createGain();
      wet.gain.value = 0.35;
      dlp.connect(wet).connect(this.master);
      this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
      this.startScheduler();
    }
    if (this.ctx.state === 'suspended' && !this.suspendedByApp) this.ctx.resume().catch(() => {});
  }

  setVolumes(music: number, sfx: number) {
    this.musicVol = music;
    this.sfxVol = sfx;
    this.applyVolumes();
  }
  private applyVolumes() {
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(this.musicVol * 0.5, this.ctx.currentTime, 0.1);
    this.sfxBus.gain.setTargetAtTime(this.sfxVol * 0.7, this.ctx.currentTime, 0.05);
  }

  pause() {
    this.suspendedByApp = true;
    this.ctx?.suspend().catch(() => {});
  }
  resume() {
    this.suspendedByApp = false;
    this.ctx?.resume().catch(() => {});
  }

  setStyle(i: number) {
    this.style = Math.max(0, Math.min(STYLES.length - 1, i));
  }

  // ---------- primitives ----------
  private env(g: GainNode, t: number, a: number, peak: number, dur: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
  }
  private tone(freq: number, t: number, dur: number, type: OscillatorType, vol: number, bus: AudioNode, opts: { glide?: number; echo?: number; a?: number } = {}) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.glide), t + dur);
    const g = c.createGain();
    this.env(g, t, opts.a ?? 0.005, vol, dur);
    o.connect(g).connect(bus);
    if (opts.echo) {
      const e = c.createGain();
      e.gain.value = opts.echo;
      g.connect(e).connect(this.delay);
    }
    o.start(t);
    o.stop(t + (opts.a ?? 0.005) + dur + 0.05);
  }
  private noise(t: number, dur: number, vol: number, freq: number, q: number, type: BiquadFilterType, bus: AudioNode, sweepTo?: number) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    this.env(g, t, 0.004, vol, dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  sfx(name: Sfx, p = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.005;
    const b = this.sfxBus;
    switch (name) {
      case 'tap': this.tone(1400, t, 0.03, 'sine', 0.15, b); break;
      case 'select': this.tone(660, t, 0.05, 'triangle', 0.2, b); this.tone(990, t + 0.04, 0.07, 'triangle', 0.18, b); break;
      case 'card': this.noise(t, 0.06, 0.25, 3000, 0.8, 'bandpass', b, 6000); break;
      case 'place':
        this.tone(170, t, 0.18, 'sine', 0.55, b, { glide: 55 });
        this.noise(t, 0.05, 0.3, 1800, 1, 'bandpass', b);
        this.tone(880, t + 0.08, 0.09, 'square', 0.06, b, { glide: 1320, echo: 0.4 });
        this.tone(1320, t + 0.15, 0.12, 'triangle', 0.12, b, { echo: 0.5 });
        break;
      case 'invalid': this.tone(140, t, 0.12, 'square', 0.12, b); this.tone(120, t + 0.1, 0.14, 'square', 0.1, b); break;
      case 'ping':
        this.noise(t, 0.5, 0.25, 400, 2, 'bandpass', b, 4000);
        this.tone(220, t, 0.6, 'sine', 0.3, b, { glide: 880, echo: 0.6 });
        this.tone(1760, t + 0.25, 0.4, 'sine', 0.08, b, { echo: 0.8 });
        break;
      case 'pay': {
        const st = STYLES[this.style];
        const deg = p % st.scale.length;
        const oct = Math.floor(p / st.scale.length);
        const m = st.root + 24 + st.scale[deg] + 12 * Math.min(2, oct);
        this.tone(mtof(m), t, 0.14, 'triangle', 0.22, b, { echo: 0.3 });
        this.tone(mtof(m + 12), t, 0.06, 'sine', 0.06, b);
        break;
      }
      case 'fullbars': this.tone(mtof(84), t, 0.2, 'sine', 0.12, b, { echo: 0.6 }); this.tone(mtof(91), t + 0.05, 0.25, 'sine', 0.1, b, { echo: 0.6 }); break;
      case 'mult': [0, 4, 7, 12].forEach((s, i) => this.tone(mtof(72 + s), t + i * 0.03, 0.25, 'sawtooth', 0.05, b, { echo: 0.4 })); break;
      case 'score':
        this.tone(60, t, 0.4, 'sine', 0.7, b, { glide: 30 });
        this.noise(t, 0.3, 0.35, 900, 0.7, 'lowpass', b, 200);
        [0, 7, 12, 16].forEach((s, i) => this.tone(mtof(60 + s), t + 0.02 * i, 0.6, 'triangle', 0.09, b, { echo: 0.5 }));
        break;
      case 'clear':
        [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.tone(mtof(67 + s), t + i * 0.07, 0.35, 'triangle', 0.14, b, { echo: 0.5 }));
        break;
      case 'fail': [0, -3, -7, -12].forEach((s, i) => this.tone(mtof(64 + s), t + i * 0.16, 0.4, 'sawtooth', 0.06, b, { glide: mtof(63 + s) })); break;
      case 'reveal': [0, 5, 9].forEach((s, i) => this.tone(mtof(88 + s), t + i * 0.04, 0.3, 'sine', 0.04, b, { echo: 0.7 })); break;
      case 'moss': this.noise(t, 0.25, 0.2, 500, 6, 'bandpass', b, 180); break;
      case 'junk': this.noise(t, 0.35, 0.5, 2500, 0.5, 'lowpass', b, 150); this.tone(90, t, 0.25, 'square', 0.15, b, { glide: 40 }); break;
      case 'drill': this.noise(t, 0.35, 0.4, 1200, 3, 'bandpass', b, 2500); this.tone(110, t, 0.3, 'sawtooth', 0.1, b, { glide: 160 }); break;
      case 'buy': this.tone(mtof(79), t, 0.08, 'square', 0.08, b); this.tone(mtof(86), t + 0.07, 0.18, 'square', 0.08, b, { echo: 0.4 }); break;
      case 'burnout': this.noise(t, 0.4, 0.2, 5000, 1, 'highpass', b, 800); this.tone(600, t, 0.3, 'sine', 0.08, b, { glide: 90 }); break;
      case 'lore': [0, 7, 14, 21].forEach((s, i) => this.tone(mtof(70 + s), t + i * 0.09, 0.5, 'sine', 0.08, b, { echo: 0.8 })); break;
      case 'whoosh': this.noise(t, 0.3, 0.2, 300, 1, 'bandpass', b, 3000); break;
      case 'modem': {
        // a loving approximation of a dial-up handshake
        const seq: [number, number][] = [[1375, 0.2], [2100, 0.25], [980, 0.12], [1650, 0.12], [1180, 0.12], [2225, 0.3]];
        let tt = t;
        for (const [f, d] of seq) { this.tone(f, tt, d, 'sine', 0.06, b); tt += d * 0.9; }
        this.noise(tt, 0.8, 0.12, 1800, 0.6, 'bandpass', b, 3200);
        this.tone(1200, tt + 0.1, 0.6, 'square', 0.025, b, { glide: 2400 });
        break;
      }
    }
  }

  // ---------- generative music ----------
  private startScheduler() {
    if (this.timer !== null) return;
    this.nextBeat = this.ctx!.currentTime + 0.2;
    this.timer = window.setInterval(() => this.schedule(), 90);
  }
  private schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const st = STYLES[this.style];
    const spb = 60 / st.bpm / 2; // eighth notes
    while (this.nextBeat < c.currentTime + 0.3) {
      this.playBeat(st, this.beat, this.nextBeat, spb);
      this.nextBeat += spb;
      this.beat++;
    }
  }
  private playBeat(st: MusicStyle, beat: number, t: number, spb: number) {
    const bus = this.musicBus;
    const bar = Math.floor(beat / 16);
    const chordDeg = st.prog[bar % st.prog.length];
    const sc = st.scale;
    const note = (deg: number, oct = 0) => st.root + sc[((deg % sc.length) + sc.length) % sc.length] + 12 * (oct + Math.floor(deg / sc.length));
    const step = beat % 16;
    if (step === 0) {
      // pad chord, 16 eighths long
      const dur = spb * 16;
      for (const d of [0, 2, 4]) {
        const f = mtof(note(chordDeg + d, 1));
        for (const det of [-6, 6]) {
          const o = this.ctx!.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          o.detune.value = det;
          const lp = this.ctx!.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(st.bright * 0.4, t);
          lp.frequency.linearRampToValueAtTime(st.bright * (0.8 + this.intensity * 0.8), t + dur * 0.5);
          lp.frequency.linearRampToValueAtTime(st.bright * 0.4, t + dur);
          const g = this.ctx!.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.028, t + dur * 0.3);
          g.gain.linearRampToValueAtTime(0.0001, t + dur);
          o.connect(lp).connect(g).connect(bus);
          o.start(t);
          o.stop(t + dur + 0.1);
        }
      }
      // sub bass
      this.tone(mtof(note(chordDeg, -1)), t, spb * 14, 'sine', 0.12, bus, { a: 0.3 });
    }
    // arpeggio — sparse, denser with intensity
    const density = 0.35 + this.intensity * 0.45;
    const pattern = [0, 2, 4, 2, 5, 4, 2, 1];
    if (Math.random() < density && step % 2 === 0) {
      const d = chordDeg + pattern[(beat / 2) % pattern.length | 0];
      this.tone(mtof(note(d, 2)), t, spb * 1.6, 'triangle', 0.05, bus, { echo: 0.55 });
    }
    // water drips
    if (Math.random() < 0.05) this.tone(mtof(note(Math.floor(Math.random() * 7), 4)), t + Math.random() * spb, 0.06, 'sine', 0.035, bus, { echo: 0.9 });
    // soft tick percussion when intense
    if (this.intensity > 0.3 && step % 4 === 2) this.noise(t, 0.03, 0.05 * this.intensity, 6000, 1, 'highpass', bus);
    if (this.intensity > 0.5 && step % 8 === 0) this.tone(70, t, 0.15, 'sine', 0.18 * this.intensity, bus, { glide: 40 });
  }
}

export const audio = new AudioEngine();
export type { Sfx };
