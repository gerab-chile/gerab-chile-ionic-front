import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SkeletonSize, SkeletonSizeClass } from './enums';

@Component({
  selector: 'app-skeleton',
  template: `<div [class]="'bg-muted animate-pulse rounded-field ' + $sizeClass()"></div>`,
  host: { class: 'block w-full', 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkeletonComponent {
  readonly $size = input<SkeletonSize>(SkeletonSize.XS, {
    alias: 'size',
  });

  protected readonly $sizeClass = computed<SkeletonSizeClass>(() => SkeletonSizeClass[this.$size()]);
}
