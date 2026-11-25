import { booleanAttribute, ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent } from '../../atoms';

/**
 * Franja del MAYDAY (contrato 36): roja de la marca, fija arriba en toda pantalla de la emergencia mientras hay un
 * bombero en peligro. Lleva la palabra «MAYDAY», el ícono de sirena y el cronómetro, nunca solo el color, y «Silencio
 * radial». Tocarla abre el seguimiento (`open`). `compact` es la versión de una línea para listas.
 */
@Component({
  selector: 'app-mayday-banner',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex' },
  template: `
    <button
      type="button"
      class="bg-primary text-primary-foreground rounded-card min-h-touch flex w-full items-center gap-3 px-4 text-left active:brightness-90"
      [class]="$compact() ? 'py-2' : 'py-3'"
      [attr.aria-label]="'MAYDAY. ' + $title() + '. ' + ($detail() ?? '') + ($elapsed() ? '. Hace ' + $elapsed() : '')"
      (click)="$open.emit()">
      <app-icon name="siren" [size]="$compact() ? 22 : 28" [strokeWidth]="2.4" class="shrink-0" />
      <span class="flex min-w-0 grow flex-col">
        <span class="text-body-lg font-bold text-balance">
          <span class="tracking-widest uppercase">{{ $drill() ? 'Simulacro · ' : '' }}MAYDAY</span>
          · {{ $title() }}
        </span>
        @if ($detail() && !$compact()) {
          <span class="text-body">{{ $detail() }}</span>
        }
        @if (!$compact()) {
          <span class="text-body inline-flex items-center gap-1.5 font-bold"><app-icon name="radio" [size]="16" />Silencio radial: solo tráfico de emergencia</span>
        }
      </span>
      @if ($elapsed()) {
        <span class="text-status-code shrink-0 font-mono" role="timer">{{ $elapsed() }}</span>
      }
      <app-icon name="chevron-right" [size]="22" class="shrink-0" />
    </button>
  `,
})
export class MaydayBannerComponent {
  /** «J. Soto (B-1) · atrapado». */
  readonly $title = input.required<string>({ alias: 'title' });
  /** «Acceso A, 2º piso · equipo de rescate: Q-1». */
  readonly $detail = input<string | null>(null, { alias: 'detail' });
  /** «1:20» desde la declaración. */
  readonly $elapsed = input<string | null>(null, { alias: 'elapsed' });
  readonly $drill = input(false, { alias: 'drill', transform: booleanAttribute });
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  readonly $open = output<void>({ alias: 'open' });
}
