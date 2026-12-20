import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, of, Subject, switchMap } from 'rxjs';
import { TenantSetupStep } from 'src/app/core/api/operations';
import { readApiError } from 'src/app/core/utils';
import { UsersService } from 'src/app/modules/admin/data-access';
import { AutocompleteComponent, AutocompleteOption, ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, NoticeComponent, ToastService } from 'src/ui';
import { OnboardingService } from '../../data-access/onboarding.service';
import { setupErrorMessage } from '../../data-access/operations-labels';
import { SetupAccess } from '../../data-access/setup-access';
import { SetupProgressService } from '../../data-access/setup-progress.service';

/** Lo que pide cada permiso, en palabras (422 ASSIGNEE_WITHOUT_PERMISSION). */
const PERMISSION_LABELS: Record<string, string> = {
  'tenant-settings:manage': 'administrar la configuración del cuerpo',
  'fleet:manage': 'administrar los carros',
  'personnel:manage': 'administrar a los voluntarios',
  'positions:manage': 'administrar los cargos',
  'users:create-user': 'crear usuarios',
};

/**
 * Responsable de un paso de la puesta en marcha (T-157, contrato 67): «Lo completa Ana Rojas · Cambiar» o «Asignar a
 * alguien». La persona recibe un push (`TENANT_SETUP`) y lo ve en Inicio. Solo quien administra el cuerpo asigna.
 */
@Component({
  selector: 'app-step-assignee',
  imports: [ButtonComponent, IconComponent, FormSheetComponent, FieldComponent, AutocompleteComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-center gap-x-3 gap-y-1' },
  template: `
    <app-icon class="text-muted-foreground" name="user" [size]="18" />
    <span class="text-body">
      @if ($assignee(); as assignee) {
        Lo completa <b>{{ assignee.name ?? 'otra persona' }}</b>
      } @else {
        <span class="text-muted-foreground">Sin responsable</span>
      }
    </span>
    @if (canManage) {
      <button app-button type="button" variant="text" class="-ml-3" (click)="open()">{{ $assignee() ? 'Cambiar' : 'Asignar a alguien' }}</button>
    }

    <app-form-sheet [open]="$open()" [title]="'Quién completa «' + label() + '»'" description="Le llega un aviso al celular y lo ve en su Inicio." (dismiss)="$open.set(false)">
      <app-field label="Persona" for="assignee-search" hint="Busca por nombre. Tiene que poder hacer este paso.">
        <app-autocomplete
          inputId="assignee-search"
          placeholder="Nombre o apellido"
          listLabel="Personas del cuerpo"
          [value]="$query()"
          [options]="$options()"
          [searching]="$searching()"
          [message]="$message()"
          (valueChange)="type($event)"
          (picked)="pick($event)" />
      </app-field>
      @if ($error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <ng-container sheetActions>
        @if ($assignee()) {
          <button app-button type="button" variant="text" class="md:mr-auto" [loading]="$saving()" (click)="remove()">Quitar responsable</button>
        }
        <button app-button type="button" variant="outline" (click)="$open.set(false)">Cancelar</button>
        <button app-button type="button" [disabled]="!$picked()" [loading]="$saving()" (click)="save()">Asignar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class StepAssigneeComponent {
  /** Códigos del paso (el paso 2 tiene voluntarios y carros: se asigna el primero). */
  readonly step = input.required<TenantSetupStep>();
  readonly label = input.required<string>();

  readonly #progress = inject(SetupProgressService);
  readonly #onboarding = inject(OnboardingService);
  readonly #users = inject(UsersService);
  readonly #toast = inject(ToastService);
  readonly canManage = inject(SetupAccess).canManageSettings();

  protected readonly $assignee = computed(() => this.#progress.info(this.step())?.assignee ?? null);
  protected readonly $open = signal(false);
  protected readonly $query = signal('');
  protected readonly $options = signal<AutocompleteOption[]>([]);
  protected readonly $searching = signal(false);
  protected readonly $message = signal<string | null>(null);
  protected readonly $picked = signal<AutocompleteOption | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $error = signal<string | null>(null);
  readonly #search = new Subject<string>();

  constructor() {
    this.#search
      .pipe(
        debounceTime(250),
        switchMap((name) => {
          this.$searching.set(true);
          return this.#users.list({ page: 1, perPage: 8, name, active: true }).pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((page) => {
        this.$searching.set(false);
        if (!page) return this.$message.set('No pudimos buscar. Inténtalo de nuevo.');
        this.$options.set(page.data.map((user) => ({ id: user.code, label: [user.name, user.fatherLastName].filter(Boolean).join(' '), tag: user.email })));
        this.$message.set(page.data.length ? null : 'No hay nadie con ese nombre.');
      });
  }

  open() {
    this.$query.set('');
    this.$options.set([]);
    this.$picked.set(null);
    this.$error.set(null);
    this.$open.set(true);
  }

  type(text: string) {
    this.$query.set(text);
    this.$picked.set(null);
    if (text.trim().length >= 2) this.#search.next(text.trim());
  }

  pick(option: AutocompleteOption) {
    this.$picked.set(option);
    this.$query.set(option.label);
  }

  save() {
    const picked = this.$picked();
    if (!picked || this.$saving()) return;
    this.$saving.set(true);
    this.$error.set(null);
    this.#onboarding.assign(this.step(), picked.id).subscribe({
      next: () => {
        this.$saving.set(false);
        this.$open.set(false);
        this.#toast.show(`${picked.label} recibirá un aviso para completar «${this.label()}».`);
        this.#progress.reload();
      },
      error: (error) => {
        this.$saving.set(false);
        this.$error.set(assignError(error, picked.label));
      },
    });
  }

  remove() {
    this.$saving.set(true);
    this.#onboarding.unassign(this.step()).subscribe({
      next: () => {
        this.$saving.set(false);
        this.$open.set(false);
        this.#progress.reload();
      },
      error: (error) => {
        this.$saving.set(false);
        this.$error.set(setupErrorMessage(error));
      },
    });
  }
}

function assignError(error: unknown, name: string): string {
  const { code, details } = readApiError(error);
  if (code === 'ASSIGNEE_WITHOUT_PERMISSION') {
    const needed = [...new Set(((details['permissions'] as (string | string[])[] | undefined) ?? []).flat())].map((p) => PERMISSION_LABELS[p] ?? p);
    return needed.length
      ? `${name} no puede hacer este paso: le falta permiso para ${new Intl.ListFormat('es', { type: 'disjunction' }).format(needed)}. Dale el cargo en Administración › Usuarios o elige a otra persona.`
      : `${name} no tiene permiso para hacer este paso. Elige a otra persona.`;
  }
  if (code === 'USER_NOT_FOUND') return `${name} ya no tiene una cuenta activa en el cuerpo. Elige a otra persona.`;
  return setupErrorMessage(error);
}
