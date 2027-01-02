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
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        now + duration
      );
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  private playNoise(
    duration: number,
    filterFreq: number,
    gainPeak = 0.25,
    delay = 0,
    filterType: BiquadFilterType = "lowpass",
    q = 0.9
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);
    if (filterType === "lowpass") {
      filter.frequency.exponentialRampToValueAtTime(110, now + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.025);
  }

  /** Crisp tactile mechanical click for UI buttons */
  public click() {
    this.playTone(760, 260, 0.032, "triangle", 0.085, 0);
    this.playNoise(0.018, 2800, 0.04, 0, "bandpass", 1.8);
  }

  /** Punchier confirmation sound for Play / Start Duel */
  public start() {
    this.playTone(320, 180, 0.045, "square", 0.06, 0);
    this.playTone(523.25, 523.25, 0.1, "triangle", 0.09, 0.04);
    this.playTone(783.99, 783.99, 0.16, "triangle", 0.09, 0.1);
  }

  public spin() {
    for (let i = 0; i < 7; i++) {
      const delay = i * 0.06 + i * i * 0.007;
      this.playTone(900 - i * 45, 320, 0.035, "square", 0.048, delay);
    }
  }

  public load() {
    this.playTone(260, 140, 0.06, "triangle", 0.12, 0);
    this.playTone(420, 210, 0.055, "square", 0.07, 0.09);
  }

  /** Dry hammer click + hollow chamber resonance when firing a BLANK shell */
  public blank() {
    this.playTone(2050, 560, 0.035, "square", 0.095, 0);
    this.playTone(510, 290, 0.055, "triangle", 0.08, 0.01);
    this.playNoise(0.075, 2200, 0.065, 0.008, "bandpass", 1.6);
  }

  /** Layered gunshot boom + echo tail + brass casing drop when firing a LIVE shell */
  public live(overcharged = false) {
    const scale = overcharged ? 1.2 : 1;
    // Initial crack
    this.playNoise(0.045, 4800, 0.28 * scale, 0, "highpass", 0.7);
    // Main gunpowder boom
    this.playNoise(
      overcharged ? 0.56 : 0.42,
      overcharged ? 3200 : 2500,
      0.34 * scale,
      0.004,
      "lowpass"
    );
    // Low punch + sub thump
    this.playTone(175, 32, overcharged ? 0.36 : 0.26, "sawtooth", 0.19 * scale, 0);
    this.playTone(105, 26, overcharged ? 0.48 : 0.34, "sine", 0.26 * scale, 0.008);
    // Subtle room echo
    this.playNoise(0.28, 950, 0.08 * scale, 0.11, "lowpass");
    // Brass shell casing clink after shot
    this.playTone(2150, 1720, 0.045, "sine", 0.045, 0.26);
    this.playTone(2480, 1980, 0.038, "sine", 0.032, 0.34);
  }

  /** Fizz + heavy brass rack & deep shell drop when ejecting a LIVE shell (Minum Soda) */
  public ejectLive() {
    // Soda fizz pop
    this.playNoise(0.11, 4400, 0.11, 0, "bandpass", 1.2);
    // Pump rack clack
    this.playTone(300, 135, 0.065, "square", 0.085, 0.05);
    // Heavy live brass shell thump & ring
    this.playTone(190, 88, 0.11, "triangle", 0.14, 0.13);
    this.playTone(980, 760, 0.085, "sine", 0.075, 0.13);
    this.playTone(1460, 1180, 0.07, "sine", 0.055, 0.23);
  }

  /** Fizz + light hollow click & bright rattle when ejecting a BLANK shell (Minum Soda) */
  public ejectBlank() {
    // Soda fizz pop
    this.playNoise(0.11, 4600, 0.1, 0, "bandpass", 1.3);
    // Light hollow rack click
    this.playTone(540, 310, 0.045, "triangle", 0.075, 0.05);
    // Bright hollow shell bounce
    this.playTone(1820, 1350, 0.05, "sine", 0.065, 0.13);
    this.playTone(2260, 1740, 0.04, "sine", 0.045, 0.2);
    this.playTone(1940, 1520, 0.032, "sine", 0.03, 0.26);
  }

  public soda() {
    this.ejectBlank();
  }

  public peek() {
    this.playTone(587.33, 587.33, 0.11, "sine", 0.09, 0);
    this.playTone(880, 880, 0.18, "sine", 0.09, 0.08);
  }

  public walkie() {
    this.playTone(1180, 1520, 0.06, "square", 0.06, 0);
    this.playNoise(0.08, 3600, 0.05, 0.06, "bandpass", 1.4);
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
    this.playTone(1800, 2600, 0.09, "sawtooth", 0.06, 0);
    this.playTone(2200, 980, 0.16, "triangle", 0.08, 0.04);
  }

  public lever() {
    this.playTone(300, 120, 0.08, "square", 0.095, 0);
    this.playTone(180, 90, 0.09, "square", 0.085, 0.07);
    this.playTone(480, 760, 0.11, "triangle", 0.08, 0.14);
    this.playTone(760, 480, 0.11, "triangle", 0.07, 0.21);
  }

  /** Soft playful pop when sending a face emote */
  public emote() {
    this.playTone(540, 820, 0.07, "sine", 0.085, 0);
    this.playTone(820, 680, 0.06, "triangle", 0.055, 0.055);
  }

  /** Flint flick + crisp lock for Korek Api */
  public lighter() {
    this.playNoise(0.05, 5200, 0.14, 0, "highpass", 1.1);
    this.playTone(1450, 820, 0.055, "square", 0.075, 0.02);
    this.playTone(420, 220, 0.08, "triangle", 0.08, 0.07);
  }

  /** Clear brass desk bell ding for Lonceng Bel */
  public bell() {
    this.playTone(1318.5, 1318.5, 0.34, "sine", 0.12, 0);
    this.playTone(2637, 2610, 0.22, "sine", 0.055, 0.004);
    this.playTone(1975.5, 1965, 0.26, "triangle", 0.04, 0.008);
  }

  /** Cool metallic snap + low shimmer for Kacamata Hitam */
  public sunglasses() {
    this.playTone(660, 440, 0.06, "triangle", 0.09, 0);
    this.playTone(320, 620, 0.12, "sine", 0.08, 0.06);
  }

  /** Whirring dial click for Kompas direction flip */
  public compass() {
    this.playTone(520, 880, 0.09, "triangle", 0.09, 0);
    this.playTone(880, 520, 0.09, "triangle", 0.08, 0.09);
  }

  /** Glassy crystalline chime for Tactical Mirror duplication */
  public mirror() {
    this.playTone(1046.5, 1568, 0.14, "sine", 0.09, 0);
    this.playTone(1318.5, 2093, 0.18, "triangle", 0.065, 0.06);
  }

  /** Metallic thud when Rompi absorbs 1 LIVE damage */
  public armorBlock() {
    this.playTone(420, 160, 0.12, "triangle", 0.15, 0);
    this.playNoise(0.08, 1800, 0.14, 0, "bandpass", 1.2);
    this.playTone(920, 620, 0.08, "sine", 0.08, 0.06);
  }

  /** Crisp celebratory chime when Attacker / Defender passive triggers */
  public passive() {
    this.playTone(659.25, 987.77, 0.11, "triangle", 0.09, 0);
    this.playTone(987.77, 1318.5, 0.16, "sine", 0.08, 0.07);
  }

  /** Metallic ratchet double-click when locking a player with Borgol */
  public handcuff() {
    this.playTone(1620, 920, 0.045, "square", 0.07, 0);
    this.playNoise(0.03, 3800, 0.07, 0.005, "bandpass", 2.2);
    this.playTone(1880, 1080, 0.05, "square", 0.075, 0.075);
    this.playTone(720, 460, 0.09, "triangle", 0.08, 0.12);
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
