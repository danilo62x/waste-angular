import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import type { ApexOptions } from 'apexcharts';
import { ApexChartComponent } from '@app/components/ui/apex-chart.component';
import { formatPct, formatTons } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import type { DiversionResult, Stream } from '@app/core/data/types';

const STREAM_COLOR: Record<Stream, string> = {
  reciclavel: '#1f9d55',
  organico: '#38b872',
  rejeito: '#98a2b3',
  perigoso: '#f04438',
};

const ORDER: Stream[] = ['reciclavel', 'organico', 'rejeito', 'perigoso'];

/**
 * A taxa de desvio de aterro em rosca. O número do meio é `divertedKg /
 * totalKg` — derivado das pesagens, nunca de um campo digitado.
 */
@Component({
  selector: 'ws-diversion-donut',
  standalone: true,
  imports: [TranslocoModule, ApexChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-apex-chart type="donut" [series]="series()" [options]="options()" [height]="height()" />
      <p class="mt-2 text-center text-xs text-muted">
        {{ t('transparency.kpi.diverted') }}: {{ divertedText() }} / {{ totalText() }}
      </p>
    </div>
  `,
})
export class DiversionDonutComponent {
  private transloco = inject(TranslocoService);
  private activeLangSignal = activeLang();

  readonly result = input.required<DiversionResult>();
  readonly lang = input('pt-BR');
  readonly height = input(280);

  protected readonly series = computed(() =>
    ORDER.map((s) => Number((this.result().byStream[s] / 1000).toFixed(2)))
  );

  protected readonly divertedText = computed(() => formatTons(this.result().divertedKg, this.lang()));
  protected readonly totalText = computed(() => formatTons(this.result().totalKg, this.lang()));

  protected readonly options = computed<ApexOptions>(() => {
    // Ler o idioma ativo aqui refaz os rótulos a cada troca de idioma.
    this.activeLangSignal();
    const t = (key: string) => this.transloco.translate(key);
    const result = this.result();
    const lang = this.lang();
    return {
      labels: ORDER.map((s) => t(`stream.${s}`)),
      colors: ORDER.map((s) => STREAM_COLOR[s]),
      legend: { position: 'bottom' },
      stroke: { width: 0 },
      dataLabels: { enabled: false },
      tooltip: { y: { formatter: (value: number) => `${value} t` } },
      plotOptions: {
        pie: {
          donut: {
            size: '70%',
            labels: {
              show: true,
              value: {
                formatter: () => formatPct(result.rate * 100, lang, 1),
                fontSize: '26px',
                fontWeight: 700,
              },
              total: {
                show: true,
                label: t('transparency.kpi.rate'),
                formatter: () => formatPct(result.rate * 100, lang, 1),
              },
            },
          },
        },
      },
    };
  });
}
