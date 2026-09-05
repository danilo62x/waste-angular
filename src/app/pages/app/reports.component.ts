import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import {
  diversionRate,
  kgByMaterial,
  lastMonths,
  materialById,
  monthRange,
  routeProductivity,
  routesInRange,
  settlementByGenerator,
  vehicleById,
} from '@app/core/data/query';
import {
  formatCurrency,
  formatDayLabel,
  formatKg,
  formatMonth,
  formatNumber,
  formatPercent,
  formatSignedCurrency,
  formatTons,
} from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { TabsComponent, type TabItem } from '@app/components/ui/tabs.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { KpiCardComponent } from '@app/components/ws/kpi-card.component';
import { StreamPillComponent } from '@app/components/ws/stream-pill.component';
import type { Generator, Material } from '@app/core/data/types';

interface DiversionRow {
  generator: Generator;
  rate: number;
  ratePct: number;
  totalText: string;
  divertedText: string;
  rateText: string;
  kindLine: string;
}

interface FinanceLine {
  materialId: number;
  material?: Material;
  kgText: string;
  perTonText: string;
  valueText: string;
  credit: boolean;
}

interface ClientLine {
  generator: Generator;
  summary: string;
  totalText: string;
  credit: boolean;
}

interface ProductivityRow {
  code: string;
  driver: string;
  dateText: string;
  plate: string;
  model: string;
  doneStops: number;
  stops: number;
  netText: string;
  perStopText: string;
  perHourText: string;
  id: number;
}

