import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandComponent, ButtonComponent, TplWelcomeComponent } from 'src/ui';

/** 1. Bienvenida: logo vertical blanco sobre rojo. */
@Component({
  selector: 'app-welcome',
  templateUrl: './welcome.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TplWelcomeComponent, BrandComponent, ButtonComponent, RouterLink],
})
export class WelcomeComponent {}
