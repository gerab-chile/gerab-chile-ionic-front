import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { MyGeneralCallResponseDto } from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';
import { bannerDetail, ContingencyApi, ContingencyBanner, contingencyErrorText, GeneralCallResponse } from 'src/app/shared/contingency';
import { ButtonComponent, ContingencyBannerComponent, IconComponent, ToastService } from 'src/ui';

/**
 * La contingencia en el inicio del voluntario (contrato 40): la franja con el grado y, con un llamado general activo,
 * dónde presentarse y «Voy» / «No puedo» en un toque (gana la última respuesta). Al llegar, se marca en el cuartel.
 */
@Component({
  selector: 'app-home-contingency',
  imports: [ButtonComponent, ContingencyBannerComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($contingency(); as contingency) {
      <app-contingency-banner class="col-span-full" [level]="contingency.level" [name]="contingency.name" [detail]="detail(contingency)" [drill]="contingency.isDrill" />
    }
    @if ($call(); as call) {
      <section class="bg-card border-accent rounded-card col-span-full flex flex-col gap-3 border-2 p-4" aria-labelledby="general-call-title" role="alert">
        <h2 id="general-call-title" class="text-card-title inline-flex items-center gap-2 font-bold">
          <app-icon name="megaphone" [size]="24" class="text-accent" />
          {{ call.isDrill ? 'Simulacro · ' : '' }}Llamado general
        </h2>
        <p class="text-body-lg">{{ call.reportTo === 'STATION' ? 'Preséntate en tu cuartel.' : 'Preséntate en ' + (call.reference ?? 'el punto indicado') + '.' }}{{ call.message ? ' ' + call.message : '' }}</p>
        <div class="grid grid-cols-2 gap-2" role="group" aria-label="Tu respuesta">
          <button app-button type="button" size="lg" [variant]="$answer() === 'GOING' ? 'success' : 'tonal'" [attr.aria-pressed]="$answer() === 'GOING'" [loading]="$sending() === 'GOING'" (click)="respond(call, 'GOING')">
            <app-icon name="check" [size]="20" />
            Voy
          </button>
          <button app-button type="button" size="lg" [variant]="$answer() === 'CANNOT' ? 'primary' : 'tonal'" [attr.aria-pressed]="$answer() === 'CANNOT'" [loading]="$sending() === 'CANNOT'" (click)="respond(call, 'CANNOT')">
            <app-icon name="x" [size]="20" />
            No puedo
          </button>
        </div>
        @if ($answer(); as answer) {
          <p class="text-body text-muted-foreground">{{ answer === 'GOING' ? 'Respondiste «Voy». Al llegar, marca en el cuartel.' : 'Respondiste «No puedo». Puedes cambiarlo.' }}</p>
        }
      </section>
    }
  `,
})
export class HomeContingencyComponent {
  readonly #api = inject(ContingencyApi);
  readonly #toast = inject(ToastService);

  readonly $contingency = input<ContingencyBanner | null>(null, { alias: 'contingency' });
  readonly $call = input<MyGeneralCallResponseDto | null>(null, { alias: 'call' });
  readonly $responded = output<void>({ alias: 'responded' });

  protected readonly $sending = signal<GeneralCallResponse | null>(null);
  readonly #local = signal<GeneralCallResponse | null>(null);
  /** Lo marcado aquí se ve al tiro, antes de que la lectura lo traiga. */
  protected readonly $answer = computed(() => this.#local() ?? this.$call()?.myResponse ?? null);

  protected detail(contingency: ContingencyBanner): string {
    return bannerDetail(contingency);
  }

  protected respond(call: MyGeneralCallResponseDto, response: GeneralCallResponse) {
    if (this.$sending()) return;
    this.$sending.set(response);
    this.#api
      .respond(call.id, response)
      .pipe(finalize(() => this.$sending.set(null)))
      .subscribe({
        next: () => {
          this.#local.set(response);
          this.#toast.show(response === 'GOING' ? 'Respondiste «Voy». La central lo ve.' : 'Respondiste «No puedo».', 'success');
          this.$responded.emit();
        },
        error: (error) => {
          const { code, status } = readApiError(error);
          this.#toast.show(contingencyErrorText(code, status), 'error');
          this.$responded.emit();
        },
      });
  }
}
