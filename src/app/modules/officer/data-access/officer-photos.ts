import { inject, Injectable } from '@angular/core';
import { UnitNativeDevice } from 'src/app/modules/unit/data-access/unit-native';
import { OfficerOutbox } from './officer-outbox';

/** Fotos que acepta el backend (contrato 11), hasta 10 MB. */
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
const POSITION_WAIT_MS = 3000;

export type PhotoResult = Readonly<{ ok: boolean; message: string }>;

/**
 * Una foto de la emergencia desde la cámara del celular: se revisa el formato y el peso, se le pone la posición si el GPS
 * responde rápido (la foto no lo espera) y queda en la cola sin señal.
 */
@Injectable({ providedIn: 'root' })
export class OfficerPhotos {
  readonly #outbox = inject(OfficerOutbox);
  readonly #native = inject(UnitNativeDevice);

  async add(incidentId: string, file: File, caption?: string): Promise<PhotoResult> {
    const contentType = file.type || 'image/jpeg';
    if (!PHOTO_TYPES.includes(contentType)) return { ok: false, message: 'Solo fotos JPEG, PNG, WebP o HEIC.' };
    if (file.size > PHOTO_MAX_BYTES) return { ok: false, message: 'La foto pesa más de 10 MB.' };
    const position = await Promise.race([this.#native.currentPosition(), new Promise<null>((resolve) => setTimeout(() => resolve(null), POSITION_WAIT_MS))]);
    await this.#outbox.addPhoto({
      id: crypto.randomUUID(),
      incidentId,
      file,
      contentType: contentType === 'image/heif' ? 'image/heic' : contentType,
      takenAt: new Date(Math.min(file.lastModified || Date.now(), Date.now())).toISOString(),
      ...(position ? { lat: position.lat, lng: position.lng } : {}),
      ...(caption ? { caption } : {}),
    });
    return { ok: true, message: this.#outbox.$offline() ? 'Foto guardada. Se sube al recuperar la señal.' : 'Foto guardada en la toma de datos.' };
  }
}
