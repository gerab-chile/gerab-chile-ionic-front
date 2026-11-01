import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'lnd-site-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="border-border text-caption text-muted-foreground border-t py-8 text-center">
      © {{ year }} GERAB · Gestión de Emergencias, Rescate y Alarmas de Bomberos
    </footer>
  `,
})
export class SiteFooter {
  readonly year = new Date().getFullYear();
}
