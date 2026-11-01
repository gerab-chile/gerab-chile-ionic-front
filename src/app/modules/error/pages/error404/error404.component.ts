import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandComponent, ButtonComponent, CodeComponent, HeadingComponent } from 'src/ui';

@Component({
  selector: 'app-error404',
  imports: [BrandComponent, CodeComponent, HeadingComponent, ButtonComponent, RouterLink],
  templateUrl: './error404.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Error404Component {}
