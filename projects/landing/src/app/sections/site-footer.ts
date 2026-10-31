import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'lnd-site-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="border-border text-muted-foreground border-t py-8 text-center text-sm">© {{ year }} Gerab</footer>
  `,
})
export class SiteFooter {
  readonly year = new Date().getFullYear();
}
