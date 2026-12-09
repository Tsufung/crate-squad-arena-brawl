export class SoundFX {
  private ctx: AudioContext | null = null;
  public sfxVolume = 0.8;
  public bgmVolume = 0.45;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public applyVolumes(bgmPct: number, sfxPct: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, bgmPct / 100));
    this.sfxVolume = Math.max(0, Math.min(1, sfxPct / 100));
  }

  public startBGM(): void {
    if (this.bgmTimer !== null) return;
    const melody = [262, 330, 392, 523, 392, 330, 294, 349, 440, 523, 440, 349, 392, 330, 294, 247];
    this.bgmTimer = window.setInterval(() => {
      if (this.bgmVolume <= 0.01) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const note = melody[this.bgmStep % melody.length];
      this.bgmStep++;
      this.playRawTone(note, note, 0.16, 'triangle', 0.045 * this.bgmVolume);
    }, 240);
  }

  public stopBGM(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private playRawTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number
  ): void {
    if (gainPeak <= 0.0005) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playSfxTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'square',
    baseGain = 0.08
  ): void {
    if (this.sfxVolume <= 0.01) return;
    this.playRawTone(freqStart, freqEnd, duration, type, baseGain * this.sfxVolume);
  }

  public playClick(): void {
    this.playSfxTone(520, 760, 0.05, 'sine', 0.07);
  }

  public playJump(): void {
    this.playSfxTone(220, 520, 0.13, 'sine', 0.08);
  }

  public playShoot(superVariant = false): void {
    this.playSfxTone(superVariant ? 880 : 640, superVariant ? 280 : 210, 0.08, 'square', 0.06);
  }

  public playRocket(): void {
    this.playSfxTone(220, 75, 0.24, 'sawtooth', 0.09);
  }

  public playPickup(): void {
    this.playSfxTone(340, 620, 0.08, 'triangle', 0.08);
  }

  public playHeal(): void {
    this.playSfxTone(440, 880, 0.22, 'sine', 0.1);
  }

  public playSkill(): void {
    this.playSfxTone(380, 980, 0.2, 'triangle', 0.1);
  }

  public playStack(): void {
    this.playSfxTone(260, 440, 0.1, 'sine', 0.08);
  }

  public playKick(): void {
    this.playSfxTone(200, 75, 0.11, 'triangle', 0.1);
  }

  public playTransform(superVariant = false): void {
    this.playSfxTone(360, 720, 0.14, 'triangle', 0.09);
    setTimeout(() => this.playSfxTone(540, superVariant ? 1080 : 880, 0.18, 'sine', 0.1), 90);
  }

  public playExplosion(): void {
    if (this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const duration = 0.32;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.8);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18 * this.sfxVolume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  public playHit(): void {
    this.playSfxTone(140, 60, 0.07, 'sawtooth', 0.05);
  }

  public playVictory(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playSfxTone(n, n * 1.02, 0.22, 'triangle', 0.09), idx * 110);
    });
  }

  public playDefeat(): void {
    const notes = [440, 392, 349, 262];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playSfxTone(n, n * 0.96, 0.24, 'sawtooth', 0.08), idx * 130);
    });
  }
}
