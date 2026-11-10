// Genera los sonidos de alarma de las notificaciones nativas (T-041 · contrato 13) con los mismos patrones que
// src/app/core/services/alarm-tone: un ciclo por archivo (Android repite con FLAG_INSISTENT).
// Uso: node scripts/alarm-sounds.mjs  →  android/app/src/main/res/raw/alarm_*.wav e ios/App/App/alarm.caf (la sirena,
// el nombre que manda el backend a APNs; en macOS, con afconvert).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 22050;
const PATTERNS = {
  siren: { wave: 'square', volume: 0.35, cycle: 1, notes: [[960, 0, 0.5], [770, 0.5, 0.5]], repeat: 3 },
  triple: { wave: 'square', volume: 0.3, cycle: 1.6, notes: [[880, 0, 0.15], [880, 0.25, 0.15], [880, 0.5, 0.15]], repeat: 2 },
  double: { wave: 'triangle', volume: 0.35, cycle: 2.6, notes: [[660, 0, 0.25], [660, 0.4, 0.25]], repeat: 1 },
  chime: { wave: 'sine', volume: 0.4, cycle: 4, notes: [[523, 0, 0.45], [659, 0.45, 0.7]], repeat: 1 },
};

const shape = (wave, phase) => {
  const x = phase % 1;
  if (wave === 'square') return x < 0.5 ? 1 : -1;
  if (wave === 'triangle') return 4 * Math.abs(x - 0.5) - 1;
  return Math.sin(2 * Math.PI * x);
};

function render({ wave, volume, cycle, notes, repeat }) {
  const length = Math.round(cycle * repeat * RATE);
  const samples = new Float32Array(length);
  for (let r = 0; r < repeat; r++) {
    for (const [hz, at, dur] of notes) {
      const start = Math.round((r * cycle + at) * RATE);
      const count = Math.round(dur * RATE);
      const fade = Math.round(0.01 * RATE);
      for (let i = 0; i < count && start + i < length; i++) {
        const envelope = Math.min(1, i / fade, (count - i) / fade);
        samples[start + i] += shape(wave, (hz * i) / RATE) * volume * envelope;
      }
    }
  }
  return samples;
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((value, i) => data.writeInt16LE(Math.max(-1, Math.min(1, value)) * 32767, i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const ANDROID = 'android/app/src/main/res/raw';
mkdirSync(ANDROID, { recursive: true });
for (const [name, pattern] of Object.entries(PATTERNS)) {
  const file = wav(render(pattern));
  writeFileSync(`${ANDROID}/alarm_${name}.wav`, file);
  console.log(`alarm_${name}.wav · ${(file.length / 1024).toFixed(0)} KB`);
}
// iOS: la sirena como alarm.caf (los sonidos de notificación de iOS duran hasta 30 s).
try {
  execFileSync('afconvert', ['-f', 'caff', '-d', 'LEI16', `${ANDROID}/alarm_siren.wav`, 'ios/App/App/alarm.caf']);
  console.log('ios/App/App/alarm.caf');
} catch {
  console.log('afconvert no está (solo en macOS): falta ios/App/App/alarm.caf');
}
