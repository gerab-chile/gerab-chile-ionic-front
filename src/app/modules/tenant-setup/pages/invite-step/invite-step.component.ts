import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { RolesService, UsersService } from 'src/app/modules/admin/data-access';
import { adminErrorMessage } from 'src/app/modules/admin/shared/admin-error-message';
import {
  ButtonComponent,
  FieldComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  ToastService,
  TplSetupWizardComponent,
} from 'src/ui';
import { companyLabel, FirefighterDto, FirefightersService, nextSetupStep, SetupProgressService, setupStepLink, TenantStructureService } from '../../data-access';
import { StepAssigneeComponent } from '../../ui/step-assignee/step-assignee.component';
import { AccessLinksComponent } from '../../ui/access-links/access-links.component';

interface Invitation {
  name: string;
  email: string;
  role: string;
}

/**
 * Paso 7 · Invitar a los voluntarios (POST /users): cada persona recibe un correo con un código para crear su contraseña.
 * Si se elige un voluntario del paso 4, la cuenta queda ligada a él (PATCH /firefighters/{id} { userCode }): sin eso
 * no le llegan las alarmas (contrato 08).
 */
@Component({
  selector: 'app-invite-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    StepAssigneeComponent,
    AccessLinksComponent,
    ReactiveFormsModule,
    RouterLink,
    TplSetupWizardComponent,
    HeadingComponent,
    FieldComponent,
    InputComponent,
    SelectComponent,
    NoticeComponent,
    SectionLabelComponent,
    ButtonComponent,
    IconComponent,
  ],
  template: `
    <app-tpl-setup-wizard title="Puesta en marcha" [subtitle]="$subtitle()" [steps]="$steps()" [substeps]="$substeps()">
      <app-step-assignee tplStepMeta step="INVITATIONS" label="Acceso a la app" />
      <div class="flex flex-col gap-1.5">
        <h2 app-heading level="alarm-title">Acceso a la app</h2>
        <p class="text-body-lg text-muted-foreground max-w-2xl">Los voluntarios entran con su enlace personal por WhatsApp. A quienes configuran contigo, invítalos por correo con su cargo.</p>
      </div>

      <app-access-links />

      <div class="flex max-w-2xl flex-col gap-1">
        <app-section-label>Invitar por correo con un cargo</app-section-label>
        <p class="text-body text-muted-foreground">Cada persona recibe un correo con un código para crear su contraseña y entrar con el cargo que le asignes.</p>
      </div>

      <form id="invite-form" class="flex max-w-2xl flex-col gap-4" [formGroup]="form" (ngSubmit)="invite()" novalidate>
        <app-field
          label="Voluntario (recomendado)"
          for="invite-firefighter"
          [hint]="$withoutAccount().length ? $withoutAccount().length + ' voluntarios aún sin cuenta. Elegirlo liga la cuenta y le llegan las alarmas.' : 'Todos los voluntarios del paso 4 ya tienen cuenta.'">
          <select app-select id="invite-firefighter" formControlName="firefighterId" (change)="pickFirefighter()">
            <option [ngValue]="null">Sin voluntario (personal de la central u otro)</option>
            @for (firefighter of $withoutAccount(); track firefighter.id) {
              <option [ngValue]="firefighter.id">{{ firefighter.name }} {{ firefighter.fatherLastName }} · {{ companyOf(firefighter) }}</option>
            }
          </select>
        </app-field>
        <div class="grid gap-4 md:grid-cols-2">
          <app-field label="Nombre" for="invite-name" [error]="error('name')">
            <input app-input id="invite-name" formControlName="name" autocomplete="off" [invalid]="!!error('name')" />
          </app-field>
          <app-field label="Apellido paterno" for="invite-father" [error]="error('fatherLastName')">
            <input app-input id="invite-father" formControlName="fatherLastName" autocomplete="off" [invalid]="!!error('fatherLastName')" />
          </app-field>
        </div>
        <app-field label="Correo" for="invite-email" [error]="error('email')">
          <input app-input id="invite-email" type="email" formControlName="email" autocomplete="off" inputmode="email" [invalid]="!!error('email')" />
        </app-field>
        <app-field label="Cargo" for="invite-role" [error]="error('roleId')">
          <select app-select id="invite-role" formControlName="roleId" [invalid]="!!error('roleId')">
            <option [ngValue]="null" disabled>Elige un cargo</option>
            @for (role of $assignableRoles(); track role.id) {
              <option [ngValue]="role.id">{{ role.name }}</option>
            }
          </select>
        </app-field>

        @if ($error()) {
          <app-notice variant="critical">{{ $error() }}</app-notice>
        }
        <div>
          <button app-button type="submit" variant="tonal" [loading]="$sending()">
            <app-icon name="mail" [size]="18" />
            Enviar invitación
          </button>
        </div>
      </form>

      @if ($invited().length) {
        <section class="flex max-w-2xl flex-col gap-2" aria-labelledby="invited-title">
          <app-section-label id="invited-title">Invitaciones enviadas</app-section-label>
          <ul class="bg-card border-border rounded-card flex flex-col border">
            @for (person of $invited(); track person.email) {
              <li class="border-border flex min-h-14 items-center gap-3 border-t px-4.5 py-3 first:border-t-0">
                <app-icon class="text-success" name="circle-check" [size]="20" />
                <span class="flex min-w-0 grow flex-col">
                  <span class="text-body truncate font-bold">{{ person.name }} · {{ person.role }}</span>
                  <span class="text-caption text-muted-foreground truncate">{{ person.email }}</span>
                </span>
              </li>
            }
          </ul>
        </section>
      }

      <ng-container tplFooter>
        <a app-button variant="outline" routerLink="/tenant-setup/vehicles">Atrás</a>
        <p class="text-body text-muted-foreground grow">{{ $summary() }}</p>
        <button app-button type="button" size="lg" (click)="finish()">
          Guardar y seguir
          <app-icon name="chevron-right" [size]="20" [strokeWidth]="2.4" />
        </button>
      </ng-container>

      <ng-container tplAside>
        <app-section-label>Así se usa</app-section-label>
        <p class="text-body">El código del correo vence. Si alguien no alcanza a usarlo, envíale uno nuevo desde Administración › Usuarios.</p>
        <div class="rounded-tile border-border bg-background flex flex-col gap-2 border p-3.5">
          <p class="text-body font-bold">¿Son muchos?</p>
          <p class="text-body text-muted-foreground">Invita ahora a quienes configurarán el cuerpo contigo. Al resto puedes invitarlo después desde Usuarios.</p>
        </div>
      </ng-container>
    </app-tpl-setup-wizard>
  `,
})
export class InviteStepComponent {
  readonly #progress = inject(SetupProgressService);
  readonly #users = inject(UsersService);
  readonly #roles = inject(RolesService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);

