import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import type { ApexOptions } from 'apexcharts';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import {
  co2Avoided,
  diversionByMonth,
  diversionRate,
  kgByMaterial,
  lastMonths,
  materialById,
  monthRange,
  routesInRange,
} from '@app/core/data/query';
import { formatMonth, formatPercent, formatTons } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { ApexChartComponent } from '@app/components/ui/apex-chart.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { KpiCardComponent } from '@app/components/ws/kpi-card.component';
import { DiversionDonutComponent } from '@app/components/ws/diversion-donut.component';
import { StreamPillComponent } from '@app/components/ws/stream-pill.component';
import type { Material, Range } from '@app/core/data/types';

interface CompositionRow {
  material: Material;
  kg: number;
  share: number;
  kgText: string;
  shareText: string;
}

/** Divide o texto do método nos trechos entre crases para destacar a fórmula. */
function formulaParts(text: string): { value: string; code: boolean }[] {
  return text.split('`').map((value, i) => ({ value, code: i % 2 === 1 }));
}

@Component({
  selector: 'app-transparency-page',
  standalone: true,
  imports: [
    TranslocoModule,
    ApexChartComponent,
    IconComponent,
    KpiCardComponent,
    DiversionDonutComponent,
    StreamPillComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8" *transloco="let t">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div class="min-w-0">
          <h1 class="text-title-sm font-bold text-heading">{{ t('transparency.title') }}</h1>
          <p class="mt-2 max-w-2xl text-base text-muted">{{ t('transparency.subtitle') }}</p>
        </div>
        <span
          class="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-400"
        >
          <app-icon name="calendar" [size]="14" />
          {{ t('transparency.period') }}
        </span>
      </header>

      <!-- ---- Os quatro números do período ---- -->
      <section class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ws-kpi-card
          [label]="t('transparency.kpi.diverted')"
          [value]="divertedText()"
          icon="refresh-cw"
          accent="brand"
          [hint]="t('transparency.period')"
        />
        <ws-kpi-card
          [label]="t('transparency.kpi.total')"
          [value]="totalText()"
          icon="truck"
          accent="earth"
          [hint]="t(pl('common.routesCount', routeCount()), { count: routeCount() })"
        />
        <ws-kpi-card
          [label]="t('transparency.kpi.rate')"
          [value]="rateText()"
          icon="chart"
          accent="success"
          [hint]="divertedText() + ' / ' + totalText()"
        />
        <ws-kpi-card
          [label]="t('transparency.kpi.co2')"
          [value]="co2Text()"
          icon="sparkles"
          accent="info"
          [hint]="t('materials.co2Note')"
        />
      </section>

      <!-- ---- Toneladas desviadas por mês ---- -->
      <section class="surface-card mt-6 rounded-2xl border p-5 shadow-theme-sm sm:p-6">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="min-w-0">
            <h2 class="text-lg font-semibold text-heading">{{ t('transparency.monthTitle') }}</h2>
            <p class="mt-1 text-sm text-muted">{{ t('transparency.monthSubtitle') }}</p>
          </div>
          <p class="text-xs text-muted">{{ t('transparency.period') }}</p>
        </div>
        <div class="mt-4">
          <app-apex-chart type="bar" [series]="monthSeries()" [options]="monthOptions()" [height]="330" />
        </div>
      </section>

      <div class="mt-6 grid gap-6 lg:grid-cols-5">
        <!-- ---- Composição por material ---- -->
        <section class="surface-card rounded-2xl border p-5 shadow-theme-sm sm:p-6 lg:col-span-3">
          <h2 class="text-lg font-semibold text-heading">{{ t('transparency.compositionTitle') }}</h2>
          <p class="mt-1 text-sm text-muted">{{ t('transparency.compositionSubtitle') }}</p>
          <div class="mt-4">
            <app-apex-chart
              type="bar"
              [series]="compositionSeries()"
              [options]="compositionOptions()"
              [height]="compositionHeight()"
            />
          </div>

          <ul class="mt-4 divide-y divide-themed border-t border-themed">
            @for (row of composition(); track row.material.id) {
              <li class="flex items-center gap-3 py-2.5">
                <span class="h-2.5 w-2.5 shrink-0 rounded-full" [style.background-color]="row.material.color"></span>
                <span class="min-w-0 flex-1 truncate text-sm text-heading">{{ row.material.name }}</span>
                <ws-stream-pill [stream]="row.material.stream" size="sm" [withIcon]="false" />
                <span class="w-20 shrink-0 text-right text-sm text-body">{{ row.kgText }}</span>
                <span class="w-12 shrink-0 text-right text-xs text-muted">{{ row.shareText }}</span>
              </li>
            }
          </ul>
        </section>

        <!-- ---- Participação por fluxo ---- -->
        <section class="surface-card rounded-2xl border p-5 shadow-theme-sm sm:p-6 lg:col-span-2">
          <h2 class="text-lg font-semibold text-heading">{{ t('transparency.streamTitle') }}</h2>
          <p class="mt-1 text-sm text-muted">{{ t('transparency.period') }}</p>
          <div class="mt-4">
            <ws-diversion-donut [result]="diversion()" [lang]="lang()" [height]="300" />
          </div>
        </section>
      </div>

      <!-- ---- Metodologia ---- -->
      <section class="surface-card mt-6 rounded-2xl border p-5 shadow-theme-sm sm:p-6">
        <div class="flex items-start gap-4">
          <span
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-light-50 text-blue-light-500 dark:bg-blue-light-500/15"
          >
            <app-icon name="info" [size]="20" />
          </span>
          <div class="min-w-0">
            <h2 class="text-lg font-semibold text-heading">{{ t('transparency.methodTitle') }}</h2>
            <p class="mt-2 text-sm leading-relaxed text-muted">
              @for (part of methodParts(); track $index) {
                @if (part.code) {
                  <code
                    class="mx-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[13px] font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-400"
                  >
                    {{ part.value }}
                  </code>
                } @else {
                  <span>{{ part.value }}</span>
                }
              }
            </p>
            <p class="mt-3 text-xs text-muted">{{ t('materials.co2Note') }} · {{ t('common.estimate') }}</p>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class TransparencyPageComponent {
  private waste = inject(WasteService);
  private transloco = inject(TranslocoService);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);

  // "Agora" resolvido UMA vez: os 12 meses e o período saem daqui.
  private readonly months = computed(() => lastMonths(this.waste.seededAt(), 12));

  private readonly range = computed<Range>(() => {
    const months = this.months();
    return { from: monthRange(months[0]).from, to: monthRange(months[months.length - 1]).to };
  });

  protected readonly diversion = computed(() => diversionRate(this.waste.ctx(), this.range()));
  private readonly co2Kg = computed(() => co2Avoided(this.waste.ctx(), this.range()));
  protected readonly routeCount = computed(() => routesInRange(this.waste.routes(), this.range()).length);
  private readonly byMonth = computed(() => diversionByMonth(this.waste.ctx(), this.months()));

  protected readonly divertedText = computed(() => formatTons(this.diversion().divertedKg, this.lang()));
  protected readonly totalText = computed(() => formatTons(this.diversion().totalKg, this.lang()));
  protected readonly rateText = computed(() => formatPercent(this.diversion().rate, this.lang()));
  protected readonly co2Text = computed(() => formatTons(this.co2Kg(), this.lang()));

  /** Composição do período: kg por material cruzado com o cadastro (nome e cor). */
  protected readonly composition = computed<CompositionRow[]>(() => {
    const lang = this.lang();
    const materials = this.waste.materials();
    const byMaterial = kgByMaterial(this.waste.ctx(), this.range());
    const total = [...byMaterial.values()].reduce((acc, kg) => acc + kg, 0);
    return [...byMaterial.entries()]
      .map(([materialId, kg]) => ({ material: materialById(materials, materialId), kg }))
      .filter((row) => row.material !== undefined && row.kg > 0)
      .map((row) => {
        const share = total > 0 ? row.kg / total : 0;
        return {
          material: row.material!,
          kg: row.kg,
          share,
          kgText: formatTons(row.kg, lang),
          shareText: formatPercent(share, lang),
        };
      })
      .sort((a, b) => b.kg - a.kg);
  });

  protected readonly compositionHeight = computed(() => Math.max(260, this.composition().length * 38));

  protected readonly methodParts = computed(() => {
    this.lang();
    return formulaParts(this.transloco.translate('transparency.methodText'));
  });

  // ---- Séries do gráfico mensal (desviado × aterrado, em toneladas) ----
  protected readonly monthSeries = computed<ApexOptions['series']>(() => {
    this.lang();
    const byMonth = this.byMonth();
    return [
      {
        name: this.transloco.translate('transparency.kpi.diverted'),
        data: byMonth.map((m) => Number((m.divertedKg / 1000).toFixed(2))),
      },
      {
        name: this.transloco.translate('destinationKind.aterro'),
        data: byMonth.map((m) => Number(((m.totalKg - m.divertedKg) / 1000).toFixed(2))),
      },
    ];
  });

  protected readonly monthOptions = computed<ApexOptions>(() => {
    const lang = this.lang();
    const byMonth = this.byMonth();
    return {
      chart: { type: 'bar', stacked: true },
      colors: ['#1f9d55', '#98a2b3'],
      plotOptions: { bar: { columnWidth: '55%', borderRadius: 4, borderRadiusApplication: 'end' } },
      xaxis: {
        categories: byMonth.map((m) => formatMonth(m.month, lang)),
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: { labels: { formatter: (value: number) => formatTons(value * 1000, lang) } },
      tooltip: { y: { formatter: (value: number) => formatTons(value * 1000, lang) } },
      legend: { position: 'top', horizontalAlign: 'left' },
      stroke: { width: 0 },
    };
  });

  // ---- Composição por material (barra horizontal, cor de cada material) ----
  protected readonly compositionSeries = computed<ApexOptions['series']>(() => {
    this.lang();
    return [
      {
        name: this.transloco.translate('common.weight'),
        data: this.composition().map((row) => Number((row.kg / 1000).toFixed(2))),
      },
    ];
  });

  protected readonly compositionOptions = computed<ApexOptions>(() => {
    const lang = this.lang();
    const composition = this.composition();
    return {
      chart: { type: 'bar' },
      colors: composition.map((row) => row.material.color),
      plotOptions: { bar: { horizontal: true, distributed: true, borderRadius: 4, barHeight: '65%' } },
      xaxis: {
        categories: composition.map((row) => row.material.name),
        labels: { formatter: (value: string) => formatTons(Number(value) * 1000, lang) },
      },
      legend: { show: false },
      tooltip: { y: { formatter: (value: number) => formatTons(value * 1000, lang) } },
      grid: { xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
    };
  });

  constructor() {
    usePageTitle('transparency.title');
  }
}
