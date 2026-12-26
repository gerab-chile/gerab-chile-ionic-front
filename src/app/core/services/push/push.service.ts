import { WhoamiService } from 'src/app/core/services/whoami';
import { MeetingAnswers, MeetingsApi } from 'src/app/shared/meetings';
import { prealertErrorText, WildfirePrealertApi } from 'src/app/shared/wildfire-prealert';
import { afterFireErrorText, AfterFireApi } from 'src/app/shared/after-fire';
import { ResponderSafetyService, ResponderTrackingService } from 'src/app/shared/responder-positions';
import { FirstResponderCallService, FirstResponderPush } from 'src/app/shared/first-responder';
import { inject, Injectable, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { FirebaseMessaging, Notification } from '@capacitor-firebase/messaging';
import { firstValueFrom } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { deleteMyDevice, upsertMyDevice } from 'src/app/core/api/operations/functions';
import { DevicePlatform } from 'src/app/core/api/operations/models';
import { ToastService } from 'src/ui';
import { AlarmToneService } from 'src/app/core/services/alarm-tone/alarm-tone.service';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { TestAlarmStore } from 'src/app/modules/alerts/data-access/test-alarm.store';

/** Lo que manda el backend en `data` (contrato 08, `push-message.ts`). */
type PushType = 'INCIDENT_ALERT' | 'PRE_ALERT' | 'PRE_ALERT_CANCELLED' | 'TEST_ALARM';
/** Guardia nocturna (contrato 42), con tono normal. */
type NightGuardPush = 'NIGHT_GUARD_SHORT' | 'NIGHT_GUARD_REMINDER' | 'NIGHT_GUARD_COVER_REQUEST' | 'NIGHT_GUARD_COVER_UNANSWERED' | 'NIGHT_GUARD_COVERED';
const NIGHT_GUARD_PUSH: ReadonlySet<string> = new Set<NightGuardPush>(['NIGHT_GUARD_SHORT', 'NIGHT_GUARD_REMINDER', 'NIGHT_GUARD_COVER_REQUEST', 'NIGHT_GUARD_COVER_UNANSWERED', 'NIGHT_GUARD_COVERED']);
/** Hoja de servicios y asistencia (contrato 44), con tono normal. */
type AttendancePush = 'LEAVE_REQUESTED' | 'LEAVE_DECIDED' | 'ACADEMY_SCHEDULED' | 'ACADEMY_REMINDER' | 'ATTENDANCE_CLAIM' | 'ATTENDANCE_CLAIM_DECIDED' | 'AWARD_DUE';
const ATTENDANCE_PUSH: ReadonlySet<string> = new Set<AttendancePush>(['LEAVE_REQUESTED', 'LEAVE_DECIDED', 'ACADEMY_SCHEDULED', 'ACADEMY_REMINDER', 'ATTENDANCE_CLAIM', 'ATTENDANCE_CLAIM_DECIDED', 'AWARD_DUE']);
/** Citaciones y comunicados (contrato 45), con tono normal. */
type MeetingPush = 'MEETING_INVITATION' | 'MEETING_REMINDER' | 'MEETING_CHANGED' | 'MEETING_CANCELLED' | 'NOTICE';
const MEETING_PUSH: ReadonlySet<string> = new Set<MeetingPush>(['MEETING_INVITATION', 'MEETING_REMINDER', 'MEETING_CHANGED', 'MEETING_CANCELLED', 'NOTICE']);
/** Actas y acuerdos (contrato 46), con tono normal. */
type MinutesPush = 'AGREEMENT_ASSIGNED' | 'AGREEMENT_DUE' | 'AGREEMENTS_OVERDUE_SUMMARY' | 'MINUTES_TO_APPROVE';
const MINUTES_PUSH: ReadonlySet<string> = new Set<MinutesPush>(['AGREEMENT_ASSIGNED', 'AGREEMENT_DUE', 'AGREEMENTS_OVERDUE_SUMMARY', 'MINUTES_TO_APPROVE']);
/** Cargos y subrogancias (contrato 47), con tono normal. */
type PositionPush = 'POSITION_ASSIGNED' | 'ACTING_ASSIGNED' | 'ACTING_ENDING' | 'POSITION_VACANT';
const POSITION_PUSH: ReadonlySet<string> = new Set<PositionPush>(['POSITION_ASSIGNED', 'ACTING_ASSIGNED', 'ACTING_ENDING', 'POSITION_VACANT']);
/** Cursos y certificaciones (contrato 48), con tono normal. */
type CoursePush = 'COURSE_EXPIRING' | 'COURSE_EXPIRED' | 'COURSE_TO_VALIDATE' | 'COURSE_VALIDATED' | 'COURSES_MONTHLY_SUMMARY';
const COURSE_PUSH: ReadonlySet<string> = new Set<CoursePush>(['COURSE_EXPIRING', 'COURSE_EXPIRED', 'COURSE_TO_VALIDATE', 'COURSE_VALIDATED', 'COURSES_MONTHLY_SUMMARY']);
/** Estudio de los cursos (contrato 49): llevan `courseId` y abren el curso para estudiar. */
type LearningPush = 'LEARNING_ASSIGNED' | 'LEARNING_DUE' | 'LEARNING_MATERIAL_UPDATED' | 'LEARNING_REMINDER' | 'LEARNING_PASSED';
const LEARNING_PUSH: ReadonlySet<string> = new Set<LearningPush>(['LEARNING_ASSIGNED', 'LEARNING_DUE', 'LEARNING_MATERIAL_UPDATED', 'LEARNING_REMINDER', 'LEARNING_PASSED']);
type EquipmentPush = 'EQUIPMENT_DELIVERED' | 'EQUIPMENT_EXPIRING' | 'EQUIPMENT_EXPIRED' | 'EQUIPMENT_INSPECTION_DUE' | 'EQUIPMENT_REPORTED' | 'EQUIPMENT_REPORT_RESOLVED';
const EQUIPMENT_PUSH: ReadonlySet<string> = new Set<EquipmentPush>(['EQUIPMENT_DELIVERED', 'EQUIPMENT_EXPIRING', 'EQUIPMENT_EXPIRED', 'EQUIPMENT_INSPECTION_DUE', 'EQUIPMENT_REPORTED', 'EQUIPMENT_REPORT_RESOLVED']);
type TreasuryPush = 'DUES_PAYMENT_REPORTED' | 'DUES_PAYMENT_CONFIRMED' | 'DUES_PAYMENT_REJECTED' | 'DUES_REMINDER' | 'FUND_REPORT_DUE';
const TREASURY_PUSH: ReadonlySet<string> = new Set<TreasuryPush>(['DUES_PAYMENT_REPORTED', 'DUES_PAYMENT_CONFIRMED', 'DUES_PAYMENT_REJECTED', 'DUES_REMINDER', 'FUND_REPORT_DUE']);
type PushData = Readonly<{ type?: PushType | 'SEARCH_AIRSPACE' | 'SEARCH_REPORT_REQUEST' | 'SEARCH_RELIEF_DUE' | 'REVIEW_READY' | 'IMPROVEMENT_TASK' | 'GENERAL_CALL' | 'CONTINGENCY' | 'INCIDENT_ADDRESS_CHANGED' | 'SEARCH_FINDING' | 'SEARCH_DEMOBILIZATION' | 'PERSONNEL' | 'MAYDAY' | 'WILDFIRE_ALERT' | 'WILDFIRE_PREALERT' | 'AFTER_FIRE' | 'RESPONDER_TRACKING' | 'RESPONDER_SAFETY' | 'FIRST_RESPONDER' | 'MUTUAL_AID' | 'TASK_FORCE' | 'LOGISTICS' | 'TENANT_SETUP' | 'MASS_CASUALTY' | 'RESPONDER_HEALTH' | NightGuardPush | AttendancePush | MeetingPush | MinutesPush | PositionPush | CoursePush | LearningPush | EquipmentPush | TreasuryPush; kind?: string; callId?: string; lat?: string; lng?: string; radiusMeters?: string; stationWithin?: string; drill?: string; step?: string; paymentId?: string; treasuryId?: string; fundId?: string; receiptId?: string; unitId?: string; reportId?: string; month?: string; courseId?: string; materialId?: string; firefighterId?: string; firefighterCourseId?: string; roleCode?: string; assignmentId?: string; meetingId?: string; noticeId?: string; minutesId?: string; agreementId?: string; stationId?: string; companyId?: string; nightGuardId?: string; maydayId?: string; alertId?: string; testAlarmId?: string; receiptToken?: string; refId?: string; sentAt?: string; incidentId?: string; requestId?: string; healthCheckId?: string; taskId?: string; sectorId?: string; held?: string; externalUnitId?: string; teamName?: string; number?: string; title?: string; body?: string }>;

/** Un id por instalación: el backend lo usa para no duplicar el equipo (`PUT /me/devices/{installationId}`). */
const INSTALLATION_KEY = 'gerab.installationId';

/**
 * Notificaciones push del celular (T-038 · contrato 08), con el token de Firebase en Android y en iOS
 * (`@capacitor-firebase/messaging`). Con sesión: pide el permiso, registra el equipo y lo actualiza si cambia el token.
 * Antes de cerrar sesión lo da de baja, para que la alarma no le llegue a la cuenta anterior en un teléfono compartido.
 *
 * Con la app abierta, una alarma abre la pantalla de alarma (y suena el tono de la web). Con la app cerrada, la
 * notificación la arma el sistema (iOS) o el servicio nativo de GERAB (Android, a pantalla completa); al tocarla, se abre
 * la alarma. En la web no hace nada.
 */
@Injectable({ providedIn: 'root' })
export class PushService {
  readonly #api = inject(OperationsApi);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly #zone = inject(NgZone);
  readonly #tone = inject(AlarmToneService);
  readonly #meetings = inject(MeetingsApi);
  readonly #whoami = inject(WhoamiService);
  readonly #meetingAnswers = inject(MeetingAnswers);
  readonly #prealert = inject(WildfirePrealertApi);
  readonly #afterFire = inject(AfterFireApi);
  readonly #tracking = inject(ResponderTrackingService);
  readonly #safety = inject(ResponderSafetyService);
  readonly #firstResponder = inject(FirstResponderCallService);
  readonly #testAlarms = inject(TestAlarmStore);
  readonly #native = Capacitor.isNativePlatform();
  #listening = false;
  #registeredToken: string | null = null;

  constructor() {
    inject(AuthService).onBeforeLogout(() => this.unregister());
  }

  /** Llamar con sesión iniciada (al iniciar la app o al entrar). */
  async register() {
    if (!this.#native) return;
    try {
      this.#listen();
      let { receive } = await FirebaseMessaging.checkPermissions();
      if (receive === 'prompt' || receive === 'prompt-with-rationale') receive = (await FirebaseMessaging.requestPermissions()).receive;
      if (receive !== 'granted') return;
      const { token } = await FirebaseMessaging.getToken();
      await this.#upsert(token);
    } catch (error) {
      // Sin Firebase configurado (google-services.json / GoogleService-Info.plist) o sin red: se reintenta al próximo inicio.
      console.warn('No se pudo registrar el equipo para notificaciones', error);
    }
  }

  /** Antes de cerrar sesión: el equipo deja de recibir alarmas de esta cuenta. */
  async unregister() {
    if (!this.#native || !this.#registeredToken) return;
    try {
      await firstValueFrom(this.#api.invoke(deleteMyDevice, { installationId: installationId() }));
    } catch {
      // Sin red: el backend lo da de baja cuando FCM diga que el token ya no vale.
    } finally {
      this.#registeredToken = null;
    }
  }

  async #upsert(token: string) {
    if (token === this.#registeredToken) return;
    const appVersion = await App.getInfo()
      .then((info) => info.version)
      .catch(() => null);
    await firstValueFrom(
      this.#api.invoke(upsertMyDevice, {
        installationId: installationId(),
        body: { pushToken: token, platform: Capacitor.getPlatform().toUpperCase() as DevicePlatform, appVersion },
      }),
    );
    this.#registeredToken = token;
  }

  #listen() {
    if (this.#listening) return;
    this.#listening = true;
    void FirebaseMessaging.addListener('tokenReceived', ({ token }) => void this.#upsert(token).catch(() => undefined));
    // Con la app abierta: la alarma se abre sola.
    void FirebaseMessaging.addListener('notificationReceived', ({ notification }) => this.#zone.run(() => this.#received(notification)));
    // Tocar la notificación (también la de pantalla completa de Android): abre la alarma.
    void FirebaseMessaging.addListener('notificationActionPerformed', ({ actionId, notification }) => this.#zone.run(() => this.#acted(actionId, notification)));
  }

  #received(notification: Notification) {
    const data = (notification.data ?? {}) as PushData;
    // Contrato 57: el push silencioso de la ubicación (START | STOP) y cualquier alarma vuelven a preguntar la sesión.
    if (data.type === 'RESPONDER_TRACKING') return void this.#tracking.refresh();
    if (data.type === 'INCIDENT_ALERT' || data.type === 'MAYDAY') void this.#tracking.refresh();
    // Contrato 60: con la app abierta, el celular decide si suena (su ubicación o su cuartel); los demás cierran la pantalla.
    if (data.type === 'FIRST_RESPONDER') {
      if (data.kind === 'CALL') return void this.#firstResponder.receive(data as FirstResponderPush);
      return this.#firstResponder.closed(data as FirstResponderPush);
    }
    // Contrato 58: «¿Estás bien?» lo muestra la pantalla completa con la sesión; los avisos al mando suenan y abren la emergencia.
    if (data.type === 'RESPONDER_SAFETY') {
      const text = [data.title, data.body].filter(Boolean).join(' · ');
      if (data.kind === 'ARE_YOU_OK') return void this.#tracking.refresh();
      if (data.kind === 'YOU_LEFT_SECTOR') {
        void this.#tracking.refresh();
        return this.#toast.show(text || 'Saliste de tu sector.', 'warning');
      }
      if (data.kind === 'IMMOBILE') {
        void this.#tone.play('TRIPLE', { repeat: false });
        this.#toast.show(text || 'Un voluntario no se mueve y no responde.', 'error');
        if (data.incidentId && !this.#router.url.includes(data.incidentId)) this.#open(notification);
        return;
      }
      return this.#toast.show(text || 'Un voluntario salió de su sector.', 'warning');
    }
    // Contrato 67: la alarma de prueba se abre como una alarma (suena y confirma la llegada al abrirse), sin emergencia.
    if (data.type === 'TEST_ALARM') {
      if (data.alertId && this.#router.url.startsWith(`/alerts/${data.alertId}`)) return;
      return this.#open(notification);
    }
    if (data.type === 'PRE_ALERT_CANCELLED') return this.#toast.show('Preaviso cancelado: no hay salida por ahora.', 'warning');
    // Con la app abierta, «Te piden reporte» (contrato 25) solo avisa: la búsqueda lo muestra arriba.
    if (data.type === 'SEARCH_REPORT_REQUEST') return this.#toast.show(`El puesto pide reporte${data.teamName ? ' a ' + data.teamName : ''}.`, 'warning');
    // Contrato 26: el aviso de hallazgo nunca trae el resultado ni el nombre; se abre el tablero, que sí lo muestra.
    if (data.type === 'SEARCH_FINDING') return this.#toast.show(`Búsqueda${data.number ? ' N° ' + data.number : ''} · Hallazgo registrado. Ábrela desde el aviso o la central.`, 'warning');
    // Contrato 40: el llamado general suena y lleva al inicio, donde se responde «Voy» / «No puedo».
    if (data.type === 'GENERAL_CALL') {
      void this.#tone.play('SIREN', { repeat: false });
      this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Llamado general: preséntate.', 'error');
      return this.#open(notification);
    }
    // Contrato 42: la guardia nocturna (incompleta, recordatorio, pedido de cobertura, sin respuesta, cubierta).
    if (data.type && NIGHT_GUARD_PUSH.has(data.type)) return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de la guardia nocturna.', data.type === 'NIGHT_GUARD_COVERED' ? 'success' : 'warning');
    // Contrato 44: licencias, academias, reclamos y premios por entregar. Con su texto.
    if (data.type && ATTENDANCE_PUSH.has(data.type)) return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de asistencia.', 'warning');
    // Contrato 45: citaciones y comunicados. Con su texto; la invitación también actualiza el número de la pestaña.
    if (data.type && MEETING_PUSH.has(data.type)) {
      this.#meetings.refreshPending();
      return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de citaciones.', data.type === 'MEETING_CANCELLED' || data.type === 'MEETING_CHANGED' ? 'warning' : 'success');
    }
    // Contrato 46: acuerdos asignados, por vencer, resumen de vencidos y actas por aprobar. Con su texto.
    if (data.type && MINUTES_PUSH.has(data.type)) return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de actas y acuerdos.', 'warning');
    // Contrato 67: te asignaron un paso de la puesta en marcha; el aviso de Inicio lo muestra con su enlace.
    if (data.type === 'TENANT_SETUP') return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Te asignaron un paso de la puesta en marcha.', 'success');
    // Contrato 68: activaron víctimas múltiples en mi emergencia; el aviso abre el triage (si no estoy ya en él).
    if (data.type === 'MASS_CASUALTY') {
      this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Víctimas múltiples: abre el triage.', 'warning');
      if (data.incidentId && !this.#router.url.startsWith(`/triage/${data.incidentId}`)) this.#open(notification);
      return;
    }
    // Contrato 70: rotar o salida a SAMU (al mando, con la emergencia); la contención y la solicitud, privadas.
    if (data.type === 'RESPONDER_HEALTH') {
      const command = data.kind === 'REHAB_ROTATE' || data.kind === 'REHAB_TO_EMS';
      return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || (command ? 'Aviso de rehabilitación.' : 'Un mensaje del cuerpo para ti.'), command ? 'warning' : 'success');
    }
    // Contrato 47: nombramientos y subrogancias cambian los permisos: se vuelven a pedir. Con su texto.
    if (data.type && POSITION_PUSH.has(data.type)) {
      this.#whoami.refetch().subscribe();
      return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de cargos.', data.type === 'POSITION_VACANT' || data.type === 'ACTING_ENDING' ? 'warning' : 'success');
    }
    // Contrato 48: cursos por vencer, vencidos, por validar, revisados y el resumen mensual. Con su texto.
    if (data.type && LEARNING_PUSH.has(data.type)) return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de estudio.', data.type === 'LEARNING_DUE' || data.type === 'LEARNING_MATERIAL_UPDATED' ? 'warning' : 'success');
    // Contrato 51: pagos de cuotas informados y revisados, recordatorio de cuotas y rendiciones por vencer. Con su texto.
    if (data.type && TREASURY_PUSH.has(data.type)) return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de tesorería.', data.type === 'DUES_PAYMENT_CONFIRMED' ? 'success' : 'warning');
    // Contrato 50: equipo entregado, por vencer, vencido, inspecciones del mes y problemas reportados. Con su texto.
    if (data.type && EQUIPMENT_PUSH.has(data.type)) return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de equipo.', data.type === 'EQUIPMENT_DELIVERED' || data.type === 'EQUIPMENT_REPORT_RESOLVED' ? 'success' : 'warning');
    if (data.type && COURSE_PUSH.has(data.type)) return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de cursos.', data.type === 'COURSE_EXPIRED' || data.type === 'COURSE_EXPIRING' ? 'warning' : 'success');
    // Contrato 41: cambió la dirección de la emergencia a la que vas directo. La pantalla de la alerta ya muestra la nueva.
    if (data.type === 'INCIDENT_ADDRESS_CHANGED') return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Cambió la dirección de la emergencia.', 'warning');
    // Contrato 40: la contingencia declarada, con otro grado o terminada (a los oficiales). Con su texto.
    if (data.type === 'CONTINGENCY') return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Cambió la contingencia del cuerpo.', 'warning');
    // Contrato 39: la revisión lista para completar y las tareas de mejora (asignada, por vencer, vencida). Con su texto.
    if (data.type === 'REVIEW_READY' || data.type === 'IMPROVEMENT_TASK') return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de la revisión post-emergencia.', 'warning');
    // Contrato 38: a quien dirige le toca relevar a un equipo o a varias personas. Llega con su texto.
    if (data.type === 'SEARCH_RELIEF_DUE') return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Le toca relevo a un equipo de la búsqueda.', 'warning');
    // Contrato 35: ERA al punto de regreso o baja, sin confirmar en el control, control atrasado. Llega con su texto.
    // Contrato 53: relevo, unidad externa por confirmar o «Quedaste a cargo del Sector A».
    if (data.type === 'TASK_FORCE') return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de la fuerza de tarea.', data.kind === 'SECTOR_ASSIGNED' ? 'success' : 'warning');
    // Contrato 54: pedidos, «sin comer», «faltan cisternas», tareas y «Quedaste a cargo de la logística».
    if (data.type === 'LOGISTICS')
      return this.#toast.show(
        [data.title, data.body].filter(Boolean).join(' · ') || 'Aviso de logística.',
        data.kind === 'TASK_FILLED' || data.kind === 'LOGISTICS_CHIEF_ASSIGNED' ? 'success' : data.kind === 'TASK_OPEN' || data.kind === 'REQUEST' ? 'warning' : 'error',
      );
    if (data.type === 'PERSONNEL') return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso del control de personal.', 'warning');
    // Contrato 52: la alerta forestal suena distinta del MAYDAY y abre el mapa táctico de esa emergencia.
    if (data.type === 'WILDFIRE_ALERT') {
      void this.#tone.play('DOUBLE', { repeat: false });
      this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Alerta forestal: revisa el viento y las rutas de escape.', 'error');
      if (data.incidentId && !this.#router.url.startsWith(`/officer/${data.incidentId}`)) this.#open(notification);
      return;
    }
    // Contrato 55: la prealerta forestal no suena como una alarma; el foco de calor sí avisa con color de urgencia.
    if (data.type === 'WILDFIRE_PREALERT')
      return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Prealerta forestal.', data.kind === 'HOTSPOT' ? 'error' : 'warning');
    // Contrato 56: después del incendio (¿cómo quedaste?, lesión informada, informe listo).
    if (data.type === 'AFTER_FIRE')
      return this.#toast.show([data.title, data.body].filter(Boolean).join(' · ') || 'Aviso después del incendio.', data.kind === 'INJURY_REPORTED' ? 'error' : 'warning');
    // Contrato 61: el pedido de apoyo de otro cuerpo suena como una alarma; su MAYDAY, como el MAYDAY; lo demás es un aviso.
    if (data.type === 'MUTUAL_AID') {
      const text = [data.title, data.body].filter(Boolean).join(' · ');
      if (data.kind === 'REQUESTED') {
        void this.#tone.play('TRIPLE', { repeat: false });
        return this.#toast.show(text || 'Otro cuerpo pide apoyo. Respóndelo en la central.', 'error');
      }
      if (data.kind === 'MAYDAY') {
        void this.#tone.play('SIREN', { repeat: false });
        this.#toast.show(text || 'MAYDAY · bombero de este cuerpo en peligro en el apoyo.', 'error');
        if (data.incidentId && !this.#router.url.includes(data.incidentId)) this.#open(notification);
        return;
      }
      // Contrato 62: el sector que asignó el otro cuerpo (al jefe del equipo) y el indicio de su gente (a la central y al mando).
      if (data.kind === 'SECTOR_ASSIGNED') return this.#toast.show(text || 'Te asignaron un sector. Ábrelo en tu búsqueda.', 'warning');
      if (data.kind === 'CLUE') return this.#toast.show(text || 'El otro cuerpo registró un indicio. Revísalo en el tablero de la búsqueda.', 'warning');
      return this.#toast.show(text || 'Cambió un apoyo entre cuerpos.', data.kind === 'ANSWERED' ? 'success' : 'warning');
    }
    // Contrato 36: con la app abierta, el MAYDAY suena y abre el panel de esa emergencia, con la franja roja arriba.
    if (data.type === 'MAYDAY') {
      const text = [data.title, data.body].filter(Boolean).join(' · ') || 'MAYDAY · bombero en peligro.';
      if (data.kind !== 'DECLARED') return this.#toast.show(text, 'warning');
      void this.#tone.play('SIREN', { repeat: false });
      this.#toast.show(text, 'error');
      if (data.incidentId && !this.#router.url.startsWith(`/officer/${data.incidentId}`)) this.#open(notification);
      return;
    }
    if (data.type === 'SEARCH_DEMOBILIZATION') {
      this.#toast.show('Desmovilización: vuelve al puesto de mando y registra tu salida.', 'warning');
      return this.#open(notification);
    }
    // Contrato 65: «Detener vuelos» suena como una alarma y abre la búsqueda del piloto; «Vuelos reanudados», solo avisa.
    if (data.type === 'SEARCH_AIRSPACE') {
      const text = [data.title, data.body].filter(Boolean).join(' · ');
      if (data.held !== 'true') return this.#toast.show(text || 'Vuelos reanudados.', 'success');
      void this.#tone.play('SIREN', { repeat: false });
      this.#toast.show(text || 'Detener vuelos: aeronave tripulada en la zona. Aterriza o aléjate y mantente bajo.', 'error');
      if (data.incidentId && !this.#router.url.includes(data.incidentId)) this.#open(notification);
      return;
    }
    this.#open(notification);
  }

  /**
   * Contrato 45: «Voy» y «No puedo» directo desde la notificación (`data.actions`, categoría `MEETING_RESPONSE` en iOS),
   * con la hora real del toque. Cualquier otro toque abre la pantalla que corresponde.
   */
  #acted(actionId: string, notification: Notification) {
    const data = (notification.data ?? {}) as PushData;
    // Contrato 60: la notificación ya sonó (la decidió el sistema). «Voy», «Voy con el DEA» y «No puedo» desde ella
    // (`data.actions`, categoría iOS FIRST_RESPONDER_CALL) abren el aviso y responden con la hora del toque.
    if (data.type === 'FIRST_RESPONDER' && data.callId) {
      if (data.kind !== 'CALL') return;
      const callId = data.callId;
      void this.#firstResponder.open(callId).then(() => {
        if ((actionId === 'GOING' || actionId === 'GOING_WITH_AED' || actionId === 'NOT_AVAILABLE') && this.#firstResponder.$call()?.id === callId) void this.#firstResponder.answer(actionId);
      });
      return;
    }
    if ((actionId === 'GOING' || actionId === 'NOT_GOING') && data.meetingId) {
      this.#meetingAnswers.answer({ id: data.meetingId, title: data.title ?? 'la citación' }, actionId, null, new Date().toISOString()).subscribe();
      return;
    }
    // Contrato 58: «Estoy bien» desde la notificación de «¿Estás bien?» (`data.actions` OK; categoría iOS RESPONDER_SAFETY).
    if (actionId === 'OK' && data.type === 'RESPONDER_SAFETY') return this.#safety.answerOk(data.alertId ?? null);
    // Contrato 56: «Estoy bien» desde la notificación (`data.actions` OK; categoría iOS AFTER_FIRE_HEALTH).
    if (actionId === 'OK' && data.type === 'AFTER_FIRE' && data.healthCheckId) {
      this.#afterFire.answerHealthCheck(data.healthCheckId, { status: 'OK', symptoms: [], injury: null }).subscribe({
        next: () => this.#toast.show('Gracias. Quedó registrado que estás bien.', 'success'),
        error: (error: unknown) => this.#toast.show(afterFireErrorText(error, 'No se pudo guardar tu respuesta. Ábrela desde el inicio.'), 'error'),
      });
      return;
    }
    // Contrato 55: «Sí, puedo» y «No puedo» de la guardia preventiva (`data.actions` YES,NO; categoría iOS WILDFIRE_AVAILABILITY).
    if ((actionId === 'YES' || actionId === 'NO') && data.type === 'WILDFIRE_PREALERT' && data.requestId) {
      this.#prealert.answer(data.requestId, actionId).subscribe({
        next: () => this.#toast.show(actionId === 'YES' ? 'Gracias. Quedaste disponible para la guardia preventiva.' : 'Listo. Avisaste que no puedes.', 'success'),
        error: (error: unknown) => this.#toast.show(prealertErrorText(error, 'No se pudo guardar tu respuesta. Ábrela desde el inicio.'), 'error'),
      });
      return;
    }
    this.#open(notification);
  }

  #open(notification: Notification) {
    const data = (notification.data ?? {}) as PushData;
    if ((data.type === 'INCIDENT_ALERT' || data.type === 'PRE_ALERT') && data.alertId) void this.#router.navigate(['/alerts', data.alertId]);
    // Contrato 67: no sale en GET /me/alerts; la pantalla se arma con los datos del push. Nunca pide una emergencia.
    if (data.type === 'TEST_ALARM' && this.#testAlarms.save(data)) void this.#router.navigate(['/alerts', data.alertId]);
    if ((data.type === 'SEARCH_REPORT_REQUEST' || data.type === 'SEARCH_DEMOBILIZATION' || data.type === 'SEARCH_AIRSPACE') && data.incidentId) void this.#router.navigate(['/my-searches', data.incidentId]);
    if ((data.type === 'SEARCH_FINDING' || data.type === 'SEARCH_RELIEF_DUE') && data.incidentId) void this.#router.navigate(['/search', data.incidentId]);
    if (data.type === 'PERSONNEL' && data.incidentId) void this.#router.navigate(['/officer', data.incidentId, 'personnel']);
    if (data.type === 'MAYDAY' && data.incidentId) void this.#router.navigate(['/officer', data.incidentId]);
    // Contrato 70: rotar y SAMU abren «Salud» del tablero; la contención, «Mi salud»; la solicitud, la bandeja.
    if (data.type === 'RESPONDER_HEALTH') {
      if ((data.kind === 'REHAB_ROTATE' || data.kind === 'REHAB_TO_EMS') && data.incidentId) void this.#router.navigate(['/officer', data.incidentId, 'board'], { queryParams: { view: 'health' } });
      else if (data.kind === 'WELLBEING_OFFER') void this.#router.navigate(['/my-health']);
      else if (data.kind === 'WELLBEING_REQUEST') void this.#router.navigate(['/wellbeing-requests']);
    }
    // Contrato 58: la alerta del personal abre la central (si la opera) o el panel del oficial; «¿Estás bien?», la sesión.
    if (data.type === 'RESPONDER_SAFETY') {
      if (data.kind === 'ARE_YOU_OK' || data.kind === 'YOU_LEFT_SECTOR') void this.#tracking.refresh();
      else if (data.incidentId) void this.#router.navigate(this.#whoami.$permissions().has('dispatch-center:operate') && !this.#whoami.$permissions().has('incidents:command') ? ['/dispatch'] : ['/officer', data.incidentId]);
    }
    // Contrato 52: la alerta forestal abre el mapa táctico del oficial, con la alerta arriba para marcar «Visto».
    if (data.type === 'WILDFIRE_ALERT' && data.incidentId) void this.#router.navigate(['/officer', data.incidentId, 'map']);
    // Contrato 55: el foco abre la central (si la opera) y lo demás, el inicio con la tarjeta del riesgo o el pedido.
    if (data.type === 'WILDFIRE_PREALERT')
      void this.#router.navigate([data.kind === 'HOTSPOT' && this.#whoami.$permissions().has('dispatch-center:operate') ? '/dispatch' : '/home']);
    // Contrato 56: «¿Cómo quedaste?» abre el inicio; la lesión y el informe, «Después del incendio» del oficial.
    if (data.type === 'AFTER_FIRE') {
      if (data.kind === 'HEALTH_CHECK' || !data.incidentId) void this.#router.navigate(['/home']);
      else void this.#router.navigate(['/officer', data.incidentId, 'after-fire'], { queryParams: { tab: data.kind === 'REPORT_READY' ? 'report' : 'health' } });
    }
    if (data.type === 'TASK_FORCE' && data.incidentId) void this.#router.navigate(['/officer', data.incidentId, 'board']);
    // Contrato 67: abre el paso asignado (`/tenant-setup?step=ROLES` lleva a su pantalla).
    if (data.type === 'TENANT_SETUP') void this.#router.navigate(['/tenant-setup'], { queryParams: data.step ? { step: data.step } : {} });
    // Contrato 68: el triage START de esa emergencia.
    if (data.type === 'MASS_CASUALTY' && data.incidentId) void this.#router.navigate(['/triage', data.incidentId]);
    // Contrato 61: el pedido se responde en la central; lo demás abre la emergencia propia (la de A o la de apoyo de B).
    if (data.type === 'MUTUAL_AID') {
      const central = this.#whoami.$permissions().has('dispatch-center:operate');
      // Contrato 62: el jefe de un equipo de apoyo abre su búsqueda en el celular; el indicio abre el tablero de A.
      if (data.kind === 'SECTOR_ASSIGNED' && data.incidentId) void this.#router.navigate(['/my-searches', data.incidentId]);
      else if (data.kind === 'RELEASED' && data.teamName && !central && data.incidentId) void this.#router.navigate(['/my-searches', data.incidentId]);
      else if (data.kind === 'CLUE' && data.incidentId) void this.#router.navigate(['/search', data.incidentId]);
      else if (data.kind === 'REQUESTED' || !data.incidentId) void this.#router.navigate([central ? '/dispatch' : '/home']);
      else void this.#router.navigate(central && !this.#whoami.$permissions().has('incidents:command') ? ['/dispatch'] : ['/officer', data.incidentId]);
    }
    // Contrato 54: la tarea abierta va al inicio (se toma ahí); lo demás abre la logística de esa emergencia.
    if (data.type === 'LOGISTICS' && data.kind === 'TASK_OPEN') void this.#router.navigate(['/home']);
    else if (data.type === 'LOGISTICS' && data.incidentId)
      void this.#router.navigate(['/officer', data.incidentId, 'logistics'], { queryParams: { tab: data.kind === 'WATER_SHORTAGE' ? 'water' : data.kind === 'SUPPLY_OVERDUE' ? 'supply' : data.kind === 'TASK_FILLED' ? 'tasks' : 'summary' } });
    if (data.type === 'REVIEW_READY' && data.incidentId) void this.#router.navigate(['/officer', data.incidentId, 'review']);
    // «Mis tareas de mejora» y el llamado general están en el inicio.
    if (data.type === 'IMPROVEMENT_TASK' || data.type === 'GENERAL_CALL' || data.type === 'INCIDENT_ADDRESS_CHANGED') void this.#router.navigate(['/home']);
    // Contrato 42: el recordatorio y el pedido de cobertura se responden en «Mi guardia» del inicio; el resto abre el mes del cuartel.
    if (data.type === 'NIGHT_GUARD_REMINDER' || data.type === 'NIGHT_GUARD_COVER_REQUEST') void this.#router.navigate(['/home']);
    else if (data.type && NIGHT_GUARD_PUSH.has(data.type)) void this.#router.navigate(['/night-guards'], data.stationId ? { queryParams: { station: data.stationId } } : {});
    // Contrato 44: lo que decide la oficialidad abre «Asistencia» en su pestaña; lo del voluntario, su hoja de servicios.
    if (data.type === 'LEAVE_REQUESTED' || data.type === 'ATTENDANCE_CLAIM')
      void this.#router.navigate(['/attendance'], { queryParams: { tab: data.type === 'LEAVE_REQUESTED' ? 'leaves' : 'claims', ...(data.companyId ? { company: data.companyId } : {}) } });
    else if (data.type === 'AWARD_DUE') void this.#router.navigate(['/admin/attendance']);
    else if (data.type && ATTENDANCE_PUSH.has(data.type)) void this.#router.navigate(['/service-record']);
    // Contrato 46: el responsable ve «Mis acuerdos» en el inicio; quien administra el libro, los acuerdos o el acta.
    if (data.type === 'AGREEMENT_ASSIGNED' || data.type === 'AGREEMENT_DUE') void this.#router.navigate(['/home']);
    else if (data.type === 'AGREEMENTS_OVERDUE_SUMMARY') void this.#router.navigate(['/meetings/manage'], { queryParams: { tab: 'agreements' } });
    else if (data.type === 'MINUTES_TO_APPROVE') void this.#router.navigate(data.minutesId ? ['/meetings/manage/minutes', data.minutesId] : ['/meetings/manage'], data.minutesId ? {} : { queryParams: { tab: 'minutes' } });
    // Contrato 47: la vacante abre el cargo; lo demás, «Mis cargos» en el perfil.
    if (data.type === 'POSITION_VACANT') void this.#router.navigate(['/admin/positions'], data.roleCode ? { queryParams: { code: data.roleCode } } : {});
    else if (data.type && POSITION_PUSH.has(data.type)) void this.#router.navigate(['/profile'], { fragment: 'my-positions' });
    // Contrato 48: lo del voluntario abre «Mis cursos»; lo de la compañía, «Cursos» (por validar o la tabla).
    if (data.type === 'COURSE_TO_VALIDATE') void this.#router.navigate(['/company-courses'], { queryParams: { tab: 'pending' } });
    else if (data.type === 'COURSES_MONTHLY_SUMMARY' || (data.type === 'COURSE_EXPIRED' && data.companyId && !data.firefighterCourseId)) void this.#router.navigate(['/company-courses']);
    else if (data.type && COURSE_PUSH.has(data.type)) void this.#router.navigate(['/my-courses']);
    // Contrato 49: el curso para estudiar; sin id, «Mis cursos › Estudiar».
    if (data.type === 'LEARNING_PASSED') void this.#router.navigate(['/my-courses']);
    else if (data.type && LEARNING_PUSH.has(data.type)) void this.#router.navigate(data.courseId ? ['/my-courses/study', data.courseId] : ['/my-courses'], data.courseId ? {} : { queryParams: { tab: 'study' } });
    // Contrato 51: lo del tesorero abre la tesorería (pagos por revisar o el fondo); lo del voluntario, «Mis cuotas».
    if (data.type === 'DUES_PAYMENT_REPORTED') void this.#router.navigate(['/treasury'], { queryParams: { tab: 'dues', ...(data.treasuryId ? { treasury: data.treasuryId } : {}) } });
    else if (data.type === 'FUND_REPORT_DUE') void this.#router.navigate(data.fundId ? ['/treasury/funds', data.fundId] : ['/treasury'], data.fundId ? {} : { queryParams: { tab: 'funds' } });
    else if (data.type && TREASURY_PUSH.has(data.type)) void this.#router.navigate(['/my-dues']);
    // Contrato 50: lo del voluntario abre «Mi equipo»; lo de la compañía, «Equipo» en su pestaña.
    if (data.type === 'EQUIPMENT_REPORTED') void this.#router.navigate(['/company-equipment'], { queryParams: { tab: 'reports', ...(data.companyId ? { company: data.companyId } : {}) } });
    else if (data.type === 'EQUIPMENT_INSPECTION_DUE') void this.#router.navigate(['/company-equipment'], { queryParams: { tab: 'inspections', ...(data.month ? { month: data.month } : {}), ...(data.companyId ? { company: data.companyId } : {}) } });
    else if ((data.type === 'EQUIPMENT_EXPIRING' || data.type === 'EQUIPMENT_EXPIRED') && data.companyId && !data.unitId) void this.#router.navigate(['/company-equipment'], { queryParams: { company: data.companyId, alerts: 'true' } });
    else if (data.type && EQUIPMENT_PUSH.has(data.type)) void this.#router.navigate(['/my-equipment'], data.receiptId ? { queryParams: { receipt: data.receiptId } } : {});
    // Contrato 45: la citación o el comunicado; sin id, la pestaña «Citaciones».
    if (data.type === 'NOTICE') void this.#router.navigate(data.noticeId ? ['/notices', data.noticeId] : ['/meetings']);
    else if (data.type && MEETING_PUSH.has(data.type)) void this.#router.navigate(data.meetingId ? ['/meetings', data.meetingId] : ['/meetings']);
  }
}

function installationId(): string {
  try {
    let id = localStorage.getItem(INSTALLATION_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(INSTALLATION_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}
