import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { ChipComponent, ChipVariant, CrestComponent } from '../../atoms';

/**
 * Encabezado de la tablet del carro (`tablet-carro-02..04`, `ingreso/tablet-02..03`): insignia del cuerpo, sigla en IBM
 * Plex Mono, tipo y compañía en Big Shoulders, una línea de detalle («Maquinista: … · 5 a bordo»), el estado del carro
 * (siempre con texto), lo que proyecte la pantalla en [unitHeaderEnd] y la hora.
 */
@Component({
  selector: 'app-unit-header',
  imports: [ChipComponent, CrestComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pt-safe bg-card border-border block shrink-0 border-b' },
  template: `
    <div class="flex min-h-18 flex-wrap items-center gap-x-4 gap-y-2 px-5 py-2 lg:flex-nowrap">
      <app-crest class="shrink-0" [src]="$crestUrl()" [name]="$tenantName()" [size]="44" />
      <div class="flex min-w-0 shrink flex-col">
        <p class="flex min-w-0 items-baseline gap-2.5">
          <span class="text-card-title shrink-0 font-mono">{{ $code() }}</span>
          <span class="font-display text-card-title truncate font-bold">{{ $title() }}</span>
        </p>
        @if ($detail()) {
          <p class="text-caption text-muted-foreground truncate">{{ $detail() }}</p>
        }
      </div>
      @if ($status()) {
        <app-chip [variant]="$statusVariant()" dot class="text-body! shrink-0">{{ $status() }}</app-chip>
      }
      <span class="grow"></span>
      <div class="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2"><ng-content select="[unitHeaderEnd]" /></div>
      <time class="font-mono text-status-code shrink-0 tabular-nums" [attr.datetime]="$now().toISOString()">{{ $clock() }}</time>
    </div>
  `,
})
export class UnitHeaderComponent {
  readonly $tenantName = input<string>('el cuerpo', { alias: 'tenantName' });
  readonly $crestUrl = input<string | null>(null, { alias: 'crestUrl' });
  /** «B-2». */
  readonly $code = input.required<string>({ alias: 'code' });
  /** «Bomba · 2ª Compañía». */
  readonly $title = input.required<string>({ alias: 'title' });
  readonly $detail = input<string | null>(null, { alias: 'detail' });
  /** «En ruta · salió 01:25». */
  readonly $status = input<string | null>(null, { alias: 'status' });
  readonly $statusVariant = input<ChipVariant>('neutral', { alias: 'statusVariant' });

  protected readonly $now = signal(new Date());
  protected readonly $clock = computed(() => this.$now().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }));

  constructor() {
    const timer = setInterval(() => this.$now.set(new Date()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
