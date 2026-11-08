import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Alarma a pantalla completa (docs/diseno/componentes.md: app-tpl-fullscreen-alert · celular *-02 y tablet del carro):
 * fondo rojo de la marca, texto blanco. Espacios: [tplHeader] (estado y silenciar), contenido con scroll y [tplActions]
 * (respuestas) siempre abajo, al alcance del pulgar. Respeta las zonas seguras del teléfono.
 */
@Component({
  selector: 'app-tpl-fullscreen-alert',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-primary text-primary-foreground' },
  template: `
    <div class="pt-safe flex min-h-0 flex-1 flex-col">
      <div class="shrink-0 px-5 pt-3"><ng-content select="[tplHeader]" /></div>
      <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4"><ng-content /></div>
      <div class="pb-safe flex shrink-0 flex-col gap-2.5 px-5 pt-2 pb-4"><ng-content select="[tplActions]" /></div>
    </div>
  `,
})
export class TplFullscreenAlertComponent {}
