import { ChangeDetectionStrategy, Component, computed, input, model, output, signal } from '@angular/core';
import { MISSING_PERSON_PROFILE_LABELS } from 'src/app/shared/missing-persons';
import { dismissedText, nextNoneText, outsideText, pct, REASON_ICONS, SearchSuggestion, SearchSuggestions, startText, SuggestionReason, SuggestionSector, terrainText } from 'src/app/shared/searches';
import { ButtonComponent, ChipComponent, ChoiceChipComponent, IconComponent, NoticeComponent, SectionLabelComponent } from 'src/ui';

/** Lo que se decide sobre un sector: el `suggestionId` viaja para que el backend avise si la sugerencia ya cambió. */
export type SuggestionPick = Readonly<{ suggestionId: string; sectorId: string; code: string }>;

/**
 * «Dónde buscar» del tablero (contrato 64): por cada grupo de personas buscadas, el sector que conviene buscar ahora con
 * sus motivos, «Aceptar y asignar equipo» o «Descartar», el orden de los demás sectores (tocar uno lo pone arriba para
 * decidir sobre él), el aviso de lo que cae fuera de los sectores, el punto de partida, el terreno y la fuente. Siempre
 * dice que es una sugerencia de apoyo: la decisión es del mando. Quien no puede dirigir la ve sin botones.
 */
