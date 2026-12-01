import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { finalize, Observable } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { GuardPerson, NightGuardApi } from 'src/app/shared/night-guard';
import { isoDay } from 'src/app/shared/service-record';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SegmentedComponent, SegmentedOption, SelectComponent, ToastService } from 'src/ui';
import { Agreement, BookRef, COMPANY_ROLES, DIRECTORY_ROLES, minutesErrorText } from './minutes';
import { MinutesApi } from './minutes.api';

type OwnerKind = 'FIREFIGHTER' | 'ROLE';
/** Dónde va el acuerdo: el acta y el punto (nuevo o editar en borrador) o solo el seguimiento (acta aprobada). */
export type AgreementTarget = Readonly<{ minutesId: string; itemId: string; book: BookRef; agreement: Agreement | null; followUpOnly?: boolean }>;

/**
 * «Agregar acuerdo» (contrato 46): el texto listo para escribir, el responsable (un voluntario o un cargo, que sigue a
 * quien lo ocupe) y la fecha. Enter guarda. En un acta aprobada solo se cambian la fecha y el responsable.
 */
@Component({
  selector: 'app-agreement-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SegmentedComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$target()" [title]="$title()" [description]="$target()?.agreement ? 'Acuerdo ' + $target()!.agreement!.code : null" (dismiss)="dismiss.emit()">
      <form id="agreement-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @if (!$target()?.followUpOnly) {
          <app-field label="Acuerdo" for="agreement-text" [error]="$textError()" hint="Por ejemplo: cotizar 10 tiras de manguera de 52 mm.">
            <input app-input id="agreement-text" autocomplete="off" maxlength="300" enterkeyhint="next" [value]="$text()" [invalid]="!!$textError()" (input)="$text.set($any($event.target).value)" />
          </app-field>
        }
        <app-segmented label="Responsable" [options]="ownerKinds" [(value)]="$ownerKind" />
        @if ($ownerKind() === 'FIREFIGHTER') {
          <app-field label="Voluntario" for="agreement-person" [error]="$ownerError()">
            <select app-select id="agreement-person" [value]="$personId()" (change)="$personId.set($any($event.target).value)">
              <option value="">Elegir voluntario…</option>
              @for (person of $people(); track person.id) {
                <option [value]="person.id">{{ person.name }}</option>
              }
            </select>
          </app-field>
        } @else {
          <app-field label="Cargo" for="agreement-role" [error]="$ownerError()" hint="Si cambia quien ocupa el cargo, el acuerdo pasa al nuevo.">
            <select app-select id="agreement-role" [value]="$roleCode()" (change)="$roleCode.set($any($event.target).value)">
              <option value="">Elegir cargo…</option>
              @for (role of $roles(); track role.code) {
                <option [value]="role.code">{{ role.label }}</option>
              }
            </select>
          </app-field>
        }
        <app-field label="Plazo" for="agreement-due" [error]="$dueError()">
          <input app-input id="agreement-due" type="date" enterkeyhint="done" [value]="$dueOn()" [invalid]="!!$dueError()" (input)="$dueOn.set($any($event.target).value)" />
        </app-field>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="agreement-form" [loading]="$saving()">Guardar acuerdo</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class AgreementSheetComponent {
  readonly #api = inject(MinutesApi);
  readonly #people = inject(NightGuardApi);
  readonly #toast = inject(ToastService);

  readonly $target = input<AgreementTarget | null>(null, { alias: 'target' });
  readonly saved = output<Agreement>();
  readonly dismiss = output<void>();

  protected readonly ownerKinds: SegmentedOption<OwnerKind>[] = [
    { value: 'FIREFIGHTER', label: 'Una persona' },
    { value: 'ROLE', label: 'Un cargo' },
  ];
  protected readonly $text = signal('');
  protected readonly $ownerKind = signal<OwnerKind>('FIREFIGHTER');
  protected readonly $personId = signal('');
  protected readonly $roleCode = signal('');
  protected readonly $dueOn = signal('');
  protected readonly $textError = signal<string | null>(null);
  protected readonly $ownerError = signal<string | null>(null);
  protected readonly $dueError = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $people = signal<readonly GuardPerson[]>([]);
  protected readonly $roles = computed(() => (this.$target()?.book.kind === 'DIRECTORY' ? DIRECTORY_ROLES : COMPANY_ROLES));
  protected readonly $title = computed(() => {
    const target = this.$target();
    if (!target?.agreement) return 'Agregar acuerdo';
    return target.followUpOnly ? 'Cambiar fecha o responsable' : 'Editar acuerdo';
  });
  #peopleFor: string | null = null;
  #id = crypto.randomUUID();

  constructor() {
    effect(() => {
      const target = this.$target();
      if (!target) return;
      untracked(() => this.#reset(target));
    });
  }

  protected save() {
    const target = this.$target();
    if (!target || this.$saving()) return;
    const text = this.$text().trim();
    const owner = this.$ownerKind() === 'FIREFIGHTER' ? (this.$personId() ? { ownerFirefighterId: this.$personId() } : null) : this.$roleCode() ? { ownerRole: { code: this.$roleCode(), companyId: target.book.companyId } } : null;
    this.$textError.set(target.followUpOnly || text ? null : 'Escribe el acuerdo.');
    this.$ownerError.set(owner ? null : 'Elige el responsable.');
    this.$dueError.set(this.$dueOn() ? null : 'Elige la fecha.');
    if (this.$textError() || this.$ownerError() || this.$dueError()) return;
    const agreement = target.agreement;
    const request: Observable<Agreement> = target.followUpOnly
      ? this.#api.updateAgreement(agreement!.id, { dueOn: this.$dueOn(), ...owner!, version: agreement!.version })
      : this.#api.saveAgreement(target.minutesId, agreement?.id ?? this.#id, { itemId: target.itemId, text, dueOn: this.$dueOn(), ...owner!, ...(agreement ? { version: agreement.version } : {}) });
    this.$saving.set(true);
    this.$error.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (saved) => {
        this.#toast.show(agreement ? `Guardaste el acuerdo ${saved.code}.` : `Agregaste el acuerdo ${saved.code}. Le avisamos al responsable.`, 'success');
        this.saved.emit(saved);
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(minutesErrorText(code, status, details));
      },
    });
  }

  #reset(target: AgreementTarget) {
    const agreement = target.agreement;
    this.#id = crypto.randomUUID();
    this.$text.set(agreement?.text ?? '');
    this.$ownerKind.set(agreement?.owner.kind ?? 'FIREFIGHTER');
    this.$personId.set(agreement?.owner.kind === 'FIREFIGHTER' ? (agreement.owner.firefighterId ?? '') : '');
    this.$roleCode.set(agreement?.owner.kind === 'ROLE' ? (agreement.owner.roleCode ?? '') : '');
    this.$dueOn.set(agreement?.dueOn ?? isoDay(new Date(Date.now() + 14 * 86400_000)));
    this.$textError.set(null);
    this.$ownerError.set(null);
    this.$dueError.set(null);
    this.$error.set(null);
    const key = target.book.companyId ?? 'ALL';
    if (this.#peopleFor !== key) {
      this.#peopleFor = key;
      this.$people.set([]);
      this.#people.people(target.book.companyId ? [target.book.companyId] : []).subscribe({ next: (people) => this.$people.set(people), error: () => undefined });
    }
  }
}
