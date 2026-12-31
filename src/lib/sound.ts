class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted() {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = "triangle",
    gainPeak = 0.14,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, gainPeak = 0.25, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  public spin() {
    for (let i = 0; i < 7; i++) {
      const delay = i * 0.06 + i * i * 0.007;
      this.playTone(900 - i * 45, 320, 0.035, "square", 0.045, delay);
    }
  }

  public load() {
    this.playTone(260, 140, 0.06, "triangle", 0.12, 0);
    this.playTone(420, 210, 0.055, "square", 0.07, 0.09);
  }

  public blank() {
    this.playTone(1450, 420, 0.045, "square", 0.09, 0);
    this.playNoise(0.09, 2400, 0.06, 0.01);
  }

  public live(overcharged = false) {
    const boomScale = overcharged ? 1.25 : 1;
    this.playNoise(overcharged ? 0.52 : 0.38, overcharged ? 3200 : 2500, 0.36 * boomScale, 0);
    this.playTone(170, 34, overcharged ? 0.36 : 0.25, "sawtooth", 0.22 * boomScale, 0);
    this.playTone(90, 28, overcharged ? 0.48 : 0.32, "sine", 0.28 * boomScale, 0.01);
  }

  public soda() {
    // Fizzy pop + metallic shell clink
    this.playNoise(0.14, 4200, 0.14, 0);
    this.playTone(1200, 620, 0.05, "triangle", 0.08, 0.06);
    this.playTone(1950, 1450, 0.08, "sine", 0.06, 0.14);
  }

  public peek() {
    this.playTone(587.33, 587.33, 0.11, "sine", 0.09, 0);
    this.playTone(880, 880, 0.18, "sine", 0.09, 0.08);
  }

  public walkie() {
    // Short radio chirp
    this.playTone(1180, 1520, 0.06, "square", 0.06, 0);
    this.playNoise(0.08, 3600, 0.05, 0.06);
    this.playTone(1480, 1180, 0.05, "square", 0.05, 0.14);
  }

  public steal() {
    this.playTone(460, 740, 0.08, "triangle", 0.1, 0);
    this.playTone(740, 1020, 0.1, "sine", 0.09, 0.07);
  }

  public heal() {
    this.playTone(523.25, 659.25, 0.12, "triangle", 0.1, 0);
    this.playTone(659.25, 783.99, 0.16, "triangle", 0.1, 0.09);
  }

  public knife() {
    // Metallic blade ring
    this.playTone(1800, 2600, 0.09, "sawtooth", 0.06, 0);
    this.playTone(2200, 980, 0.16, "triangle", 0.08, 0.04);
  }

  public lever() {
    this.playTone(300, 120, 0.09, "square", 0.1, 0);
    this.playTone(180, 90, 0.12, "square", 0.09, 0.1);
  }

  public win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, n, 0.22, "triangle", 0.11, i * 0.1);
    });
  }

  public lose() {
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => {
      this.playTone(n, n * 0.94, 0.24, "sawtooth", 0.07, i * 0.12);
    });
  }
}

export const sound = new SoundEngine();
