import { Injectable } from '@angular/core';
import { CapacitorBarcodeScanner, CapacitorBarcodeScannerAndroidScanningLibrary, CapacitorBarcodeScannerTypeHint } from '@capacitor/barcode-scanner';
import { Capacitor } from '@capacitor/core';

/** Lo que pasó al leer: el texto del QR, o por qué no se leyó. */
export type QrScan = Readonly<{ value: string }> | Readonly<{ value: null; reason: 'CANCELLED' | 'NO_CAMERA' | 'UNAVAILABLE' }>;

/** Códigos de error del plugin (`OS-PLUG-BARC-0006` cancelado, `…0007` sin permiso de cámara). */
const CANCELLED = /BARC-0006/;
const NO_CAMERA = /BARC-0007/;

/**
 * Leer un QR con la cámara (`@capacitor/barcode-scanner`, el plugin oficial: Android con ML Kit e iOS con SPM). Solo en la
 * app: en el navegador se escribe el código a mano (`available` es false).
 */
@Injectable({ providedIn: 'root' })
export class QrScannerService {
  readonly available = Capacitor.isNativePlatform();

  async scan(instructions: string): Promise<QrScan> {
    if (!this.available) return { value: null, reason: 'UNAVAILABLE' };
    try {
      const { ScanResult } = await CapacitorBarcodeScanner.scanBarcode({
        hint: CapacitorBarcodeScannerTypeHint.QR_CODE,
        scanInstructions: instructions,
        cancelButtonAccessibilityLabel: 'Cancelar',
        torchButtonOnAccessibilityLabel: 'Apagar la linterna',
        torchButtonOffAccessibilityLabel: 'Encender la linterna',
        android: { scanningLibrary: CapacitorBarcodeScannerAndroidScanningLibrary.MLKIT },
      });
      return ScanResult ? { value: ScanResult } : { value: null, reason: 'CANCELLED' };
    } catch (error) {
      const code = String((error as { code?: string })?.code ?? (error as Error)?.message ?? '');
      if (NO_CAMERA.test(code)) return { value: null, reason: 'NO_CAMERA' };
      if (CANCELLED.test(code)) return { value: null, reason: 'CANCELLED' };
      return { value: null, reason: 'UNAVAILABLE' };
    }
  }
}
