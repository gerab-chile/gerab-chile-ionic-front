import { ChangeDetectionStrategy, Component } from '@angular/core';
import { HeaderDashboardComponent } from 'src/ui';

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeaderDashboardComponent],
})
export class HomeComponent {}
