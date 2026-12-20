import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { BrandComponent, IconComponent } from '../../atoms';

export type SetupStepState = 'done' | 'now' | 'pending' | 'soon';

export interface SetupStep {
  label: string;
  state: SetupStepState;
  /** Ruta del paso; sin ella el paso no se puede abrir (por ejemplo, uno ya cerrado). */
  link?: string;
  /** Texto bajo el nombre del paso (por ejemplo, quién lo completa); por defecto «Próximamente» en los pasos `soon`. */
  caption?: string;
}

/** Una parte de un paso (por ejemplo «Voluntarios» y «Carros» del paso 2), como pestañas sobre el contenido. */
export interface SetupSubstep {
  label: string;
  link: string;
  current: boolean;
  done: boolean;
}

/**
 * Puesta en marcha (T-157, docs/diseno/mockups-canvas/innovacion/PuestaEnMarcha.dc.html): panel oscuro a la izquierda
 * con el título, el cuerpo, la barra de avance («N de 6 pasos listos») y los pasos; al centro «Paso N de M», el
 * contenido y el pie con «Atrás», «Guardar y seguir» y «Puedes dejarlo y retomarlo cuando quieras». La ayuda
 * ([tplAside]) va a la derecha en pantallas anchas y bajo el contenido en las demás.
 * En el celular y la tablet el panel queda arriba, sin la lista de pasos.
 * Espacios: contenido, [tplStepMeta] (junto a «Paso N de M», por ejemplo el responsable), [tplFooter], [tplAside].
 */
