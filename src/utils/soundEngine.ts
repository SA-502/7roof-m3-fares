import { Team } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    startOffset = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playHexClick() {
    this.playTone(520, 0.08, 'triangle', 0.12, 0, 740);
  }

  public playBuzzer(team: Team) {
    if (team === 'green') {
      this.playTone(587.33, 0.16, 'triangle', 0.18, 0);
      this.playTone(880, 0.24, 'triangle', 0.16, 0.07);
    } else {
      this.playTone(440, 0.16, 'sawtooth', 0.12, 0);
      this.playTone(659.25, 0.24, 'triangle', 0.16, 0.07);
    }
  }

  public playTick(urgent: boolean) {
    if (urgent) {
      this.playTone(980, 0.07, 'square', 0.09, 0, 860);
    } else {
      this.playTone(620, 0.045, 'sine', 0.06);
    }
  }

  public playCorrect() {
    this.playTone(523.25, 0.14, 'triangle', 0.15, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.15, 0.08);
    this.playTone(783.99, 0.18, 'triangle', 0.16, 0.16);
    this.playTone(1046.5, 0.32, 'sine', 0.16, 0.24);
  }

  public playWrong() {
    this.playTone(260, 0.22, 'sawtooth', 0.11, 0, 195);
    this.playTone(185, 0.3, 'sawtooth', 0.11, 0.16, 130);
  }

  public playNextChance() {
    this.playTone(493.88, 0.11, 'triangle', 0.14, 0);
    this.playTone(659.25, 0.16, 'triangle', 0.14, 0.1);
  }

  public playShuffle() {
    const notes = [330, 392, 440, 523.25, 587.33, 659.25];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.07, 'sine', 0.08, idx * 0.035);
    });
  }

  public playVictory() {
    const fanfare = [
      { f: 523.25, t: 0, d: 0.16 },
      { f: 659.25, t: 0.12, d: 0.16 },
      { f: 783.99, t: 0.24, d: 0.18 },
      { f: 1046.5, t: 0.38, d: 0.45 },
      { f: 783.99, t: 0.56, d: 0.16 },
      { f: 1046.5, t: 0.7, d: 0.65 },
    ];
    fanfare.forEach((note) => {
      this.playTone(note.f, note.d, 'triangle', 0.17, note.t);
    });
  }
}

export const soundEngine = new SoundEngine();
