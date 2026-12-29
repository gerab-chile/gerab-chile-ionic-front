import { ShareLinksSheetComponent } from 'src/app/shared/share-links';
import { CommunityAlertsSheetComponent } from 'src/app/shared/community-alerts';
import { IncidentMutualAidComponent } from 'src/app/shared/mutual-aid';
import { addressChangedText, IncidentLocationSheetComponent, IncidentLocationTarget, locationTargetOf } from 'src/app/shared/incident-location';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MassCasualtyModeComponent } from 'src/app/shared/mass-casualty';
import { ResponderHealthStore } from 'src/app/shared/responder-health';
import { AccessService, MISSING_PERSONS_WRITE } from 'src/app/core/permissions';
import { readApiError } from 'src/app/core/utils';
import { MissingPersonsSectionComponent } from 'src/app/shared/missing-persons';
import { FieldNoteSheetComponent, toAttackCard } from 'src/app/shared/premises';
import { InterfaceZonesCardComponent } from 'src/app/shared/wildfire-prealert';
import { WildfireApi } from 'src/app/shared/wildfire';
import { TrackingBannerComponent } from 'src/app/shared/responder-positions';
import { FilesService } from 'src/app/core/services/files';
import { AED_STATUS_LABELS, AedsApi, AedStatusReport, AedStatusSheetComponent, AedStatusView } from 'src/app/shared/aeds';
import { HYDRANT_STATUS_LABELS, HydrantsApi, HydrantStatusReport, HydrantStatusSheetComponent, HydrantStatusView } from 'src/app/shared/hydrants';
import { AttackCardComponent, ButtonComponent, ConfirmService, FirstActionsComponent, IconComponent, NearbyAedsComponent, NearbyHydrantsComponent, NoticeComponent, SectionLabelComponent, ToastService, TopBarComponent, SKELETONS} from 'src/ui';
import {
  clockTime,
  COMMAND_REJECTION_LABELS,
  COMMAND_WARNING_LABELS,
  IncidentMilestoneType,
  MILESTONE_LABELS,
  OfficerApi,
  OfficerPhotos,
  STATUS_MILESTONES,
} from '../../data-access';
import { OfficerPanelStore } from '../../data-access/officer-panel.store';
import { MilestoneGridComponent } from '../../ui/milestone-grid.component';
import { IncidentAttendanceComponent } from 'src/app/modules/attendance/ui/incident-attendance.component';
import { WhoamiService } from 'src/app/core/services/whoami';
import { OfficerIncidentHeaderComponent } from '../../ui/officer-incident-header.component';
import { OfficerNote, OfficerNoteSheetComponent } from '../../ui/officer-note-sheet.component';
import { OfficerTasksComponent } from '../../ui/officer-tasks.component';
import { OfficerTypeSheetComponent, TypeChoice } from '../../ui/officer-type-sheet.component';
import { OfficerMaydayComponent } from '../../ui/officer-mayday.component';
import { IncidentCrewForecastComponent } from 'src/app/shared/crew-forecast';
import { IncidentFirstRespondersComponent } from 'src/app/shared/first-responder';
import { CommandBoardStore } from 'src/app/shared/command-board';
import { PersonnelStore } from 'src/app/shared/personnel';

const REJECTION_TEXT: Record<string, string> = {
  ...COMMAND_REJECTION_LABELS,
  FILE_TYPE_NOT_ALLOWED: 'Solo fotos JPEG, PNG, WebP o HEIC.',
  FILE_TOO_LARGE: 'La foto pesa más de 10 MB.',
  FIELD_REPORT_INVALID_VALUE: 'Un dato de la toma de datos no es válido. Revísalo.',
};

/**
 * Panel del oficial a cargo (`docs/diseno/pantallas/celular/*-06-panel-oficial.jpg`, contrato 11): la emergencia,
 * tomar el mando (7-0), las primeras medidas de la clave (contrato 18), los grifos cercanos con su estado (contrato 20), los hitos de un toque, las tareas (toma de datos, bitácoras por validar, parte), la última
 * línea de la bitácora, y abajo la foto y «Dictar a la bitácora». Todo lo que se marca sale por la cola sin señal.
 */
