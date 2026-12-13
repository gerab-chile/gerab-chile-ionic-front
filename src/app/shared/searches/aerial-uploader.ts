import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AerialMediaUploadResponseDto, UploadPartResponseDto } from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';
import { AERIAL_LIMITS, aerialErrorText, aerialFileKind, sizeText } from './search-aerial';
import { SearchesApi } from './searches.api';

export type AerialUploadState = 'waiting' | 'uploading' | 'confirming' | 'done' | 'failed';

/** Una subida en curso o terminada, para mostrar su avance. */
export type AerialUpload = Readonly<{
  key: string;
  incidentId: string;
  flightId: string;
  name: string;
  kind: 'PHOTO' | 'VIDEO' | 'LOG';
  sizeBytes: number;
  sentBytes: number;
  state: AerialUploadState;
  /** Lo que pasó, en palabras («Video subido: se está procesando»). */
  message: string | null;
}>;

/** Partes en paralelo de un video: más satura la señal de un puesto en terreno. */
const PARALLEL_PARTS = 3;
const PART_RETRIES = 3;

/**
 * Sube el material de un vuelo (contrato 65) en tres pasos: pedir la subida, subir a S3 y confirmar. Las fotos, los
 * registros y los videos de hasta 100 MB van de una vez; los más grandes, por partes de 32 MB, tres a la vez, y una
 * parte cortada se sube entera otra vez (con una URL nueva si la anterior venció). Antes de confirmar se hace la
 * miniatura (JPG de 480 px). Si se elige el mismo archivo de una subida sin terminar (`mediaId`), se pide la subida
 * otra vez con ese id: el backend renueva las URL y dice qué partes faltan. Vive en la raíz: sigue subiendo aunque se
 * cambie de pantalla, mientras la app esté abierta.
 */
