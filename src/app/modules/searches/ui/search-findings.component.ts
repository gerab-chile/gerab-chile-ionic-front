import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { clock, FINDING_STATE_LABELS, findingOutcomeLabel, MissingPersonFinding, SearchBoard } from 'src/app/shared/searches';
import { ButtonComponent, IconComponent } from 'src/ui';

/**
 * El hallazgo en el tablero (contrato 26), arriba de todo: con vida, en verde; sin vida, en un recuadro marcado como
 * restringido (lo ven solo el puesto, la central y los mandos con permiso). Quien dirige lo confirma, lo corrige o lo
 * anula si fue un error.
 */
@Component({
  selector: 'app-search-findings',
  imports: [ButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3 empty:hidden' },
  template: `
    @for (finding of $current(); track finding.id) {
      @let alive = finding.outcome === 'FOUND_ALIVE';
      <section
        class="rounded-card flex flex-col gap-2 border-2 p-4"
        [class]="alive ? 'bg-success-muted border-success' : 'bg-primary-muted border-accent'"
        [attr.aria-label]="'Hallazgo de ' + nameOf(finding)">
        <p class="text-body-lg flex items-center gap-2 font-bold">
          <app-icon [name]="alive ? 'heart' : 'lock'" [size]="22" />
          {{ outcome(finding) }} · {{ nameOf(finding) }}
        </p>
        @if (!alive) {
          <p class="text-caption font-bold tracking-wide uppercase">Restringido · no compartir por radio ni por mensajes</p>
        }
        <p class="text-body">
          {{ clock(finding.foundAt) }} · {{ finding.source === 'MUTUAL_AID' ? 'desde el otro cuerpo' : finding.source === 'FIELD' ? 'desde terreno' : 'desde el puesto' }}{{ finding.reportedBy.name ? ' · ' + finding.reportedBy.name : '' }}{{ sectorOf(finding) }} · {{ stateOf(finding) }}
        </p>
        @if (finding.note) {
          <p class="text-body">{{ finding.note }}</p>
        }
        @if (finding.reports.length > 1) {
          <p class="text-caption">Avisado {{ finding.reports.length }} veces desde terreno.</p>
        }
        @if ($canCommand()) {
          <div class="flex flex-wrap gap-2 pt-1">
            @if (finding.state === 'REPORTED') {
              <button app-button type="button" [variant]="alive ? 'success' : 'primary'" (click)="$confirm.emit(finding)">Confirmar</button>
            }
            <button app-button type="button" variant="tonal" (click)="$correct.emit(finding)">Corregir</button>
            <button app-button type="button" variant="text" (click)="$void.emit(finding)">Anular</button>
          </div>
        }
      </section>
    }
  `,
})
export class SearchFindingsComponent {
  readonly $board = input.required<SearchBoard>({ alias: 'board' });
  /** Nombres de las fichas (el tablero no los trae en el hallazgo). */
  readonly $names = input<Readonly<Record<string, string>>>({}, { alias: 'names' });
  readonly $canCommand = input(false, { alias: 'canCommand', transform: booleanAttribute });
  readonly $confirm = output<MissingPersonFinding>({ alias: 'confirm' });
  readonly $correct = output<MissingPersonFinding>({ alias: 'correct' });
  readonly $void = output<MissingPersonFinding>({ alias: 'void' });

  protected readonly clock = clock;

  /** El vigente de cada ficha (el más nuevo que no esté anulado). */
  protected readonly $current = computed(() => {
    const seen = new Set<string>();
    return this.$board().findings.filter((finding) => {
      if (finding.state === 'VOIDED' || seen.has(finding.missingPersonId)) return false;
      seen.add(finding.missingPersonId);
      return true;
    });
  });

  protected outcome(finding: MissingPersonFinding): string {
    return findingOutcomeLabel(finding.outcome, finding.condition);
  }

  protected nameOf(finding: MissingPersonFinding): string {
    return this.$names()[finding.missingPersonId] ?? 'persona buscada';
  }

  protected stateOf(finding: MissingPersonFinding): string {
    return finding.state ? FINDING_STATE_LABELS[finding.state] : 'sin confirmar';
  }

  protected sectorOf(finding: MissingPersonFinding): string {
    const sector = this.$board().sectors.find((item) => item.id === finding.sectorId);
    const team = this.$board().teams.find((item) => item.id === finding.teamId);
    return `${sector ? ' · sector ' + sector.code : ''}${team ? ' · ' + team.name : ''}`;
  }
}
