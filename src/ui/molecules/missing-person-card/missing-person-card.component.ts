import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ChipComponent, ChipVariant, IconComponent, SignedImageComponent } from '../../atoms';

/** Una línea de la ficha: «Ropa · Chaleco azul, pantalón gris». */
export type MissingPersonCardRow = Readonly<{ label: string; value: string }>;

/**
 * Lo que muestra la tarjeta, ya en palabras (los textos los arma `src/app/shared/missing-persons`).
 * `sensitive` es null cuando quien mira no tiene permiso o la ficha no tiene datos sensibles.
 */
export type MissingPersonCardView = Readonly<{
  title: string;
  summary: string;
  /** El hallazgo (contrato 26): «Encontrada con vida», «Hallazgo registrado»… null mientras se busca. */
  status?: Readonly<{ text: string; variant: ChipVariant }> | null;
  rows: readonly MissingPersonCardRow[];
  sensitive: readonly MissingPersonCardRow[] | null;
  sensitiveHidden: boolean;
  purged: string | null;
  /** La foto (contrato 29): una URL firmada que vence; la imagen pide otra con `fileId`. */
  photo?: Readonly<{ src: string; expiresAt: string | null; fileId: string }> | null;
}>;

/**
 * Ficha de la persona buscada (contrato 23): quién es, cómo se ve y dónde la vieron por última vez. Los datos médicos y
 * de contacto van aparte, con candado, la foto (si hay) va a la izquierda, y solo si quien mira tiene permiso; si existen y no puede verlos, se dice. Las
 * acciones (editar, quitar) se proyectan con `[cardActions]`. `compact` es para la alarma y la tablet.
 */
@Component({
  selector: 'app-missing-person-card',
  imports: [ChipComponent, IconComponent, SignedImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-3 border p-4' },
  template: `
    @let person = $person();
    <!-- En una columna angosta, las acciones bajan de línea en vez de apretar el nombre. -->
    <div class="flex flex-wrap items-start gap-3">
      @if (person.photo; as photo) {
        <app-signed-image class="rounded-tile border-border shrink-0 border" [class]="$compact() ? 'size-16' : 'size-24'" [alt]="'Foto de ' + person.title" [src]="photo.src" [expiresAt]="photo.expiresAt" [fileId]="photo.fileId">
          <app-icon name="user-search" [size]="22" />
        </app-signed-image>
      } @else {
        <span class="bg-info-muted text-info flex size-10 shrink-0 items-center justify-center rounded-full" aria-hidden="true">
          <app-icon name="user-search" [size]="22" />
        </span>
      }
      <div class="flex min-w-40 grow basis-0 flex-col">
        <h3 class="font-bold" [class]="$compact() ? 'text-body' : 'text-body-lg'">{{ person.title }}</h3>
        @if (person.summary) {
          <p class="text-muted-foreground" [class]="$compact() ? 'text-caption' : 'text-body'">{{ person.summary }}</p>
        }
        @if (person.status; as status) {
          <app-chip class="mt-1 self-start" [variant]="status.variant" dot>{{ status.text }}</app-chip>
        }
      </div>
      <ng-content select="[cardActions]" />
    </div>

    @if (person.purged) {
      <p class="text-body text-muted-foreground">{{ person.purged }}</p>
    }

    @if (person.rows.length) {
      <dl class="flex flex-col gap-2">
        @for (row of person.rows; track row.label) {
          <div class="flex flex-col">
            <dt class="text-caption text-muted-foreground">{{ row.label }}</dt>
            <dd [class]="$compact() ? 'text-body' : 'text-body-lg'">{{ row.value }}</dd>
          </div>
        }
      </dl>
    }

    @if (person.sensitive?.length) {
      <div class="border-border flex flex-col gap-2 border-t pt-3">
        <p class="text-caption text-muted-foreground flex items-center gap-1.5">
          <app-icon name="lock" [size]="14" />
          Datos médicos y de contacto · solo para quien tiene permiso
        </p>
        <dl class="flex flex-col gap-2">
          @for (row of person.sensitive; track row.label) {
            <div class="flex flex-col">
              <dt class="text-caption text-muted-foreground">{{ row.label }}</dt>
              <dd class="text-body">{{ row.value }}</dd>
            </div>
          }
        </dl>
      </div>
    } @else if (person.sensitiveHidden) {
      <p class="border-border text-body text-muted-foreground flex items-center gap-1.5 border-t pt-3">
        <app-icon name="lock" [size]="16" />
        Hay datos médicos y de contacto que no puedes ver.
      </p>
    }
  `,
})
export class MissingPersonCardComponent {
  readonly $person = input.required<MissingPersonCardView>({ alias: 'person' });
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
}