@Component({
  selector: 'app-tpl-setup-wizard',
  imports: [IonContent, RouterLink, NgTemplateOutlet, BrandComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <ion-content>
      <div class="flex min-h-full flex-col lg:flex-row">
        <aside class="bg-night text-paper pt-safe flex shrink-0 flex-col gap-4 px-5 py-5 lg:w-95 lg:gap-4.5 lg:px-6 lg:py-7" aria-label="Avance de la puesta en marcha">
          <app-brand variant="tablero-blanco" [width]="104" />
          <div class="flex flex-col gap-1">
            <h1 class="font-display text-screen-title font-bold">{{ $title() }}</h1>
            @if ($subtitle(); as subtitle) {
              <p class="text-body text-night-muted">{{ subtitle }}</p>
            }
          </div>
          <div class="flex flex-col gap-2">
            <div class="bg-night-line h-2.5 overflow-hidden rounded-full" role="progressbar" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="$progress()" aria-label="Avance de la puesta en marcha">
              <div class="bg-alarm h-full rounded-full transition-all" [style.width.%]="$progress()"></div>
            </div>
            <p class="text-body">{{ $doneCount() }} de {{ $steps().length }} pasos listos{{ $allDone() ? ' · su cuerpo ya está operando' : '' }}</p>
          </div>

          <nav class="hidden lg:block" aria-label="Pasos de la puesta en marcha">
            <ol class="flex flex-col gap-1.5">
              @for (step of $steps(); track step.label; let i = $index) {
                <li>
                  @if (step.link && step.state !== 'now') {
                    <a class="rounded-tile min-h-touch hover:bg-night-2 active:bg-night-2 flex items-center gap-3 border border-transparent px-3 py-2" [routerLink]="step.link">
                      <ng-container *ngTemplateOutlet="row; context: { $implicit: step, index: i }" />
                    </a>
                  } @else {
                    <div
                      class="rounded-tile min-h-touch flex items-center gap-3 border px-3 py-2"
                      [class]="step.state === 'now' ? 'border-alarm bg-night-3' : 'border-transparent'"
                      [attr.aria-current]="step.state === 'now' ? 'step' : null">
                      <ng-container *ngTemplateOutlet="row; context: { $implicit: step, index: i }" />
                    </div>
                  }
                </li>
              }
            </ol>
          </nav>
        </aside>

        <ng-template #row let-step let-i="index">
          <span class="text-caption flex size-6.5 shrink-0 items-center justify-center rounded-full font-bold" [class]="badge(step.state)">
            @if (step.state === 'done') {
              <app-icon name="check" [size]="15" [strokeWidth]="3" />
              <span class="sr-only">Listo:</span>
            } @else {
              {{ i + 1 }}
            }
          </span>
          <span class="flex min-w-0 flex-col">
            <span class="text-body-lg" [class]="step.state === 'now' ? 'text-cream font-bold' : step.state === 'soon' ? 'text-night-muted' : 'text-paper'">{{ step.label }}</span>
            @if (step.caption ?? (step.state === 'soon' ? 'Próximamente' : null); as caption) {
              <span class="text-caption text-night-muted">{{ caption }}</span>
            }
          </span>
        </ng-template>

        <div class="flex min-w-0 grow flex-col xl:flex-row">
          <section class="flex min-w-0 grow flex-col gap-5 px-5 py-6 md:px-10 md:py-8">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
              @if ($current(); as current) {
                <p class="text-caption text-muted-foreground">Paso {{ current }} de {{ $steps().length }}</p>
              }
              <ng-content select="[tplStepMeta]" />
            </div>
            @if ($substeps().length) {
              <nav class="border-border -mt-2 flex gap-1 overflow-x-auto border-b" aria-label="Partes de este paso">
                @for (sub of $substeps(); track sub.link) {
                  <a
                    class="text-body-lg min-h-touch -mb-px flex shrink-0 items-center gap-2 border-b-2 px-3"
                    [class]="sub.current ? 'border-primary text-foreground font-bold' : 'text-muted-foreground hover:text-foreground border-transparent'"
                    [routerLink]="sub.link"
                    [attr.aria-current]="sub.current ? 'page' : null">
                    @if (sub.done) {
                      <app-icon class="text-success" name="circle-check" [size]="18" [strokeWidth]="2.4" />
                      <span class="sr-only">Listo:</span>
                    }
                    {{ sub.label }}
                  </a>
                }
              </nav>
            }
            <ng-content />
            <div class="pb-safe mt-auto flex flex-col gap-2 pt-2">
              <div class="flex flex-col-reverse gap-3 md:flex-row md:items-center"><ng-content select="[tplFooter]" /></div>
              @if ($current()) {
                <p class="text-caption text-muted-foreground">Puedes dejarlo y retomarlo cuando quieras.</p>
              }
            </div>
          </section>
          <aside class="border-border flex flex-col gap-3.5 border-t px-5 py-6 empty:hidden md:px-10 xl:w-75 xl:shrink-0 xl:border-t-0 xl:border-l xl:px-6 xl:py-8">
            <ng-content select="[tplAside]" />
          </aside>
        </div>
      </div>
    </ion-content>
  `,
})
export class TplSetupWizardComponent {
  readonly $title = input.required<string>({ alias: 'title' });
  /** Bajo el título: el cuerpo y cuándo empezó («Cuerpo de Bomberos de Ñuñoa · empezó hoy 09:10»). */
  readonly $subtitle = input<string | null>(null, { alias: 'subtitle' });
  readonly $steps = input.required<SetupStep[]>({ alias: 'steps' });
  readonly $substeps = input<SetupSubstep[]>([], { alias: 'substeps' });

  protected readonly $current = computed(() => this.$steps().findIndex((step) => step.state === 'now') + 1);
  protected readonly $doneCount = computed(() => this.$steps().filter((step) => step.state === 'done').length);
  protected readonly $allDone = computed(() => this.$doneCount() === this.$steps().length);
  protected readonly $progress = computed(() => Math.round((this.$doneCount() / this.$steps().length) * 100));

  protected badge(state: SetupStepState): string {
    if (state === 'done') return 'bg-signal text-night';
    if (state === 'now') return 'bg-alarm text-night';
    return 'border-night-muted text-night-muted border';
  }
}
