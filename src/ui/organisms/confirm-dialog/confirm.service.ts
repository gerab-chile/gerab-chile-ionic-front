import { Injectable, signal } from '@angular/core';

export type ConfirmOptions = Readonly<{
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  /** Acción irreversible: el botón de confirmar va en rojo. */
  destructive?: boolean;
}>;

type PendingConfirm = ConfirmOptions & { resolve: (accepted: boolean) => void };

/** Pide confirmación con app-confirm-dialog (montado una vez en AppComponent). */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly $pending = signal<PendingConfirm | null>(null);

  ask(options: ConfirmOptions): Promise<boolean> {
    this.$pending()?.resolve(false);
    return new Promise((resolve) => this.$pending.set({ ...options, resolve }));
  }

  close(accepted: boolean) {
    const pending = this.$pending();
    this.$pending.set(null);
    pending?.resolve(accepted);
  }
}
