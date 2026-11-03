import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MeetingNotice } from '../../data-access/index';

/** Próxima citación de la compañía. */
@Component({
  selector: 'app-meeting-notice-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex items-center gap-3 border p-4 material:border-0 material:shadow-xs' },
  template: `
    @let meetingNotice = $meetingNotice();
    <span class="bg-background border-border flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-lg border" aria-hidden="true">
      <span class="text-accent text-micro font-bold">{{ meetingNotice.weekday }}</span>
      <span class="font-display text-card-title leading-none font-bold">{{ meetingNotice.day }}</span>
    </span>
    <div class="flex flex-col gap-0.5">
      <b class="text-body">{{ meetingNotice.title }}</b>
      <span class="text-caption text-muted-foreground">{{ meetingNotice.detail }}</span>
    </div>
  `,
})
export class MeetingNoticeCardComponent {
  readonly $meetingNotice = input.required<MeetingNotice>({ alias: 'meetingNotice' });
}
