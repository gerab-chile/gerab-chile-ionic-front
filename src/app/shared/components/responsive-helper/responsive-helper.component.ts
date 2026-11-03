import { ChangeDetectionStrategy, Component } from '@angular/core';
import { environment } from 'src/environments/environment';

/** Muestra el breakpoint actual (sm, md, lg…) en desarrollo. */
@Component({
  selector: 'app-responsive-helper',
  templateUrl: './responsive-helper.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./responsive-helper.component.css'],
})
export class ResponsiveHelperComponent {
  readonly env = environment;
}