@Injectable({ providedIn: 'root' })
export class AerialUploader {
  readonly #api = inject(SearchesApi);
  readonly #files = new Map<string, File>();
  readonly #uploads = signal<readonly AerialUpload[]>([]);
  readonly $uploads = this.#uploads.asReadonly();
  readonly $active = computed(() => this.#uploads().some((upload) => upload.state === 'waiting' || upload.state === 'uploading' || upload.state === 'confirming'));
  /** Sube con cada archivo terminado: las pantallas vuelven a leer el vuelo. */
  readonly $finished = signal(0);
  #queue: Promise<void> = Promise.resolve();

  /** Los de un vuelo, o todos. */
  forFlight(flightId: string): AerialUpload[] {
    return this.#uploads().filter((upload) => upload.flightId === flightId);
  }

  /**
   * Agrega los archivos a la cola. Primero las fotos y los videos, después los registros: el `.SRT` de un video se liga
   * al video del mismo nombre. `resumeMediaId`: retomar una subida sin terminar con este archivo.
   */
  add(incidentId: string, flightId: string, files: readonly File[], resumeMediaId: string | null = null): string[] {
    const rejected: string[] = [];
    const accepted: { file: File; key: string }[] = [];
    for (const file of files) {
      const kind = aerialFileKind(file);
      if (kind.kind === 'UNKNOWN') {
        rejected.push(`${file.name}: no es foto, video ni registro de vuelo.`);
        continue;
      }
      const max = kind.kind === 'PHOTO' ? AERIAL_LIMITS.photoBytes : kind.kind === 'VIDEO' ? AERIAL_LIMITS.videoBytes : AERIAL_LIMITS.logBytes;
      if (file.size > max) {
        rejected.push(`${file.name}: pesa más de ${sizeText(max)}.`);
        continue;
      }
      const key = resumeMediaId && kind.kind !== 'LOG' ? resumeMediaId : crypto.randomUUID();
      accepted.push({ file, key });
    }
    accepted.sort((a, b) => Number(aerialFileKind(a.file).kind === 'LOG') - Number(aerialFileKind(b.file).kind === 'LOG'));
    const media = new Map<string, string>();
    for (const { file, key } of accepted) {
      const kind = aerialFileKind(file);
      this.#files.set(key, file);
      this.#uploads.update((list) => [
        ...list.filter((item) => item.key !== key),
        { key, incidentId, flightId, name: file.name, kind: kind.kind === 'UNKNOWN' ? 'LOG' : kind.kind, sizeBytes: file.size, sentBytes: 0, state: 'waiting', message: null },
      ]);
      if (kind.kind === 'VIDEO') media.set(baseName(file.name), key);
      const resume = key === resumeMediaId;
      this.#queue = this.#queue.then(() => this.#run(key, resume, kind.kind === 'LOG' && kind.format === 'SRT' ? (media.get(baseName(file.name)) ?? null) : null));
    }
    return rejected;
  }

  /** Reintenta una que falló, con el mismo archivo y el mismo id. */
  retry(key: string) {
    if (!this.#files.has(key)) return;
    this.#patch(key, { state: 'waiting', message: null, sentBytes: 0 });
    this.#queue = this.#queue.then(() => this.#run(key, true, null));
  }

  /** Quita de la lista las terminadas de un vuelo. */
  clearDone(flightId: string) {
    const done = this.#uploads().filter((upload) => upload.flightId === flightId && upload.state === 'done');
    for (const upload of done) this.#files.delete(upload.key);
    this.#uploads.update((list) => list.filter((upload) => !done.includes(upload)));
  }

  async #run(key: string, resume: boolean, srtMediaId: string | null): Promise<void> {
    const upload = this.#uploads().find((item) => item.key === key);
    const file = this.#files.get(key);
    if (!upload || !file) return;
    this.#patch(key, { state: 'uploading', message: null });
    try {
      const message = upload.kind === 'LOG' ? await this.#log(upload, file, srtMediaId) : await this.#media(upload, file, resume);
      this.#patch(key, { state: 'done', sentBytes: file.size, message });
      this.$finished.update((n) => n + 1);
    } catch (error) {
      const { code, details, status } = readApiError(error);
      const message = status === 0 || status === -1 ? 'Se cortó la conexión. Reintenta cuando tengas señal.' : aerialErrorText(code, details);
      this.#patch(key, { state: 'failed', message });
    }
  }

  async #log(upload: AerialUpload, file: File, mediaId: string | null): Promise<string> {
    const kind = aerialFileKind(file);
    if (kind.kind !== 'LOG') throw new Error('NOT_A_LOG');
    const start = await firstValueFrom(this.#api.flightLog(upload.incidentId, upload.flightId, { id: upload.key, format: kind.format, contentType: kind.contentType, sizeBytes: file.size, mediaId }));
    if (start.uploadUrl) await putWithProgress(start.uploadUrl, start.uploadHeaders, file, (sent) => this.#patch(upload.key, { sentBytes: sent }));
    this.#patch(upload.key, { state: 'confirming' });
    const flight = await firstValueFrom(this.#api.confirmFlightLog(upload.incidentId, upload.flightId, start.logId));
    const points = flight.logs.find((log) => log.id === start.logId)?.points;
    return `Registro leído${points ? ': ' + points.toLocaleString('es-CL') + ' puntos' : ''}. Ya cuenta en la cobertura.`;
  }

  async #media(upload: AerialUpload, file: File, resume: boolean): Promise<string> {
    const kind = aerialFileKind(file);
    if (kind.kind !== 'PHOTO' && kind.kind !== 'VIDEO') throw new Error('NOT_MEDIA');
    const thumbnail = await makeThumbnail(file, kind.kind).catch(() => null);
    const start = await firstValueFrom(
      this.#api.flightMedia(upload.incidentId, upload.flightId, {
        id: upload.key,
        kind: kind.kind,
        contentType: kind.contentType,
        sizeBytes: file.size,
        fileName: file.name,
        // La hora del archivo solo se usa si la foto no trae la suya (EXIF).
        takenAt: file.lastModified ? new Date(file.lastModified).toISOString() : null,
        thumbnail: thumbnail ? { contentType: 'image/jpeg', sizeBytes: thumbnail.size } : null,
      }),
    );
    if (start.status !== 'UPLOADING') return start.status === 'PROCESSING' ? 'Ya estaba subido: el video se está procesando.' : 'Ya estaba subido.';
    if (thumbnail && start.thumbnailUploadUrl) await putWithProgress(start.thumbnailUploadUrl, { 'Content-Type': 'image/jpeg' }, thumbnail, () => undefined).catch(() => undefined);
    if (start.multipart) await this.#parts(upload, file, start, resume);
    else if (start.uploadUrl) await putWithProgress(start.uploadUrl, start.uploadHeaders, file, (sent) => this.#patch(upload.key, { sentBytes: sent }));
    this.#patch(upload.key, { state: 'confirming', sentBytes: file.size });
    const media = await this.#confirmWithParts(upload, file, start);
    if (media.status === 'PROCESSING') return 'Video subido: se está procesando. Aparece para revisar en unos minutos.';
    if (media.status === 'FAILED') return `Subido, pero no se pudo leer: ${media.error ?? 'formato desconocido'}.`;
    return media.located ? `Subida: queda en ${media.sectorCode ?? 'el mapa'}.` : 'Subida. No trae ubicación: queda en el sector del vuelo, fuera del mapa.';
  }

  /** Todas las partes, tres a la vez. Al retomar, primero se pregunta cuáles faltan (al confirmar). */
  async #parts(upload: AerialUpload, file: File, start: AerialMediaUploadResponseDto, resume: boolean) {
    const multipart = start.multipart!;
    let pending = Array.from({ length: multipart.partCount }, (_, i) => i + 1);
    if (resume) {
      const missing = await this.#missingParts(upload);
      if (missing) pending = missing;
    }
    const urls = new Map(start.parts.map((part) => [part.partNumber, part.url]));
    const done = new Set<number>(Array.from({ length: multipart.partCount }, (_, i) => i + 1).filter((n) => !pending.includes(n)));
    const sizeOf = (n: number) => Math.min(multipart.partSizeBytes, file.size - (n - 1) * multipart.partSizeBytes);
    const inFlight = new Map<number, number>();
    const report = () => {
      const sent = [...done].reduce((sum, n) => sum + sizeOf(n), 0) + [...inFlight.values()].reduce((a, b) => a + b, 0);
      this.#patch(upload.key, { sentBytes: Math.min(file.size, sent) });
    };
    report();
    const next = [...pending];
    const worker = async () => {
      for (let n = next.shift(); n !== undefined; n = next.shift()) {
        const blob = file.slice((n - 1) * multipart.partSizeBytes, (n - 1) * multipart.partSizeBytes + sizeOf(n));
        for (let attempt = 0; ; attempt++) {
          try {
            let url = urls.get(n);
            if (!url || attempt > 0) {
              const fresh = await this.#partUrls(upload, [n, ...next.filter((m) => !urls.has(m)).slice(0, 99)]);
              for (const part of fresh) urls.set(part.partNumber, part.url);
              url = urls.get(n);
            }
            await putWithProgress(url!, {}, blob, (sent) => {
              inFlight.set(n, sent);
              report();
            });
            inFlight.delete(n);
            done.add(n);
            report();
            break;
          } catch (error) {
            inFlight.delete(n);
            if (attempt + 1 >= PART_RETRIES) throw error;
          }
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL_PARTS, pending.length) }, worker));
  }

  async #partUrls(upload: AerialUpload, partNumbers: readonly number[]): Promise<readonly UploadPartResponseDto[]> {
    return (await firstValueFrom(this.#api.flightMediaParts(upload.incidentId, upload.flightId, upload.key, partNumbers))).parts;
  }

  /** Al retomar: confirmar dice qué partes faltan (`null`: no se sabe, se suben todas). */
  async #missingParts(upload: AerialUpload): Promise<number[] | null> {
    try {
      await firstValueFrom(this.#api.confirmFlightMedia(upload.incidentId, upload.flightId, upload.key));
      return [];
    } catch (error) {
      const { code, details } = readApiError(error);
      return code === 'MEDIA_PARTS_MISSING' && Array.isArray(details['missing']) ? (details['missing'] as number[]) : null;
    }
  }

  /** Confirmar; si faltan partes (una se perdió), se suben esas y se confirma otra vez (hasta 3 veces). */
  async #confirmWithParts(upload: AerialUpload, file: File, start: AerialMediaUploadResponseDto) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await firstValueFrom(this.#api.confirmFlightMedia(upload.incidentId, upload.flightId, upload.key));
      } catch (error) {
        const { code, details } = readApiError(error);
        if (code !== 'MEDIA_PARTS_MISSING' || !start.multipart || attempt >= 2 || !Array.isArray(details['missing'])) throw error;
        const missing = details['missing'] as number[];
        this.#patch(upload.key, { state: 'uploading' });
        const urls = await this.#partUrls(upload, missing.slice(0, 100));
        const size = start.multipart.partSizeBytes;
        for (const part of urls) await putWithProgress(part.url, {}, file.slice((part.partNumber - 1) * size, part.partNumber * size), () => undefined);
        this.#patch(upload.key, { state: 'confirming' });
      }
    }
  }

  #patch(key: string, patch: Partial<AerialUpload>) {
    this.#uploads.update((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }
}

