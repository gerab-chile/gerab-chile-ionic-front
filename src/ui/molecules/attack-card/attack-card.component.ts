import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ChipComponent, IconComponent, SectionLabelComponent } from '../../atoms';
import { AttackCard, AttackCardItem, bySeverity, constructionLine, PREMISES_SEVERITY_ICON, PREMISES_SEVERITY_TEXT } from './attack-card';

type Row = Readonly<{ id: string; icon: string; tone: string; title: string; detail: string | null; label: string }>;

/**
 * Ficha del lugar en la tarjeta de ataque (contrato 30, mockup `tablet-carro-02`): accesos y riesgos («Pasaje angosto ·
 * La escala Q-1 entra solo por [CALLE B]»), la construcción («2 pisos · adobe y madera»), los planos y las notas desde
 * terreno «Sin revisar». Lo más grave primero; la gravedad va con ícono de forma distinta y texto para el lector, nunca
 * solo con color. Va entre los grifos cercanos y las primeras medidas. `null` (emergencia sin ubicación) no muestra
 * nada; sin ficha, «Sin ficha del lugar». `noteAction` suma «Agregar nota del lugar» (`addNote`); tocar un plano emite
 * `fileOpened` con su `fileId` (la app pide la URL firmada al abrirlo).
 */
@Component({
  selector: 'app-attack-card',
  imports: [NgTemplateOutlet, ChipComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'empty:hidden' },
  template: `
    @if ($card(); as card) {
      <section class="flex flex-col gap-2" aria-labelledby="attack-card-title">
        <h2 id="attack-card-title"><app-section-label>Ficha del lugar</app-section-label></h2>

        @if ($empty()) {
          <p class="text-body text-muted-foreground flex items-center gap-2 py-1">
            <app-icon name="info" [size]="18" />
            Sin ficha del lugar.
          </p>
        } @else {
          <ul class="flex flex-col gap-1">
            @for (row of $rows(); track row.id) {
              <li class="flex items-start gap-3 py-1.5" [attr.aria-label]="row.label">
                <ng-container *ngTemplateOutlet="content; context: { $implicit: row }" />
              </li>
            }
            @for (note of $notes(); track note.id) {
              <li class="flex items-start gap-3 py-1.5" [attr.aria-label]="'Nota sin revisar. ' + row(note).label">
                <ng-container *ngTemplateOutlet="content; context: { $implicit: row(note) }" />
                <app-chip variant="warning" class="mt-0.5" aria-hidden="true">Sin revisar</app-chip>
              </li>
            }
          </ul>

          @if ($files().length) {
            <ul class="flex flex-wrap gap-2">
              @for (file of $files(); track file.fileId) {
                <li>
                  <button type="button" class="border-border bg-card text-body min-h-touch active:bg-muted flex items-center gap-2 rounded-full border px-4" (click)="$fileOpened.emit(file.fileId)">
                    <app-icon [name]="file.contentType.startsWith('image/') ? 'image' : 'file-text'" [size]="18" />
                    {{ file.name }}
                  </button>
                </li>
              }
            </ul>
          }
        }

        @if (card.frozenAt) {
          <p class="text-caption text-muted-foreground">Ficha como estaba al cierre de la emergencia.</p>
        }

        @if ($noteAction()) {
          <button type="button" class="text-body text-accent min-h-touch active:bg-muted -mx-2 flex items-center gap-2 self-start rounded-lg px-2 font-bold" (click)="$addNote.emit()">
            <app-icon name="message-square-plus" [size]="20" />
            Agregar nota del lugar
          </button>
        }
      </section>
    }

    <ng-template #content let-row>
      <app-icon class="pt-0.5" [class]="row.tone" [name]="row.icon" [size]="$compact() ? 20 : 22" />
      <span class="flex min-w-0 grow flex-col" aria-hidden="true">
        <span class="font-bold" [class]="$compact() ? 'text-body' : 'text-body-lg'">{{ row.title }}</span>
        @if (row.detail) {
          <span class="text-muted-foreground" [class]="$compact() ? 'text-caption' : 'text-body'">{{ row.detail }}</span>
        }
      </span>
    </ng-template>
  `,
})
export class AttackCardComponent {
  readonly $card = input.required<AttackCard | null>({ alias: 'card' });
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  readonly $noteAction = input(false, { alias: 'noteAction', transform: booleanAttribute });
  readonly $addNote = output<void>({ alias: 'addNote' });
  readonly $fileOpened = output<string>({ alias: 'fileOpened' });

  /** Solo las notas sin revisar: una aprobada ya está en la ficha y una descartada no se muestra. */
  protected readonly $notes = computed(() => bySeverity(this.$card()?.fieldNotes.filter((note) => note.reviewStatus === 'PENDING') ?? []));

  protected readonly $rows = computed<Row[]>(() => {
    const card = this.$card();
    if (!card) return [];
    const items = bySeverity([...card.areaItems, ...card.premises.flatMap((premises) => premises.items)]).map((item) => this.row(item));
    const buildings = card.premises.map((premises): Row => {
      const detail = constructionLine(premises);
      const title = premises.name ?? (detail ? 'Construcción' : premises.address);
      return { id: `premises-${premises.id}`, icon: 'building-2', tone: 'text-muted-foreground', title, detail: detail ?? (premises.name ? premises.address : null), label: [title, detail].filter(Boolean).join('. ') };
    });
    return [...items, ...buildings];
  });

  protected readonly $files = computed(() => this.$card()?.premises.flatMap((premises) => premises.files) ?? []);
  protected readonly $empty = computed(() => !this.$rows().length && !this.$notes().length && !this.$files().length);

  protected row(item: AttackCardItem): Row {
    const icon = PREMISES_SEVERITY_ICON[item.severity];
    const label = [PREMISES_SEVERITY_TEXT[item.severity], item.title, item.detail].filter(Boolean).join('. ');
    return { id: item.id, icon: icon.name, tone: icon.tone, title: item.title, detail: item.detail, label };
  }
}
