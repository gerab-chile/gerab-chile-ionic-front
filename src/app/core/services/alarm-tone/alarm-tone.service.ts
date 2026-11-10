import { Injectable, signal } from '@angular/core';
import { Haptics } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';
import { AlarmTone, IncidentPriority } from 'src/app/core/api/operations/models';

/**
 * Tonos de alarma (T-041). Se distinguen por el ritmo, no solo por la altura, para que un riesgo vital se reconozca
 * solo por el sonido:
 * - `SIREN`: sirena de dos tonos sin pausa (riesgo vital);
 * - `TRIPLE`: tres pitidos rápidos y una pausa corta (alta);
 * - `DOUBLE`: dos pitidos y una pausa más larga (media);
 * - `CHIME`: dos notas suaves y una pausa larga (baja, y el preaviso).
 */
export type { AlarmTone };

/** El tono por prioridad cuando el cuerpo no configuró otro (contrato 13; el backend ya manda el tono resuelto). */
export const DEFAULT_TONES: Readonly<Record<IncidentPriority, AlarmTone>> = {
  LIFE_THREAT: 'SIREN',
  HIGH: 'TRIPLE',
  MEDIUM: 'DOUBLE',
  LOW: 'CHIME',
};

/** El nombre corto del tono (para elegirlo en los ajustes). */
export const TONE_NAMES: Readonly<Record<AlarmTone, string>> = { SIREN: 'Sirena', TRIPLE: 'Tres pitidos', DOUBLE: 'Dos pitidos', CHIME: 'Campana' };
export const TONES: readonly AlarmTone[] = ['SIREN', 'TRIPLE', 'DOUBLE', 'CHIME'];

export const TONE_LABELS: Readonly<Record<AlarmTone, string>> = {
  SIREN: 'Sirena · riesgo vital',
  TRIPLE: 'Tres pitidos · alta',
  DOUBLE: 'Dos pitidos · media',
  CHIME: 'Campana · baja y preaviso',
};

/** Una nota: frecuencia (Hz), cuándo empieza y cuánto dura (s), dentro de un ciclo. */
type Note = Readonly<{ hz: number; at: number; length: number }>;
type Pattern = Readonly<{ wave: OscillatorType; volume: number; cycle: number; notes: readonly Note[]; vibrate: readonly number[] }>;

const PATTERNS: Readonly<Record<AlarmTone, Pattern>> = {
  SIREN: {
    wave: 'square',
    volume: 0.35,
    cycle: 1,
    notes: [
      { hz: 960, at: 0, length: 0.5 },
      { hz: 770, at: 0.5, length: 0.5 },
    ],
    vibrate: [500, 100, 500, 100],
  },
  TRIPLE: {
    wave: 'square',
    volume: 0.3,
    cycle: 1.6,
    notes: [
      { hz: 880, at: 0, length: 0.15 },
      { hz: 880, at: 0.25, length: 0.15 },
      { hz: 880, at: 0.5, length: 0.15 },
    ],
    vibrate: [150, 100, 150, 100, 150, 950],
  },
  DOUBLE: {
    wave: 'triangle',
    volume: 0.35,
    cycle: 2.6,
    notes: [
      { hz: 660, at: 0, length: 0.25 },
      { hz: 660, at: 0.4, length: 0.25 },
    ],
    vibrate: [250, 150, 250, 1950],
  },
  CHIME: {
    wave: 'sine',
    volume: 0.4,
    cycle: 4,
    notes: [
      { hz: 523, at: 0, length: 0.45 },
      { hz: 659, at: 0.45, length: 0.7 },
    ],
    vibrate: [300, 3700],
  },
};

/**
 * Suena un tono generado en el equipo (Web Audio, sin archivos) y vibra con el mismo ritmo. Un tono a la vez: `play`
 * reemplaza al anterior. Si el navegador no deja sonar sin un toque previo, `$blocked` avisa para mostrar «Toca para
 * activar el sonido»; en la app nativa (Capacitor) suena directo. Con el teléfono bloqueado, el sonido lo pone la
 * notificación nativa (T-038), no esta pantalla.
 */
@Injectable({ providedIn: 'root' })
export class AlarmToneService {
  readonly #native = Capacitor.isNativePlatform();
  #audio: AudioContext | null = null;
  #timer: ReturnType<typeof setInterval> | undefined;
  #nodes: OscillatorNode[] = [];

  /** El navegador no dejó sonar (falta un toque en la pantalla). */
  readonly $blocked = signal(false);
  /** Qué tono está sonando. */
  readonly $playing = signal<AlarmTone | null>(null);

  /** `repeat: false` suena un solo ciclo (preaviso, probar el tono). */
  async play(tone: AlarmTone, options: { repeat?: boolean } = {}) {
    this.stop();
    const pattern = PATTERNS[tone];
    const audio = this.#context();
    if (!audio) return;
    // Antes de esperar al audio: otra llamada con el mismo tono ve que ya está sonando y no lo repite.
    this.$playing.set(tone);
    if (audio.state === 'suspended') await audio.resume().catch(() => undefined);
    if (this.$playing() !== tone) return;
    this.$blocked.set(audio.state !== 'running');
    const cycle = () => {
      this.#cycle(audio, pattern);
      this.#vibrate(pattern);
    };
    cycle();
    if (options.repeat === false) {
      this.#timer = setTimeout(() => this.$playing.set(null), pattern.cycle * 1000);
      return;
    }
    this.#timer = setInterval(cycle, pattern.cycle * 1000);
  }

  stop() {
    clearInterval(this.#timer);
    clearTimeout(this.#timer);
    for (const node of this.#nodes) {
      try {
        node.stop();
      } catch {
        // Ya terminó.
      }
    }
    this.#nodes = [];
    this.$playing.set(null);
    navigator.vibrate?.(0);
  }

  /** Llamar desde un toque del usuario: el navegador libera el sonido y sigue el tono que estaba pendiente. */
  async unlock() {
    const audio = this.#context();
    if (!audio) return;
    await audio.resume().catch(() => undefined);
    this.$blocked.set(audio.state !== 'running');
    const playing = this.$playing();
    if (playing && audio.state === 'running') void this.play(playing);
  }

  #context(): AudioContext | null {
    try {
      this.#audio ??= new AudioContext();
      return this.#audio;
    } catch {
      return null;
    }
  }

  #cycle(audio: AudioContext, pattern: Pattern) {
    const start = audio.currentTime + 0.02;
    for (const note of pattern.notes) {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = pattern.wave;
      oscillator.frequency.setValueAtTime(note.hz, start + note.at);
      // Entrada y salida de 10 ms: sin chasquidos.
      gain.gain.setValueAtTime(0, start + note.at);
      gain.gain.linearRampToValueAtTime(pattern.volume, start + note.at + 0.01);
      gain.gain.setValueAtTime(pattern.volume, start + note.at + note.length - 0.01);
      gain.gain.linearRampToValueAtTime(0, start + note.at + note.length);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start + note.at);
      oscillator.stop(start + note.at + note.length);
      oscillator.onended = () => (this.#nodes = this.#nodes.filter((node) => node !== oscillator));
      this.#nodes.push(oscillator);
    }
  }

  #vibrate(pattern: Pattern) {
    if (this.#native) {
      void Haptics.vibrate({ duration: pattern.vibrate[0] ?? 300 }).catch(() => undefined);
      return;
    }
    navigator.vibrate?.([...pattern.vibrate]);
  }
}