function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '').toLowerCase();
}

/** PUT a S3 con avance (fetch no lo da). Los encabezados son parte de la firma: van tal cual. */
function putWithProgress(url: string, headers: Readonly<Record<string, string>>, body: Blob, progress: (sent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => progress(event.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`UPLOAD_FAILED ${xhr.status}`)));
    xhr.onerror = () => reject(new Error('UPLOAD_FAILED'));
    xhr.send(body);
  });
}

/**
 * La miniatura: un JPG de 480 px por el lado mayor y de hasta 300 KB (baja la calidad hasta que quepa). De un video, el
 * cuadro del primer segundo. `null` si el navegador no puede (un video HEVC, por ejemplo): se usa la del EXIF.
 */
async function makeThumbnail(file: File, kind: 'PHOTO' | 'VIDEO'): Promise<Blob | null> {
  const source = kind === 'PHOTO' ? await createImageBitmap(file) : await videoFrame(file);
  if (!source) return null;
  const width = 'videoWidth' in source ? source.videoWidth : source.width;
  const height = 'videoHeight' in source ? source.videoHeight : source.height;
  const scale = Math.min(1, 480 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height);
  if ('close' in source) source.close();
  for (const quality of [0.8, 0.6, 0.4]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= 300 * 1024) return blob;
  }
  return null;
}

function videoFrame(file: File): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    const done = (value: HTMLVideoElement | null) => {
      clearTimeout(timer);
      resolve(value);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const timer = setTimeout(() => done(null), 8000);
    video.muted = true;
    video.preload = 'metadata';
    video.onloadeddata = () => (video.currentTime = Math.min(1, (video.duration || 2) / 2));
    video.onseeked = () => done(video);
    video.onerror = () => done(null);
    video.src = url;
  });
}
