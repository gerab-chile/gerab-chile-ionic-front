import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { IconComponent } from '../../atoms';
import { StepIndicatorComponent } from '../../molecules';

/**
 * Paso de ingreso y puesta en marcha (celular, claro): volver + pasos + título + descripción + contenido + acción.
 * Espacios: [tplTitle], [tplDescription], contenido, [tplFooter] (fijo abajo).
 */
@Component({
  selector: 'app-tpl-onboarding-step',
  imports: [IonContent, IconComponent, StepIndicatorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <header class="pt-safe shrink-0">
      <div class="flex h-13 items-center gap-2 px-3">
        <button
          type="button"
          class="flex size-touch items-center justify-center"
          [class.invisible]="!$canGoBack()"
          aria-label="Volver"
          (click)="$back.emit()">
          <app-icon class="ios:hidden" name="arrow-left" />
          <app-icon class="material:hidden" name="chevron-left" [size]="28" [strokeWidth]="2.4" />
        </button>
        <div class="flex grow justify-center">
          @if ($step()) {
            <app-step-indicator [step]="$step()!" [total]="$total()" />
          }
        </div>
        <span class="text-caption text-muted-foreground w-14 pr-1.5 text-right whitespace-nowrap" aria-hidden="true">
          @if ($step()) {
            {{ $step() }} de {{ $total() }}
          }
        </span>
      </div>
    </header>

    <ion-content>
      <div class="flex flex-col gap-5.5 px-5 py-2">
        <div class="flex flex-col gap-2">
          <ng-content select="[tplTitle]" />
          <div class="text-body-lg text-muted-foreground"><ng-content select="[tplDescription]" /></div>
        </div>
        <ng-content />
      </div>
    </ion-content>

    <footer class="pb-safe shrink-0 px-5 pt-3">
      <div class="flex flex-col gap-2.5 pb-4"><ng-content select="[tplFooter]" /></div>
    </footer>
  `,
})
export class TplOnboardingStepComponent {
  /** Paso actual (1 a total). Sin paso no se muestran los puntos (ingreso con RUT, código). */
  readonly $step = input<number | null>(null, { alias: 'step' });
  readonly $total = input<number>(3, { alias: 'total' });
  readonly $canGoBack = input<boolean>(true, { alias: 'canGoBack' });
  readonly $back = output<void>({ alias: 'back' });
}
