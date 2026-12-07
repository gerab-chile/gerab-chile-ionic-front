import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  OptionCardComponent,
  RadioComponent,
  ToastService,
} from 'src/ui';
import {
  agoText,
  CONFIDENCE_CHIPS,
  CONFIDENCE_LABELS,
  DISMISS_REASON_LABELS,
  DISMISS_REASONS,
  feedText,
  HotspotAlert,
  HotspotDismissReason,
  hotspotTitle,
  nearestText,
  prealertErrorText,
  SOURCE_LABELS,
  timeText,
} from './wildfire-prealert';
import { WildfirePrealertApi } from './wildfire-prealert.api';
import { WildfirePrealertStore } from './wildfire-prealert.store';

/**
 * Las prealertas de focos de calor en la central (contrato 55), arriba de todo como las emergencias: «Foco de calor a
 * 1,2 km de Villa Los Pinos», la confianza, la hora del satélite (llega con 1 a 3 horas de atraso) y las acciones
 * «Crear emergencia aquí», «Ya se atiende» (con la emergencia cercana), «Descartar» con motivo y «Avisé a CONAF». Lee
 * del `WildfirePrealertStore` de la pantalla. Tocar la tarjeta centra el mapa en el foco (`locate`).
 */
@Component({
  selector: 'app-hotspot-alerts',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, OptionCardComponent, RadioComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($feed(); as feed) {
      <p class="text-caption text-muted-foreground flex items-center gap-1.5" role="status"><app-icon name="cloud-off" [size]="16" />{{ feed }}</p>
    }
    @for (alert of store.$openAlerts(); track alert.id) {
      <article
        class="bg-card rounded-card flex flex-col gap-2.5 border-2 p-3.5"
        [class.border-accent]="alert.id === selectedId()"
        [class.border-warning]="alert.id !== selectedId()"
        [attr.aria-label]="title(alert)">
        <button type="button" class="flex items-start gap-2.5 text-left" [attr.aria-pressed]="alert.id === selectedId()" (click)="locate.emit(alert)">
          <span class="bg-accent text-background rounded-tile flex size-10 shrink-0 items-center justify-center"><app-icon name="satellite" [size]="22" /></span>
          <span class="flex grow flex-col gap-0.5">
            <span class="text-body-lg font-bold">{{ title(alert) }}</span>
            <span class="text-caption text-muted-foreground">
              Último foco {{ ago(alert.lastDetectedAt) }} ({{ time(alert.lastDetectedAt) }}){{ satellite(alert) }}
            </span>
          </span>
        </button>
        <div class="flex flex-wrap gap-2">
          <app-chip [variant]="confidenceChips[alert.maxConfidence]"><app-icon name="flame" [size]="14" />{{ confidence[alert.maxConfidence] }}</app-chip>
          @if (alert.maxFrpMw) {
            <app-chip>{{ alert.maxFrpMw.toLocaleString('es-CL', { maximumFractionDigits: 0 }) }} MW</app-chip>
          }
          @if (alert.conafNotifiedAt) {
            <app-chip variant="success"><app-icon name="circle-check" [size]="14" />CONAF avisada {{ time(alert.conafNotifiedAt) }}</app-chip>
          }
        </div>
        @if (alert.possibleIncident; as incident) {
          <app-notice variant="info" icon="link">
            Puede ser la emergencia {{ incident.typeCode ? incident.typeCode + ' · ' : '' }}N° {{ incident.number }}.
            <button actions app-button type="button" variant="tonal" [loading]="$busy() === 'link:' + alert.id" [disabled]="!!$busy()" (click)="link(alert, incident.id)">
              Ya se atiende ahí
            </button>
          </app-notice>
        }
        <div class="flex flex-col gap-2">
          <button app-button type="button" [disabled]="!!$busy()" (click)="create(alert)"><app-icon name="plus" [size]="20" />Crear emergencia aquí</button>
          @if (alert.conafPhone; as phone) {
            <a app-button variant="tonal" [href]="'tel:' + phone"><app-icon name="phone" [size]="20" />Llamar a CONAF</a>
          }
          @if (!alert.conafNotifiedAt) {
            <button app-button type="button" variant="tonal" [loading]="$busy() === 'conaf:' + alert.id" [disabled]="!!$busy()" (click)="conaf(alert)">Avisé a CONAF</button>
          }
          <button app-button type="button" variant="outline" [disabled]="!!$busy()" (click)="openDismiss(alert)">Descartar</button>
        </div>
      </article>
    }

    <app-form-sheet [open]="!!$dismissing()" title="Descartar la prealerta" [description]="$dismissing() ? title($dismissing()!) : null" (dismiss)="$dismissing.set(null)">
      <div class="flex flex-col gap-2" role="radiogroup" aria-label="Motivo">
        @for (reason of reasons; track reason) {
          <label app-option-card [heading]="reasonLabels[reason]">
            <input app-radio type="radio" name="hotspot-dismiss" [checked]="$reason() === reason" (change)="$reason.set(reason)" />
          </label>
        }
      </div>
      <app-field [label]="$reason() === 'OTHER' ? 'Detalle (obligatorio)' : 'Detalle (opcional)'" for="hotspot-dismiss-text" hint="Por ejemplo: quema agrícola con permiso de CONAF.">
        <input app-input id="hotspot-dismiss-text" autocomplete="off" enterkeyhint="done" [value]="$text()" (input)="$text.set($any($event.target).value)" />
      </app-field>
      <ng-container sheetActions>
        <button app-button variant="outline" type="button" (click)="$dismissing.set(null)">Cancelar</button>
        <button app-button type="button" [loading]="$busy() === 'dismiss'" [disabled]="!$reason() || ($reason() === 'OTHER' && !$text().trim())" (click)="dismiss()">Descartar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class HotspotAlertsComponent {
  protected readonly store = inject(WildfirePrealertStore);
  readonly #api = inject(WildfirePrealertApi);
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);

  /** La prealerta abierta en el mapa. */
  readonly selectedId = input<string | null>(null);
  /** El id de la clave sugerida (ajustes del cuerpo), para el alta de la emergencia. */
  readonly suggestedTypeId = input<string | null>(null);
  readonly locate = output<HotspotAlert>();

  protected readonly confidence = CONFIDENCE_LABELS;
  protected readonly confidenceChips = CONFIDENCE_CHIPS;
  protected readonly reasons = DISMISS_REASONS;
  protected readonly reasonLabels = DISMISS_REASON_LABELS;
  protected readonly time = timeText;
  protected readonly title = hotspotTitle;
  protected readonly $busy = signal<string | null>(null);
  protected readonly $dismissing = signal<HotspotAlert | null>(null);
  protected readonly $reason = signal<HotspotDismissReason | null>(null);
  protected readonly $text = signal('');

  protected readonly $feed = computed(() => {
    const alerts = this.store.$hotspotAlerts();
    return alerts && alerts.status === 'UNAVAILABLE' ? feedText(alerts.status, alerts.unavailableSince ?? alerts.updatedAt, 'satelitales') : null;
  });

  protected ago(iso: string): string {
    return agoText(iso, this.store.$now());
  }

  protected satellite(alert: HotspotAlert): string {
    const last = [...alert.detections].sort((a, b) => b.detectedAt.localeCompare(a.detectedAt))[0];
    return last ? ` · ${SOURCE_LABELS[last.source] ?? last.source}` : '';
  }

  protected create(alert: HotspotAlert) {
    void this.#router.navigate(['/dispatch/new'], {
      queryParams: { hotspot: alert.id, lat: alert.point.lat, lng: alert.point.lng, near: nearestText(alert.nearest), ...(this.suggestedTypeId() ? { type: this.suggestedTypeId() } : {}) },
    });
  }

  protected link(alert: HotspotAlert, incidentId: string) {
    this.#run(`link:${alert.id}`, this.#api.linkHotspot(alert.id, incidentId), 'Prealerta unida a la emergencia.');
  }

  protected conaf(alert: HotspotAlert) {
    this.#run(`conaf:${alert.id}`, this.#api.conafNotice(alert.id), 'Quedó registrado que se avisó a CONAF.');
  }

  protected openDismiss(alert: HotspotAlert) {
    this.$reason.set(null);
    this.$text.set('');
    this.$dismissing.set(alert);
  }

  protected dismiss() {
    const alert = this.$dismissing();
    const reason = this.$reason();
    if (!alert || !reason) return;
    this.#run('dismiss', this.#api.dismissHotspot(alert.id, reason, this.$text().trim() || null), 'Prealerta descartada.', () => this.$dismissing.set(null));
  }

  #run(key: string, call: Observable<HotspotAlert>, done: string, after?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    call.subscribe({
      next: () => {
        this.$busy.set(null);
        after?.();
        this.#toast.show(done, 'success');
        this.store.refresh();
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        if ((error as { error?: { code?: string } })?.error?.code === 'HOTSPOT_ALERT_CLOSED') after?.();
        this.#toast.show(prealertErrorText(error), 'error');
        this.store.refresh();
      },
    });
  }
}
