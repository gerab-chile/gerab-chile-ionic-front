import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cx } from 'src/app/shared/utils/ckassnames';
import { IconComponent } from '../icon';

export type AvatarSize = 's' | 'm' | 'l';

const SIZES: Record<AvatarSize, string> = {
  s: 'size-8 text-micro',
  m: 'size-10 text-body',
  l: 'size-14 text-card-title',
};

/** Iniciales de una persona (tripulación, perfil). Opcionalmente con check de selección. */
@Component({
  selector: 'app-avatar',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '$classes()', role: 'img', '[attr.aria-label]': '$name()' },
  template: `
    {{ $initials() }}
    @if ($selected()) {
      <span class="bg-success text-primary-foreground border-background absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full border-2">
        <app-icon name="check" [size]="12" [strokeWidth]="3" />
      </span>
    }
  `,
})
export class AvatarComponent {
  readonly $name = input.required<string>({ alias: 'name' });
  readonly $size = input<AvatarSize>('m', { alias: 'size' });
  readonly $selected = input(false, { alias: 'selected', transform: booleanAttribute });

  protected readonly $initials = computed(() =>
    this.$name()
      .trim()
      .split(/\s+/)
      .filter((word) => /^[\p{L}]/u.test(word) && !word.endsWith('.'))
      .slice(0, 2)
      .map((word) => word[0]!.toUpperCase())
      .join(''),
  );

  protected readonly $classes = computed(() =>
    cx('bg-foreground text-background relative inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold', SIZES[this.$size()]),
  );
}
