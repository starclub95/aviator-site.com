const MUSIC_SRC = '/assets/aistudio/Aviator_-_Music_cce2fb3a.mp3';

class AviatorAudioEngine {
  private ctx: AudioContext | null = null;
  private bgMusic: HTMLAudioElement | null = null;
  private soundEnabled = true;
  private musicEnabled = true;
  private unlocked = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.setupAutoUnlock();
    }
  }

  private ensureMusic(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.bgMusic) {
      const audio = new Audio(MUSIC_SRC);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0.42;
      this.bgMusic = audio;
    }
    return this.bgMusic;
  }

  private setupAutoUnlock() {
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      if (this.musicEnabled) {
        this.startMusic();
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (!this.soundEnabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  startMusic() {
    if (!this.musicEnabled) return;
    const music = this.ensureMusic();
    if (!music) return;
    if (music.paused) {
      music.play().catch(() => {
        // Browser blocked autoplay until next user gesture
        this.unlocked = false;
      });
    }
  }

  stopMusic() {
    if (this.bgMusic && !this.bgMusic.paused) {
      this.bgMusic.pause();
    }
  }

  setSoundEnabled(value: boolean) {
    this.soundEnabled = value;
  }

  setMusicEnabled(value: boolean) {
    this.musicEnabled = value;
    if (value) {
      this.unlocked = true;
      this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  setEnabled(value: boolean) {
    this.setSoundEnabled(value);
    this.setMusicEnabled(value);
  }

  isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  isEnabled(): boolean {
    return this.soundEnabled;
  }

  playTakeoff() {
    if (this.musicEnabled) {
      this.startMusic();
    }
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(120, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.28);

      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.03, ctx.currentTime + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.34);
    } catch {
      // ignore audio autoplay rejections
    }
  }

  // Kept for compatibility with GameContext phase hooks
  startFlightLoop() {
    if (this.musicEnabled) {
      this.startMusic();
    }
  }

  updateFlightPitch(_multiplier: number) {
    // Background music plays naturally without pitch distortion
  }

  stopFlightLoop() {
    // Keep uploaded ambient background music looping smoothly across rounds
  }

  playCashOut() {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.055);
        gain.gain.setValueAtTime(0.001, now + i * 0.055);
        gain.gain.linearRampToValueAtTime(0.08, now + i * 0.055 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.26);
      });
    } catch {
      // ignore
    }
  }

  playCrash() {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.3);

      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    } catch {
      // ignore
    }
  }
}

export const aviatorAudio = new AviatorAudioEngine();
