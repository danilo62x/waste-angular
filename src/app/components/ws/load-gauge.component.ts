import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { formatKg, formatPct } from '@app/lib/format';
import type { RouteLoad } from '@app/core/data/types';

/**
 * Barra de ocupação da carga. Quando a rota estoura, a barra ganha a faixa
 * vermelha do excedente e a marca do teto fica visível — é a leitura rápida
 * de "passou daqui".
 */
@Component({
  selector: 'ws-load-gauge',
  standalone: true,
  imports: [TranslocoModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="w-full" *transloco="let t">
      @if (!compact()) {
        <div class="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
          <span class="font-medium text-heading">
            {{ totalText() }}
            <span class="font-normal text-muted"> / {{ capacityText() }}</span>
          </span>
          <span [class]="over() ? 'font-semibold text-error-600 dark:text-error-500' : 'text-muted'">
            {{ ratioText() }}
          </span>
        </div>
      }

      <div [class]="'relative w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800 ' + height()">
        <div
          [class]="'absolute inset-y-0 left-0 ' + (over() ? 'bg-warning-500' : 'bg-brand-500')"
          [style.width.%]="okWidthClamped()"
        ></div>
        @if (over()) {
          <div class="absolute inset-y-0 bg-error-500" [style.left.%]="okWidth()" [style.width.%]="overWidth()"></div>
          <span class="absolute inset-y-0 w-px bg-gray-900 dark:bg-white" [style.left.%]="okWidth()" aria-hidden="true"></span>
        }
      </div>

      @if (!compact()) {
        <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          @if (over()) {
            <span class="inline-flex items-center gap-1.5 font-medium text-error-600 dark:text-error-500">
              <app-icon name="alert-triangle" [size]="13" [strokeWidth]="2.2" />
              {{ t('routes.overflowText', { kg: overflowText(), order: load().overflowFromOrder }) }}
            </span>
          } @else {
            <span class="inline-flex items-center gap-1.5 text-success-600 dark:text-success-500">
              <app-icon name="check-circle" [size]="13" [strokeWidth]="2.2" />
              {{ t('route.load.free') }}: {{ freeText() }}
            </span>
          }
        </div>
      }
    </div>
  `,
})
export class LoadGaugeComponent {
  readonly load = input.required<RouteLoad>();
  readonly lang = input('pt-BR');
  readonly size = input<'sm' | 'md'>('md');
  /** Esconde os rótulos e deixa só a barra — usado dentro da tabela. */
  readonly compact = input(false);

  protected readonly over = computed(() => this.load().overflowFromOrder !== null);

  // Dentro da capacidade a barra é proporcional ao teto. Estourando, o teto
  // vira uma marca em `capacity/total` e o resto é excedente.
  protected readonly okWidth = computed(() => {
    const load = this.load();
    if (this.over()) return (load.capacity / load.total) * 100;
    return load.capacity > 0 ? (load.total / load.capacity) * 100 : 0;
  });
  protected readonly okWidthClamped = computed(() => Math.min(100, this.okWidth()));
  protected readonly overWidth = computed(() => (this.over() ? 100 - this.okWidth() : 0));

  protected readonly height = computed(() => (this.size() === 'sm' ? 'h-2' : 'h-3'));

  protected readonly totalText = computed(() => formatKg(this.load().total, this.lang()));
  protected readonly capacityText = computed(() => formatKg(this.load().capacity, this.lang()));
  protected readonly ratioText = computed(() => formatPct(this.load().ratio * 100, this.lang(), 0));
  protected readonly overflowText = computed(() => formatKg(this.load().overflowKg, this.lang()));
  protected readonly freeText = computed(() => formatKg(this.load().capacity - this.load().total, this.lang()));
}