@Component({
  selector: 'app-reports-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoModule,
    PageHeaderComponent,
    TabsComponent,
    IconComponent,
    KpiCardComponent,
    StreamPillComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('reports.title')" [subtitle]="t('reports.subtitle')">
        <label class="flex items-center gap-2 text-sm text-muted">
          <span class="whitespace-nowrap">{{ t('reports.month') }}</span>
          <select
            name="report-month"
            [ngModel]="activeMonth()"
            (ngModelChange)="month.set($event)"
            class="focus-ring h-11 rounded-lg border border-themed bg-transparent px-3 text-sm text-body"
          >
            @for (m of monthOptions(); track m.value) {
              <option [value]="m.value">{{ m.label }}</option>
            }
          </select>
        </label>
      </app-page-header>

      <div class="surface-card rounded-2xl border p-5">
        <app-tabs [tabs]="tabs()" [value]="tab()" (onChange)="tab.set($event)">
          <!-- ---- 1) Desvio de aterro por cliente ---- -->
          @if (tab() === 0) {
            <section>
              <header class="mb-4">
                <h2 class="text-base font-semibold text-heading">{{ t('reports.diversion.title') }}</h2>
                <p class="mt-0.5 text-sm text-muted">{{ t('reports.diversion.subtitle') }}</p>
              </header>

              @if (diversionRows().length) {
                <div class="overflow-x-auto">
                  <table class="w-full min-w-[48rem] text-left text-sm">
                    <thead>
                      <tr class="border-b border-themed text-xs uppercase tracking-wider text-muted">
                        <th class="px-4 py-3 font-medium">{{ t('reports.diversion.columns.client') }}</th>
                        <th class="px-4 py-3 text-right font-medium">{{ t('reports.diversion.columns.total') }}</th>
                        <th class="px-4 py-3 text-right font-medium">{{ t('reports.diversion.columns.diverted') }}</th>
                        <th class="w-64 px-4 py-3 font-medium">{{ t('reports.diversion.columns.rate') }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (row of diversionRows(); track row.generator.id) {
                        <tr class="border-b border-themed last:border-0">
                          <td class="px-4 py-3">
                            <p class="max-w-[18rem] truncate font-medium text-heading">{{ row.generator.name }}</p>
                            <p class="truncate text-xs text-muted">{{ row.kindLine }}</p>
                          </td>
                          <td class="whitespace-nowrap px-4 py-3 text-right text-muted">{{ row.totalText }}</td>
                          <td class="whitespace-nowrap px-4 py-3 text-right text-body">{{ row.divertedText }}</td>
                          <td class="px-4 py-3">
                            <div class="flex items-center gap-3">
                              <div class="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                                <div class="h-full rounded-full bg-brand-500" [style.width.%]="row.ratePct"></div>
                              </div>
                              <span class="w-12 shrink-0 text-right font-semibold text-heading">{{ row.rateText }}</span>
                            </div>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <p class="py-12 text-center text-sm text-muted">{{ t('reports.diversion.empty') }}</p>
              }
            </section>
          }

          <!-- ---- 2) Receita × custo por material ---- -->
          @if (tab() === 1) {
            <section class="space-y-6">
              <header>
                <h2 class="text-base font-semibold text-heading">{{ t('reports.finance.title') }}</h2>
                <p class="mt-0.5 text-sm text-muted">{{ t('reports.finance.subtitle') }}</p>
              </header>

              @if (financeLines().length) {
                <div class="grid gap-4 sm:grid-cols-3">
                  <ws-kpi-card
                    [label]="t('reports.finance.credits')"
                    [value]="creditsText()"
                    icon="banknote"
                    accent="success"
                  />
                  <ws-kpi-card
                    [label]="t('reports.finance.debits')"
                    [value]="debitsText()"
                    icon="receipt"
                    accent="warning"
                  />
                  <!-- O resultado do mês pode fechar negativo — e isso é a favor do cliente. -->
                  <ws-kpi-card
                    [label]="t('reports.finance.net')"
                    [value]="netText()"
                    icon="calculator"
                    [accent]="favorsClient() ? 'success' : 'brand'"
                    [hint]="favorsClient() ? t('reports.finance.favorClient') : t('reports.finance.favorCompany')"
                  />
                </div>

                <div
                  [class]="
                    'rounded-xl border p-4 ' +
                    (favorsClient()
                      ? 'border-success-200 bg-success-50 dark:border-success-500/30 dark:bg-success-500/10'
                      : 'border-themed bg-gray-50 dark:bg-white/5')
                  "
                >
                  <p
                    [class]="
                      'flex items-center gap-2 text-sm font-semibold ' +
                      (favorsClient() ? 'text-success-700 dark:text-success-500' : 'text-heading')
                    "
                  >
                    <app-icon [name]="favorsClient() ? 'check-circle' : 'info'" [size]="16" />
                    {{ favorsClient() ? t('reports.finance.favorClient') : t('reports.finance.favorCompany') }}
                    <span class="font-bold">{{ netText() }}</span>
                  </p>
                  <p class="mt-1 text-xs text-muted">{{ t('reports.finance.note') }}</p>
                </div>

                <div class="overflow-x-auto">
                  <table class="w-full min-w-[40rem] text-left text-sm">
                    <thead>
                      <tr class="border-b border-themed text-xs uppercase tracking-wider text-muted">
                        <th class="px-4 py-3 font-medium">{{ t('reports.finance.columns.material') }}</th>
                        <th class="px-4 py-3 text-right font-medium">{{ t('reports.finance.columns.kg') }}</th>
                        <th class="px-4 py-3 text-right font-medium">{{ t('common.perTon') }}</th>
                        <th class="px-4 py-3 text-right font-medium">{{ t('reports.finance.columns.value') }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (line of financeLines(); track line.materialId) {
                        <tr class="border-b border-themed last:border-0">
                          <td class="px-4 py-3">
                            <div class="flex items-center gap-2">
                              @if (line.material) {
                                <ws-stream-pill [stream]="line.material!.stream" size="sm" [withIcon]="false" />
                              }
                              <span class="font-medium text-heading">{{ line.material?.name }}</span>
                            </div>
                          </td>
                          <td class="whitespace-nowrap px-4 py-3 text-right text-muted">{{ line.kgText }}</td>
                          <td class="whitespace-nowrap px-4 py-3 text-right text-muted">{{ line.perTonText }}</td>
                          <td
                            [class]="
                              'whitespace-nowrap px-4 py-3 text-right font-semibold ' +
                              (line.credit ? 'text-success-600 dark:text-success-500' : 'text-body')
                            "
                          >
                            {{ line.valueText }}
                          </td>
                        </tr>
                      }
                    </tbody>
                    <tfoot>
                      <tr class="border-t border-themed">
                        <td class="px-4 py-3 font-semibold text-heading" colspan="3">
                          {{ t('reports.finance.net') }}
                        </td>
                        <td
                          [class]="
                            'whitespace-nowrap px-4 py-3 text-right text-base font-bold ' +
                            (favorsClient() ? 'text-success-600 dark:text-success-500' : 'text-heading')
                          "
                        >
                          {{ netText() }}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <div>
                  <h3 class="mb-3 text-sm font-semibold text-heading">{{ t('reports.finance.byClient') }}</h3>
                  <ul class="divide-y divide-themed rounded-xl border border-themed">
                    @for (row of byClient(); track row.generator.id) {
                      <li class="flex items-center justify-between gap-4 px-4 py-3">
                        <div class="min-w-0">
                          <p class="truncate text-sm font-medium text-heading">{{ row.generator.name }}</p>
                          <p class="truncate text-xs text-muted">{{ row.summary }}</p>
                        </div>
                        <span
                          [class]="
                            'shrink-0 text-sm font-bold ' +
                            (row.credit ? 'text-success-600 dark:text-success-500' : 'text-heading')
                          "
                        >
                          {{ row.totalText }}
                        </span>
                      </li>
                    }
                  </ul>
                </div>
              } @else {
                <p class="py-12 text-center text-sm text-muted">{{ t('reports.finance.empty') }}</p>
              }
            </section>
          }

          <!-- ---- 3) Produtividade das rotas concluídas ---- -->
          @if (tab() === 2) {
            <section>
              <header class="mb-4">
                <h2 class="text-base font-semibold text-heading">{{ t('reports.productivity.title') }}</h2>
                <p class="mt-0.5 text-sm text-muted">{{ t('reports.productivity.subtitle') }}</p>
              </header>

              @if (productivityRows().length) {
                <div class="overflow-x-auto">
                  <table class="w-full min-w-[56rem] text-left text-sm">
                    <thead>
                      <tr class="border-b border-themed text-xs uppercase tracking-wider text-muted">
                        <th class="px-4 py-3 font-medium">{{ t('reports.productivity.columns.route') }}</th>
                        <th class="px-4 py-3 font-medium">{{ t('reports.productivity.columns.date') }}</th>
                        <th class="px-4 py-3 font-medium">{{ t('reports.productivity.columns.vehicle') }}</th>
                        <th class="px-4 py-3 text-right font-medium">{{ t('reports.productivity.columns.stops') }}</th>
                        <th class="px-4 py-3 text-right font-medium">{{ t('reports.productivity.columns.net') }}</th>
                        <th class="px-4 py-3 text-right font-medium">
                          {{ t('reports.productivity.columns.perStop') }}
                        </th>
                        <th class="px-4 py-3 text-right font-medium">
                          {{ t('reports.productivity.columns.perHour') }}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (row of productivityRows(); track row.id) {
                        <tr class="border-b border-themed last:border-0">
                          <td class="px-4 py-3">
                            <p class="font-medium text-heading">{{ row.code }}</p>
                            <p class="truncate text-xs text-muted">{{ row.driver }}</p>
                          </td>
                          <td class="whitespace-nowrap px-4 py-3 text-muted">{{ row.dateText }}</td>
                          <td class="px-4 py-3">
                            <p class="text-body">{{ row.plate }}</p>
                            <p class="truncate text-xs text-muted">{{ row.model }}</p>
                          </td>
                          <td class="whitespace-nowrap px-4 py-3 text-right text-muted">
                            <span class="font-medium text-body">{{ row.doneStops }}</span>/{{ row.stops }}
                          </td>
                          <td class="whitespace-nowrap px-4 py-3 text-right font-medium text-heading">
                            {{ row.netText }}
                          </td>
                          <td class="whitespace-nowrap px-4 py-3 text-right text-muted">{{ row.perStopText }}</td>
                          <td class="whitespace-nowrap px-4 py-3 text-right text-muted">{{ row.perHourText }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <p class="py-12 text-center text-sm text-muted">{{ t('reports.productivity.empty') }}</p>
              }
            </section>
          }
        </app-tabs>
      </div>
    </div>
  `,
})
export class ReportsPageComponent {
  private waste = inject(WasteService);
  private transloco = inject(TranslocoService);

  protected readonly lang = activeLang();

  protected readonly tab = signal(0);
  protected readonly month = signal('');

  // "Agora" resolvido UMA vez: tudo abaixo é determinístico a partir daqui.
  private readonly months = computed(() => lastMonths(this.waste.seededAt(), 12));
  protected readonly activeMonth = computed(() => this.month() || this.months()[this.months().length - 1]);
  private readonly range = computed(() => monthRange(this.activeMonth()));

  protected readonly monthOptions = computed(() => {
    const lang = this.lang();
    return [...this.months()].reverse().map((value) => ({ value, label: formatMonth(value, lang) }));
  });

  protected readonly tabs = computed<TabItem[]>(() => {
    this.lang();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { label: t('reports.tabs.diversion'), icon: 'refresh-cw' },
      { label: t('reports.tabs.finance'), icon: 'banknote' },
      { label: t('reports.tabs.productivity'), icon: 'truck' },
    ];
  });

  // ---- 1) Desvio de aterro por cliente — derivado das pesagens -----------
  protected readonly diversionRows = computed<DiversionRow[]>(() => {
    const lang = this.lang();
    const ctx = this.waste.ctx();
    const range = this.range();
    return this.waste
      .generators()
      .map((generator) => ({ generator, result: diversionRate(ctx, range, generator.id) }))
      .filter((row) => row.result.totalKg > 0)
      .sort((a, b) => b.result.rate - a.result.rate)
      .map(({ generator, result }) => ({
        generator,
        rate: result.rate,
        ratePct: Math.min(100, Math.round(result.rate * 100)),
        totalText: formatTons(result.totalKg, lang),
        divertedText: formatTons(result.divertedKg, lang),
        rateText: formatPercent(result.rate, lang),
        kindLine: `${this.transloco.translate('kind.' + generator.kind)} · ${generator.address.city}/${
          generator.address.uf
        }`,
      }));
  });

  // ---- 2) Receita × custo por material ------------------------------------
  private readonly finance = computed(() => {
    const materials = this.waste.materials();
    const byMaterial = kgByMaterial(this.waste.ctx(), this.range());
    const lines = [...byMaterial.entries()]
      .map(([materialId, kg]) => {
        const material = materialById(materials, materialId);
        return { materialId, material, kg, value: (kg / 1000) * (material?.pricePerTon ?? 0) };
      })
      .filter((line) => line.material)
      .sort((a, b) => a.value - b.value);

    let credits = 0;
    let debits = 0;
    for (const line of lines) {
      if (line.value < 0) credits += -line.value;
      else debits += line.value;
    }
    return { lines, credits, debits, net: debits - credits };
  });

  protected readonly financeLines = computed<FinanceLine[]>(() => {
    const lang = this.lang();
    return this.finance().lines.map((line) => ({
      materialId: line.materialId,
      material: line.material,
      kgText: formatKg(line.kg, lang),
      perTonText: formatSignedCurrency(line.material?.pricePerTon ?? 0, lang),
      valueText: formatSignedCurrency(line.value, lang),
      credit: line.value < 0,
    }));
  });

  protected readonly favorsClient = computed(() => this.finance().net < 0);
  protected readonly creditsText = computed(() => formatCurrency(this.finance().credits, this.lang()));
  protected readonly debitsText = computed(() => formatCurrency(this.finance().debits, this.lang()));
  protected readonly netText = computed(() => formatSignedCurrency(this.finance().net, this.lang()));

  protected readonly byClient = computed<ClientLine[]>(() => {
    const lang = this.lang();
    const t = (key: string) => this.transloco.translate(key);
    return settlementByGenerator(this.waste.ctx(), this.waste.generators(), this.activeMonth())
      .slice(0, 10)
      .map(({ generator, settlement }) => ({
        generator,
        summary: `${t('reports.finance.credits')} ${formatCurrency(settlement.credits, lang)} · ${t(
          'reports.finance.debits'
        )} ${formatCurrency(settlement.debits, lang)}`,
        totalText: formatSignedCurrency(settlement.total, lang),
        credit: settlement.total < 0,
      }));
  });

  // ---- 3) Produtividade das rotas concluídas ------------------------------
  protected readonly productivityRows = computed<ProductivityRow[]>(() => {
    const lang = this.lang();
    const vehicles = this.waste.vehicles();
    const weighings = this.waste.weighings();
    return routesInRange(this.waste.routes(), this.range())
      .filter((route) => route.status === 'concluida')
      .map((route) => ({ route, stats: routeProductivity(route, weighings) }))
      .sort((a, b) => b.stats.netKg - a.stats.netKg)
      .map(({ route, stats }) => {
        const vehicle = vehicleById(vehicles, route.vehicleId);
        return {
          id: route.id,
          code: route.code,
          driver: route.driver,
          dateText: formatDayLabel(route.date, lang),
          plate: vehicle?.plate ?? '—',
          model: vehicle?.model ?? '',
          doneStops: stats.doneStops,
          stops: stats.stops,
          netText: formatKg(stats.netKg, lang),
          perStopText: formatKg(stats.kgPerStop, lang),
          perHourText: formatNumber(Math.round(stats.kgPerHour), lang),
        };
      });
  });

  constructor() {
    usePageTitle('reports.title');
  }
}