@Component({
  selector: 'app-search-suggestion',
  imports: [ButtonComponent, ChipComponent, ChoiceChipComponent, IconComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    @let data = $suggestions();
    <div class="flex flex-wrap items-center gap-2">
      <app-section-label id="search-suggestion">Dónde buscar</app-section-label>
      <span class="grow"></span>
      @if ($hasRings()) {
        <button app-choice-chip type="button" [selected]="showRings()" [attr.aria-pressed]="showRings()" (click)="showRings.set(!showRings())">Círculos de probabilidad</button>
      }
    </div>
    @if (data) {
      @for (suggestion of data.suggestions; track suggestion.id) {
        @let focus = focused(suggestion);
        <section class="flex flex-col gap-2" [attr.aria-label]="'Sugerencia para ' + who(suggestion)">
          <p class="text-body"><b>{{ who(suggestion) }}</b> · {{ profileLabels[suggestion.profile] }}</p>

          @if (suggestion.status === 'NO_STARTING_POINT') {
            <app-notice variant="info" icon="map-pin">Falta el punto de partida. Marca el último punto visto en la ficha de la persona, o elige un último punto conocido.</app-notice>
            @if (canCommand()) {
              <div class="flex">
                <button app-button type="button" variant="tonal" (click)="changeStart.emit(suggestion.missingPersonIds[0]!)">
                  <app-icon name="map-pin" [size]="18" />
                  Elegir punto de partida
                </button>
              </div>
            }
          } @else {
            @if (focus) {
              <div class="bg-card border-border rounded-card flex flex-col gap-2 border p-3" [class.border-l-4]="focus.isNext" [class.border-l-accent]="focus.isNext">
                <span class="text-caption text-muted-foreground">{{ focus.isNext ? 'Buscar ahora' : 'Sector elegido de la lista' }}</span>
                <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span class="font-display text-screen-title font-bold">{{ focus.code }}</span>
                  <span class="text-body"><b>{{ pct(focus.remaining) }}</b> de lo que queda</span>
                  @if (focus.sector?.working) {
                    <app-chip variant="info">Con equipo</app-chip>
                  }
                  @if (focus.sector?.dismissed) {
                    <app-chip variant="warning">{{ dismissed(focus.sector!) }}</app-chip>
                  }
                </div>
                <ul class="flex flex-col gap-1" aria-label="Motivos">
                  @for (reason of focus.reasons; track reason.code + reason.text) {
                    <li class="text-body flex items-start gap-2">
                      <app-icon [name]="icon(reason)" [size]="18" class="text-muted-foreground mt-0.5 shrink-0" />
                      <span>{{ reason.text }}</span>
                    </li>
                  }
                </ul>
                @if (canCommand()) {
                  <div class="flex flex-wrap gap-2">
                    <button app-button type="button" (click)="accept.emit(pick(suggestion, focus))">
                      <app-icon name="check" [size]="18" />
                      Aceptar y asignar equipo
                    </button>
                    <button app-button type="button" variant="outline" (click)="dismiss.emit(pick(suggestion, focus))">Descartar</button>
                    @if (!focus.isNext && suggestion.next) {
                      <button app-button type="button" variant="text" (click)="select(suggestion, null)">Volver a la sugerencia</button>
                    }
                  </div>
                }
              </div>
            } @else {
              <app-notice variant="info" icon="circle-dot">{{ noneText(suggestion) }}</app-notice>
            }

            @if (suggestion.outsideWarning) {
              <app-notice variant="warning" icon="pentagon">{{ outside(suggestion) }}</app-notice>
            }

            @if (suggestion.sectors.length) {
              <ul class="flex flex-col" [attr.aria-label]="'Orden de los sectores para ' + who(suggestion)">
                @for (sector of suggestion.sectors; track sector.sectorId) {
                  <li>
                    <button
                      type="button"
                      class="border-border min-h-touch active:bg-muted flex w-full flex-col items-start border-t py-1.5 text-left"
                      [attr.aria-current]="focus?.sectorId === sector.sectorId ? 'true' : null"
                      (click)="select(suggestion, sector.sectorId)">
                      <span class="text-body flex w-full items-center gap-2">
                        <span class="text-muted-foreground w-6 font-mono">{{ sector.rank }}.</span>
                        <b class="font-mono">{{ sector.code }}</b>
                        @if (focus?.sectorId === sector.sectorId) {
                          <app-icon name="chevron-left" [size]="16" class="text-accent" />
                        }
                        <span class="bg-muted h-2 min-w-12 grow overflow-hidden rounded-full" aria-hidden="true"><span class="bg-accent block h-full" [style.width.%]="sector.remaining"></span></span>
                        <b>{{ pct(sector.remaining) }}</b>
                      </span>
                      <span class="text-caption text-muted-foreground pl-8">{{ detail(sector) }}</span>
                    </button>
                  </li>
                }
              </ul>
            }
          }

          @if (suggestion.status !== 'NO_STARTING_POINT') {
            <p class="text-caption text-muted-foreground flex flex-wrap items-center gap-x-2">
              <span>Partida: {{ start(suggestion) }}</span>
              @if (canCommand()) {
                <button app-button type="button" variant="text" (click)="changeStart.emit(suggestion.missingPersonIds[0]!)">Cambiar partida o terreno</button>
              }
            </p>
          }
          @if (suggestion.rings.length) {
            <p class="text-caption text-muted-foreground">{{ rings(suggestion) }}</p>
          }
          <p class="text-caption text-muted-foreground" role="status">{{ terrain(suggestion) }}</p>
        </section>
      } @empty {
        <p class="text-caption text-muted-foreground">Nadie está siendo buscado ahora: no hay sugerencia.</p>
      }
      <p class="text-caption text-muted-foreground">
        {{ data.source.text }} Tabla {{ data.tableVersion }}.{{ data.source.attribution ? ' Terreno ' + data.source.attribution + '.' : '' }}
      </p>
    } @else {
      <p class="text-caption text-muted-foreground" role="status">Cargando la sugerencia…</p>
    }
  `,
})
export class SearchSuggestionComponent {
  readonly $suggestions = input<SearchSuggestions | null>(null, { alias: 'suggestions' });
  /** missingPersonId → nombre, para «Para quién». */
  readonly names = input<Record<string, string>>({});
  readonly canCommand = input(false);
  /** Los círculos encendidos en el mapa de la página. */
  readonly showRings = model(true);
  readonly accept = output<SuggestionPick>();
  readonly dismiss = output<SuggestionPick>();
  /** Abrir la hoja del punto de partida y el terreno de esa persona. */
  readonly changeStart = output<string>();

  protected readonly profileLabels = MISSING_PERSON_PROFILE_LABELS;
  protected readonly pct = pct;
  /** suggestionId → el sector tocado en la lista (si no, el siguiente). */
  readonly #selected = signal<Record<string, string | null>>({});
  protected readonly $hasRings = computed(() => (this.$suggestions()?.suggestions ?? []).some((item) => item.rings.length));

  /** El sector de arriba: el tocado en la lista o el siguiente. */
  protected focused(suggestion: SearchSuggestion) {
    const picked = this.#selected()[suggestion.id];
    const sector = picked ? suggestion.sectors.find((item) => item.sectorId === picked) : undefined;
    if (sector && sector.sectorId !== suggestion.next?.sectorId) return { sectorId: sector.sectorId, code: sector.code, remaining: sector.remaining, reasons: sector.reasons, sector, isNext: false };
    const next = suggestion.next;
    if (!next) return null;
    return { sectorId: next.sectorId, code: next.code, remaining: next.remaining, reasons: next.reasons, sector: suggestion.sectors.find((item) => item.sectorId === next.sectorId) ?? null, isNext: true };
  }

  protected select(suggestion: SearchSuggestion, sectorId: string | null) {
    this.#selected.update((map) => ({ ...map, [suggestion.id]: sectorId }));
  }

  protected pick(suggestion: SearchSuggestion, focus: { sectorId: string; code: string }): SuggestionPick {
    return { suggestionId: suggestion.id, sectorId: focus.sectorId, code: focus.code };
  }

  protected who(suggestion: SearchSuggestion): string {
    const names = suggestion.missingPersonIds.map((id) => this.names()[id] ?? 'Persona buscada');
    return names.join(', ') || 'Persona buscada';
  }

  protected detail(sector: SuggestionSector): string {
    return [`Antes ${pct(sector.poa)}`, `detección ${pct(sector.pod)}`, sector.working ? 'con equipo' : null, sector.dismissed ? dismissedText(sector).toLowerCase() : null].filter(Boolean).join(' · ');
  }

  protected dismissed(sector: SuggestionSector) {
    return dismissedText(sector);
  }

  protected icon(reason: SuggestionReason): string {
    return REASON_ICONS[reason.code] ?? 'circle-dot';
  }

  protected noneText(suggestion: SearchSuggestion) {
    return nextNoneText(suggestion.nextReason);
  }

  protected outside(suggestion: SearchSuggestion) {
    return outsideText(suggestion);
  }

  protected start(suggestion: SearchSuggestion) {
    return startText(suggestion);
  }

  /** «Círculos (líneas punteadas en el mapa): 25 % a 300 m · 50 % a 1,2 km…». */
  protected rings(suggestion: SearchSuggestion) {
    const distance = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km`);
    return `Círculos (líneas punteadas en el mapa): ${suggestion.rings.map((ring) => `${ring.pct} % a ${distance(ring.radiusMeters)}`).join(' · ')}.`;
  }

  protected terrain(suggestion: SearchSuggestion) {
    return terrainText(suggestion);
  }
}