  readonly roles = rxResource({ stream: () => this.#roles.options() });
  readonly #firefighters = inject(FirefightersService);
  readonly #structure = inject(TenantStructureService);
  /** Voluntarios del paso 4 sin cuenta (GET /firefighters?withoutAccount=true). */
  readonly withoutAccount = rxResource({ stream: () => this.#firefighters.list({ page: 1, perPage: 100, withoutAccount: true }) });
  readonly $withoutAccount = computed(() => this.withoutAccount.value()?.data ?? []);
  readonly companies = rxResource({ stream: () => this.#structure.companies() });
  // OWNER es del administrador del cuerpo: el backend no deja asignarlo.
  readonly $assignableRoles = computed(() => (this.roles.value() ?? []).filter((role) => role.code !== 'OWNER'));

  readonly $steps = computed(() => this.#progress.steps('invite'));
  readonly $substeps = computed(() => this.#progress.substeps('invite'));
  readonly $subtitle = this.#progress.$subtitle;
  readonly $sending = signal(false);
  readonly $error = signal<string | null>(null);
  readonly $invited = signal<Invitation[]>([]);
  readonly $summary = computed(() => {
    const count = this.$invited().length;
    if (!count) return 'Puedes invitar a más personas después, desde Usuarios.';
    return count === 1 ? '1 invitación enviada' : `${count} invitaciones enviadas`;
  });

  readonly form = inject(FormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    fatherLastName: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    roleId: [null as number | null, Validators.required],
    firefighterId: [null as string | null],
  });

  companyOf(firefighter: FirefighterDto): string {
    const company = this.companies.value()?.find((c) => c.id === firefighter.companyId);
    return company ? `${companyLabel(company.number)} Cía` : '';
  }

  /** Elegir al voluntario llena su nombre (se puede corregir). */
  pickFirefighter() {
    const firefighter = this.$withoutAccount().find((f) => f.id === this.form.controls.firefighterId.value);
    if (firefighter) this.form.patchValue({ name: firefighter.name, fatherLastName: firefighter.fatherLastName });
  }

  invite() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const { name, fatherLastName, email, roleId, firefighterId } = this.form.getRawValue();
    const input = { name: name!.trim(), fatherLastName: fatherLastName!.trim(), email: email!.trim().toLowerCase(), roleIds: [roleId!] };
    const role = this.$assignableRoles().find((r) => r.id === roleId)?.name ?? '';
    this.$error.set(null);
    this.$sending.set(true);
    this.#users.create(input).subscribe({
      next: ({ code }) => {
        const done = (linked: boolean) => {
          this.$sending.set(false);
          this.$invited.update((list) => [...list, { name: `${input.name} ${input.fatherLastName}`, email: input.email, role }]);
          this.#toast.show(linked ? `Invitación enviada a ${input.email}. Quedó ligada a su voluntario.` : `Invitación enviada a ${input.email}.`);
          this.form.reset({ name: '', fatherLastName: '', email: '', roleId, firefighterId: null });
          this.withoutAccount.reload();
        };
        if (!firefighterId) return done(false);
        this.#firefighters.update(firefighterId, { userCode: code }).subscribe({
          next: () => done(true),
          error: () => {
            done(false);
            this.#toast.show('La cuenta se creó, pero no se pudo ligar al voluntario. Lígala desde «Voluntarios».', 'warning');
          },
        });
      },
      error: (error) => {
        this.$sending.set(false);
        this.$error.set(adminErrorMessage(error, 'No pudimos enviar la invitación. Inténtalo de nuevo.'));
      },
    });
  }

  finish() {
    this.#progress.markDone('invite');
    this.#router.navigateByUrl(setupStepLink(nextSetupStep('invite')!));
  }

  error(name: keyof typeof this.form.controls): string | null {
    const control = this.form.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return name === 'roleId' ? 'Elige un cargo.' : 'Este dato es obligatorio.';
    if (control.hasError('email')) return 'Revisa el correo (ejemplo: nombre@cuerpo.cl).';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }
}