@Component({
  selector: 'app-officer-panel',
  imports: [IncidentMutualAidComponent, TrackingBannerComponent, InterfaceZonesCardComponent, MassCasualtyModeComponent,
    AttackCardComponent,
    FieldNoteSheetComponent,
    IncidentLocationSheetComponent,
    ShareLinksSheetComponent, CommunityAlertsSheetComponent,
    ...SKELETONS,
    IncidentAttendanceComponent,
    ButtonComponent,
    FirstActionsComponent,
    HydrantStatusSheetComponent,
    AedStatusSheetComponent,
    IconComponent,
    NearbyAedsComponent,
    NearbyHydrantsComponent,
    MilestoneGridComponent,
    MissingPersonsSectionComponent,
    NoticeComponent,
    OfficerIncidentHeaderComponent,
    OfficerMaydayComponent,
    IncidentCrewForecastComponent,
    IncidentFirstRespondersComponent,
    OfficerNoteSheetComponent,
    OfficerTasksComponent,
    OfficerTypeSheetComponent,
    RouterLink,
    SectionLabelComponent,
    TopBarComponent,
  ],
  // Contrato 36: el MAYDAY usa el control de personal (quién y su último dato) y el tablero (los carros y sus tareas).
  providers: [OfficerPanelStore, PersonnelStore, CommandBoardStore, ResponderHealthStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  templateUrl: './officer-panel.component.html',
})
export class OfficerPanelComponent {
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #api = inject(OfficerApi);
  readonly #photos = inject(OfficerPhotos);
  readonly store = inject(OfficerPanelStore);

  /** Contrato 41: «Ubicación de la emergencia». */
  protected readonly $locationTarget = signal<IncidentLocationTarget | null>(null);
  protected readonly locationTargetOf = locationTargetOf;
  protected readonly changedText = addressChangedText;
  /** Contrato 43: «Compartir con una institución». */
  protected readonly $shareOpen = signal(false);
  /** T-151 · contrato 72: «Avisar a la comunidad». */
  protected readonly $alertOpen = signal(false);

  protected locationSaved() {
    this.$locationTarget.set(null);
    this.store.refresh();
  }
  readonly #files = inject(FilesService);
  /** Contrato 30: la ficha del lugar y la nota desde terreno. */
  protected readonly $attackCard = computed(() => toAttackCard(this.store.$panel()?.incident.attackCard));
  protected readonly $placeNoteOpen = signal(false);

  protected placeNoteSaved() {
    this.$placeNoteOpen.set(false);
    this.#toast.show('Nota del lugar guardada. La ven la central y los carros como «Sin revisar».', 'success');
    this.store.refresh();
  }

  /** Plano o foto de la ficha: la URL firmada se pide al abrirlo (contrato 29). */
  protected openFile(fileId: string) {
    const target = window.open('', '_blank');
    void this.#files.renew(fileId).then((signed) => {
      if (signed && target) target.location.href = signed.url;
      else {
        target?.close();
        this.#toast.show('El archivo ya no está disponible.', 'warning');
      }
    });
  }
  readonly #whoami = inject(WhoamiService);
  readonly outbox = this.store.outbox;

  /** De la ruta `officer/:incidentId`. */
  readonly incidentId = input.required<string>();

  protected readonly clock = clockTime;
  /** Fichas de personas buscadas (contrato 23): el oficial a cargo, quien dirige búsquedas o la central. */
  protected readonly canWriteMissingPersons = inject(AccessService).can(MISSING_PERSONS_WRITE);

  // ---------- Grifos cercanos (contrato 20): el oficial cambia su estado y queda en la bitácora ----------
  readonly #hydrants = inject(HydrantsApi);
  protected readonly $hydrantId = signal<string | null>(null);
  protected readonly $hydrantSaving = signal(false);
  /** El mismo id al reintentar después de un error: el backend no repite el cambio. */
  #hydrantChangeId: string | null = null;

  protected closeHydrant() {
    this.$hydrantId.set(null);
    this.#hydrantChangeId = null;
  }
  protected readonly $selectedHydrant = computed<HydrantStatusView | null>(() => {
    const id = this.$hydrantId();
    const nearby = this.store.$panel()?.incident.nearbyHydrants;
    return (id && [...(nearby?.hydrants ?? []), ...(nearby?.nearestOutside ? [nearby.nearestOutside] : [])].find((hydrant) => hydrant.id === id)) || null;
  });

  protected saveHydrant(report: HydrantStatusReport) {
    this.$hydrantSaving.set(true);
    this.#hydrants.changeStatus(report.hydrantId, { status: report.hydrantStatus, incidentId: this.incidentId(), ...(report.note ? { note: report.note } : {}) }, (this.#hydrantChangeId ??= crypto.randomUUID())).subscribe({
      next: ({ hydrant, applied }) => {
        this.$hydrantSaving.set(false);
        this.$hydrantId.set(null);
          this.#hydrantChangeId = null;
        this.#toast.show(applied ? `Grifo ${hydrant.code}: ${HYDRANT_STATUS_LABELS[report.hydrantStatus].toLowerCase()}.` : `Grifo ${hydrant.code}: ya había un cambio más nuevo.`, applied ? 'success' : 'warning');
        this.store.refresh();
      },
      error: (error) => {
        this.$hydrantSaving.set(false);
        this.#toast.show(readApiError(error).status === 0 ? 'No hay conexión. Vuelve a intentarlo: no se duplicará.' : 'No se pudo cambiar el estado del grifo.', 'error');
      },
    });
  }

  // ---------- Desfibriladores cercanos (contrato 31): el oficial marca uno fuera de servicio y queda en la bitácora ----------
  readonly #aeds = inject(AedsApi);
  protected readonly $aedId = signal<string | null>(null);
  protected readonly $aedSaving = signal(false);
  #aedChangeId: string | null = null;

  protected closeAed() {
    this.$aedId.set(null);
    this.#aedChangeId = null;
  }
  protected readonly $selectedAed = computed<AedStatusView | null>(() => {
    const id = this.$aedId();
    const nearby = this.store.$panel()?.incident.nearbyAeds;
    return (id && [...(nearby?.aeds ?? []), ...(nearby?.nearestOutside ? [nearby.nearestOutside] : [])].find((aed) => aed.id === id)) || null;
  });

  protected saveAed(report: AedStatusReport) {
    this.$aedSaving.set(true);
    this.#aeds.changeStatus(report.aedId, { status: report.aedStatus, incidentId: this.incidentId(), ...(report.note ? { note: report.note } : {}) }, (this.#aedChangeId ??= crypto.randomUUID())).subscribe({
      next: ({ aed, applied }) => {
        this.$aedSaving.set(false);
        this.closeAed();
        this.#toast.show(applied ? `DEA ${aed.name}: ${AED_STATUS_LABELS[report.aedStatus].toLowerCase()}.` : `DEA ${aed.name}: ya había un cambio más nuevo.`, applied ? 'success' : 'warning');
        this.store.refresh();
      },
      error: (error) => {
        this.$aedSaving.set(false);
        this.#toast.show(readApiError(error).status === 0 ? 'No hay conexión. Vuelve a intentarlo: no se duplicará.' : 'No se pudo cambiar el estado del desfibrilador.', 'error');
      },
    });
  }

  protected readonly warningLabels = COMMAND_WARNING_LABELS;
  protected readonly $closed = computed(() => this.store.$panel()?.incident.status === 'CLOSED');
  /** Asistencia (contrato 15): la cambia cualquier oficial con `incidents:command`, mientras el parte no esté firmado. */
  protected readonly $canEditAttendance = computed(() => this.#whoami.$permissions().has('incidents:command') && !this.$closed());
  /** Cierre operativo: ya no entran hitos, notas ni el mando (contrato 11); siguen abiertas las fotos, la toma de datos y la firma. */
  protected readonly $operationallyClosed = computed(() => this.store.$panel()?.incident.status === 'OPERATIONALLY_CLOSED');
  protected readonly $falseAlarm = computed(() => this.store.$milestones().get('FALSE_ALARM') ?? null);
  /** Otro oficial está a cargo: tomar el mando deja la transferencia en la bitácora. */
  protected readonly $otherCommander = computed(() => {
    const panel = this.store.$panel();
    return panel?.commander && !this.store.$isCommander() ? panel.commander : null;
  });
  protected readonly $rejections = computed(() => this.outbox.$rejections().filter((rejection) => rejection.incidentId === this.incidentId()));
  protected readonly $warnings = computed(() =>
    this.outbox
      .$warnings()
      .filter((warning) => warning.incidentId === this.incidentId())
      .flatMap((warning) => warning.warnings.filter((code) => code !== 'SAME_COMMANDER'))
      .filter((code, index, all) => all.indexOf(code) === index),
  );
  protected readonly $pending = computed(() => {
    const id = this.incidentId();
    return this.outbox.$events().filter((item) => item.incidentId === id).length + this.outbox.$fields().filter((field) => field.incidentId === id).length + this.outbox.$photos().filter((photo) => photo.incidentId === id).length;
  });

  /** Contrato 56: «Después del incendio» solo en emergencias con modo forestal (se pregunta una vez al abrir). */
  readonly #wildfireApi = inject(WildfireApi);
  protected readonly $wildfire = signal(false);

  constructor() {
    effect(() => this.store.connect(this.incidentId()));
    effect(() => {
      const id = this.incidentId();
      this.#wildfireApi.get(id).subscribe({ next: (w) => this.$wildfire.set(w.mode.active), error: () => this.$wildfire.set(false) });
    });
    const personnel = inject(PersonnelStore);
    const board = inject(CommandBoardStore);
    effect(() => personnel.connect(this.incidentId()));
    effect(() => board.connect(this.incidentId()));
    effect(() => this.health.connect(this.incidentId()));
    // El panel está fuera del marco con menú (que carga whoami): si se abre directo, los permisos se piden aquí.
    if (!this.#whoami.$whoami()) this.#whoami.refetch().subscribe({ error: () => undefined });
  }

  /** Contrato 70: la salud del personal y la contención, en la pestaña «Salud» del tablero de mando. */
  protected readonly health = inject(ResponderHealthStore);
  protected openHealth(view: 'health' | 'after') {
    void this.#router.navigate(['board'], { relativeTo: this.#route, queryParams: { view } });
  }

  /** Contrato 68: «Ver víctimas» abre esa vista del tablero de mando. */
  readonly #route = inject(ActivatedRoute);
  protected openVictims() {
    void this.#router.navigate(['board'], { relativeTo: this.#route, queryParams: { view: 'victims' } });
  }

  back() {
    void this.#router.navigate(['/home']);
  }

  rejectionText(code: string): string {
    return REJECTION_TEXT[code] ?? 'No se pudo guardar.';
  }

  // ---------- Mando e hitos ----------

  async takeCommand() {
    const other = this.$otherCommander();
    if (other) {
      const ok = await this.#confirm.ask({
        title: 'Tomar el mando',
        message: `Hoy está a cargo ${other.name}. Si tomas el mando, la transferencia queda en la bitácora y la central la ve.`,
        confirmText: 'Tomar el mando',
      });
      if (!ok) return;
    }
    await this.outbox.enqueue(this.incidentId(), { type: 'TAKE_COMMAND' });
    this.#toast.show('Tomaste el mando (7-0). La central lo ve en la emergencia.', 'success');
  }

  async mark(type: IncidentMilestoneType) {
    await this.outbox.enqueue(this.incidentId(), { type: 'MILESTONE', milestone: type });
    const status = STATUS_MILESTONES.includes(type) ? ' Cambia el estado de la emergencia.' : '';
    this.#toast.show(`${MILESTONE_LABELS[type]} marcado.${status}`, 'success');
  }

  async void(type: IncidentMilestoneType) {
    const mark = this.store.$milestones().get(type);
    if (!mark) return;
    if (!mark.eventId) {
      this.#toast.show('Ese hito todavía se está enviando. Anúlalo cuando aparezca su hora.', 'warning');
      return;
    }
    const ok = await this.#confirm.ask({
      title: `Anular «${MILESTONE_LABELS[type]}»`,
      message: STATUS_MILESTONES.includes(type)
        ? 'Queda la anulación en la bitácora. El estado de la emergencia no vuelve atrás: si hace falta, lo corrige la central.'
        : 'Queda la anulación en la bitácora; el hito no se borra.',
      confirmText: 'Anular',
      destructive: true,
    });
    if (!ok) return;
    await this.outbox.enqueue(this.incidentId(), { type: 'VOID_MILESTONE', voidsEventId: mark.eventId });
  }

  async falseAlarm() {
    const ok = await this.#confirm.ask({
      title: 'Falsa alarma · 6-16',
      message: 'La emergencia pasa a falsa alarma y la central lo ve. En el parte no se exigen los datos del afectado.',
      confirmText: 'Marcar 6-16',
    });
    if (ok) await this.mark('FALSE_ALARM');
  }

  // ---------- Clave confirmada ----------

  readonly $typeOpen = signal(false);
  readonly $typeSaving = signal(false);
  readonly $typeError = signal<string | null>(null);
  readonly $typeNeedsNote = signal(false);

  openType() {
    this.$typeError.set(null);
    this.$typeNeedsNote.set(false);
    this.$typeOpen.set(true);
  }

  confirmType(choice: TypeChoice) {
    this.$typeSaving.set(true);
    this.$typeError.set(null);
    this.#api.confirmType(this.incidentId(), choice).subscribe({
      next: ({ confirmedType }) => {
        this.$typeSaving.set(false);
        this.$typeOpen.set(false);
        this.store.refresh();
        this.#toast.show(`Clave confirmada: ${confirmedType.code} ${confirmedType.name}.`, 'success');
      },
      error: (error) => {
        this.$typeSaving.set(false);
        const { code, status } = readApiError(error);
        this.$typeNeedsNote.set(code === 'INCIDENT_TYPE_NOT_DESCENDANT' || code === 'NOTE_REQUIRED');
        this.$typeError.set(
          code === 'INCIDENT_TYPE_NOT_DESCENDANT' || code === 'NOTE_REQUIRED'
            ? 'Esa clave no es de la preliminar: escribe por qué cambia y vuelve a confirmar.'
            : code === 'STALE_UPDATE'
            ? 'Alguien confirmó otra clave hace un momento. Revisa la actual y vuelve a intentarlo.'
            : code === 'INCIDENT_CLOSED'
              ? 'La emergencia ya está cerrada.'
              : status === 0
                ? 'No hay conexión. Vuelve a intentarlo al recuperarla.'
                : 'No se pudo confirmar la clave.',
        );
        if (code === 'STALE_UPDATE') this.store.refresh();
      },
    });
  }

  // ---------- Nota y foto ----------

  readonly $noteOpen = signal(false);

  async saveNote(note: OfficerNote) {
    this.$noteOpen.set(false);
    await this.outbox.enqueue(this.incidentId(), { type: 'NOTE', text: note.text, ...(note.dictated ? { dictated: true } : {}), ...(note.critical ? { critical: true } : {}) });
    this.#toast.show('Nota guardada en la bitácora.', 'success');
  }

  async photoPicked(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const result = await this.#photos.add(this.incidentId(), file);
    this.#toast.show(result.message, result.ok ? 'success' : 'error');
  }
}
