import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { BrandComponent, IconComponent, ProgressBarComponent } from '../../atoms';

export type SetupStepState = 'done' | 'now' | 'pending' | 'soon';

export interface SetupStep {
  label: string;
  state: SetupStepState;
  /** Ruta del paso; sin ella el paso no se puede abrir (por ejemplo, uno ya cerrado). */
  link?: string;
  /** Texto bajo el nombre del paso; por defecto «Próximamente» en los pasos `soon`. */
  caption?: string;
}

/**
 * Configurar el cuerpo (docs/diseno/pantallas/ingreso/escritorio-03-configurar-el-cuerpo.jpg): encabezado con el
 * logo de tablero, título y avance; pasos a la izquierda, contenido al centro y ayuda a la derecha.
 * En el celular y la tablet la lista de pasos se oculta (queda «Paso N de M» arriba) y la ayuda va bajo el contenido.
 * Espacios: contenido, [tplAside], [tplFooter].
 */
@Component({
  selector: 'app-tpl-setup-wizard',
  imports: [IonContent, RouterLink, NgTemplateOutlet, BrandComponent, IconComponent, ProgressBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <header class="pt-safe bg-card border-border shrink-0 border-b">
      <div class="flex min-h-16 items-center gap-3.5 px-4 md:px-6">
        <app-brand variant="tablero-claro" [width]="120" />
        <span class="bg-border hidden h-8 w-px md:block" aria-hidden="true"></span>
        <h1 class="font-display text-card-title hidden min-w-0 truncate font-bold md:block">{{ $title() }}</h1>
        <span class="grow"></span>
        <span class="text-body text-muted-foreground shrink-0">Paso {{ $current() }} de {{ $steps().length }}</span>
        <span class="hidden w-50 shrink-0 lg:block"><app-progress-bar [value]="$progress()" [label]="'Avance de la configuración'" /></span>
      </div>
    </header>

    <ion-content>
      <div class="flex min-h-full">
        <nav class="border-border hidden w-75 shrink-0 flex-col gap-1.5 border-r px-5 py-6 lg:flex" aria-label="Pasos de la configuración">
          <ol class="flex flex-col gap-1.5">
            @for (step of $steps(); track step.label; let i = $index) {
              <li>
                @if (step.link && step.state !== 'now') {
                  <a class="rounded-tile min-h-touch active:bg-muted flex items-center gap-3 p-3 hover:bg-muted" [routerLink]="step.link">
                    <ng-container *ngTemplateOutlet="row; context: { $implicit: step, index: i }" />
                  </a>
                } @else {
                  <div class="rounded-tile flex items-center gap-3 p-3" [class.bg-primary-muted]="step.state === 'now'" [attr.aria-current]="step.state === 'now' ? 'step' : null">
                    <ng-container *ngTemplateOutlet="row; context: { $implicit: step, index: i }" />
                  </div>
                }
              </li>
            }
          </ol>
        </nav>

        <ng-template #row let-step let-i="index">
          <span class="text-body flex size-7.5 shrink-0 items-center justify-center rounded-full font-bold" [class]="badge(step.state)">
            @if (step.state === 'done') {
              <app-icon name="check" [size]="16" [strokeWidth]="3" />
              <span class="sr-only">Listo:</span>
            } @else {
              {{ i + 1 }}
            }
          </span>
          <span class="flex flex-col">
            <span class="text-body-lg" [class]="step.state === 'now' ? 'text-primary-muted-foreground font-bold' : step.state === 'done' ? 'text-foreground' : 'text-muted-foreground'">
              {{ step.label }}
            </span>
            @if (step.caption ?? (step.state === 'soon' ? 'Próximamente' : null); as caption) {
              <span class="text-caption text-muted-foreground">{{ caption }}</span>
            }
          </span>
        </ng-template>

        <div class="flex min-w-0 grow flex-col xl:flex-row">
          <section class="flex min-w-0 grow flex-col gap-6 px-5 py-6 md:px-8 md:py-7">
            <ng-content />
            <div class="pb-safe mt-auto flex flex-col-reverse gap-3 pt-2 md:flex-row md:items-center"><ng-content select="[tplFooter]" /></div>
          </section>
          <aside class="border-border flex flex-col gap-3.5 border-t px-5 py-6 md:px-8 xl:w-75 xl:shrink-0 xl:border-t-0 xl:border-l xl:px-6 xl:py-7">
            <ng-content select="[tplAside]" />
          </aside>
        </div>
      </div>
    </ion-content>
  `,
})
export class TplSetupWizardComponent {
  readonly $title = input.required<string>({ alias: 'title' });
  readonly $steps = input.required<SetupStep[]>({ alias: 'steps' });

  protected readonly $current = computed(() => this.$steps().findIndex((step) => step.state === 'now') + 1);
  protected readonly $progress = computed(() => Math.round((this.$current() / this.$steps().length) * 100));

  protected badge(state: SetupStepState): string {
    if (state === 'done') return 'bg-success text-primary-foreground';
    if (state === 'now') return 'bg-primary text-primary-foreground';
    return 'border-inactive text-muted-foreground border-2';
  }
}
