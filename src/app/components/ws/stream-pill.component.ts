import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import type { Stream } from '@app/core/data/types';

const STYLES: Record<Stream, string> = {
  reciclavel: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400',
  organico: 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-500',
  rejeito: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  perigoso: 'bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500',
};

const ICONS: Record<Stream, string> = {
  reciclavel: 'refresh-cw',
  organico: 'sparkles',
  rejeito: 'trash',
  perigoso: 'alert-triangle',
};

@Component({
  selector: 'ws-stream-pill',
  standalone: true,
  imports: [TranslocoModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span [class]="classes()">
      @if (withIcon()) {
        <app-icon [name]="icon()" [size]="size() === 'sm' ? 11 : 13" [strokeWidth]="2.2" />
      }
      {{ 'stream.' + stream() | transloco }}
    </span>
  `,
})
export class StreamPillComponent {
  readonly stream = input.required<Stream>();
  readonly size = input<'sm' | 'md'>('md');
  readonly withIcon = input(true);

  protected readonly icon = computed(() => ICONS[this.stream()]);
  protected readonly classes = computed(() => {
    const pad = this.size() === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
    return `inline-flex items-center gap-1.5 rounded-full font-medium ${pad} ${STYLES[this.stream()]}`;
  });
}
