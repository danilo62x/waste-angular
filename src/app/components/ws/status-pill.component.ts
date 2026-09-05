import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import type { MtrStatus, PickupStatus, RouteStatus } from '@app/core/data/types';

type Kind = 'pickup' | 'route' | 'mtr';
type Tone = 'brand' | 'success' | 'warning' | 'error' | 'gray' | 'info';

const TONE: Record<Tone, string> = {
  brand: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400',
  success: 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-500',
  warning: 'bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-500',
  error: 'bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500',
  gray: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  info: 'bg-blue-light-50 text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-500',
};

const DOT: Record<Tone, string> = {
  brand: 'bg-brand-500',
  success: 'bg-success-500',
  warning: 'bg-warning-500',
  error: 'bg-error-500',
  gray: 'bg-gray-400',
  info: 'bg-blue-light-500',
};

const PICKUP_TONE: Record<PickupStatus, Tone> = {
  solicitada: 'info',
  agendada: 'brand',
  'em-rota': 'warning',
  coletada: 'success',
  cancelada: 'gray',
};

const ROUTE_TONE: Record<RouteStatus, Tone> = {
  planejada: 'info',
  'em-curso': 'warning',
  concluida: 'success',
};

const MTR_TONE: Record<MtrStatus, Tone> = {
  rascunho: 'gray',
  emitido: 'brand',
  recebido: 'success',
  cancelado: 'error',
};

/** Pílula de situação para coleta, rota e manifesto — a mesma linguagem visual. */
@Component({
  selector: 'ws-status-pill',
  standalone: true,
  imports: [TranslocoModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span [class]="classes()">
      <span [class]="'h-1.5 w-1.5 rounded-full ' + dotClass()"></span>
      {{ group() + '.' + status() | transloco }}
    </span>
  `,
})
export class StatusPillComponent {
  readonly kind = input.required<Kind>();
  readonly status = input.required<string>();
  readonly size = input<'sm' | 'md'>('md');

  private readonly tone = computed<Tone>(() => {
    const status = this.status();
    if (this.kind() === 'pickup') return PICKUP_TONE[status as PickupStatus] ?? 'gray';
    if (this.kind() === 'route') return ROUTE_TONE[status as RouteStatus] ?? 'gray';
    return MTR_TONE[status as MtrStatus] ?? 'gray';
  });

  protected readonly group = computed(() =>
    this.kind() === 'pickup' ? 'pickupStatus' : this.kind() === 'route' ? 'routeStatus' : 'mtrStatus'
  );

  protected readonly dotClass = computed(() => DOT[this.tone()]);

  protected readonly classes = computed(() => {
    const pad = this.size() === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
    return `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-medium ${pad} ${TONE[this.tone()]}`;
  });
}
