import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import type { ApexOptions } from 'apexcharts';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import {
  collectedByDay,
  collectedKg,
  divergentWeighings,
  diversionRate,
  draftMtrs,
  expiringLicenses,
  kgByMaterial,
  materialById,
  mtrTotalKg,
  overloadedRoutes,
  routeLoad,
  routesOfDay,
  vehicleById,
  weighingCheck,
} from '@app/core/data/query';
import {
  formatDate,
  formatDayLabel,
  formatKg,
  formatNumber,
  formatPercent,
  formatSignedPct,
} from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { ApexChartComponent } from '@app/components/ui/apex-chart.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { KpiCardComponent } from '@app/components/ws/kpi-card.component';
import { LoadGaugeComponent } from '@app/components/ws/load-gauge.component';
import { StatusPillComponent } from '@app/components/ws/status-pill.component';
import type { Material, Range, Route, RouteLoad } from '@app/core/data/types';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 30;

/** "YYYY-MM-DD" de um instante — o "agora" da tela sai daqui, uma vez só. */
function dayOf(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type AlertTone = 'error' | 'warning' | 'info';

interface OpsAlert {
  id: string;
  tone: AlertTone;
  icon: string;
  text: string;
  to: string;
  bg: string;
}

const ALERT_BG: Record<AlertTone, string> = {
  error: 'bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500',
  warning: 'bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-500',
  info: 'bg-blue-light-50 text-blue-light-600 dark:bg-blue-light-500/15 dark:text-blue-light-500',
};

interface TodayRouteRow {
  route: Route;
  load: RouteLoad;
  over: boolean;
  subtitle: string;
}

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoModule,
    PageHeaderComponent,
    ApexChartComponent,
    EmptyStateComponent,
    IconComponent,
    KpiCardComponent,
    LoadGaugeComponent,
    StatusPillComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('dashboard.title')" [subtitle]="t('dashboard.subtitle')" />

      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ws-kpi-card
          [label]="t('dashboard.kpi.collectedToday')"
          [value]="collectedTodayText()"
          [hint]="todayLabel()"
          icon="truck"
          accent="brand"
        />
        <ws-kpi-card
          [label]="t('dashboard.kpi.diversion')"
          [value]="diversionRateText()"
          [hint]="diversionHint()"
          icon="refresh-cw"
          accent="success"
        />
        <ws-kpi-card
          [label]="t('dashboard.kpi.routesRunning')"
          [value]="runningCountText()"
          [hint]="t(pl('common.stopsCount', runningStops()), { count: runningStops() })"
          icon="map-pin"
          accent="warning"
        />
        <ws-kpi-card
          [label]="t('dashboard.kpi.mtrPending')"
          [value]="draftCountText()"
          [hint]="draftKgText()"
          icon="file-text"
          accent="info"
        />
      </div>

      <div class="mt-6 grid gap-6 xl:grid-cols-3">
        <!-- ---- Coleta por dia ---- -->
        <section class="surface-card min-w-0 rounded-2xl border p-5 shadow-theme-sm xl:col-span-2">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="text-base font-semibold text-heading">{{ t('dashboard.chart.title') }}</h2>
            <p class="text-xs text-muted">{{ t('dashboard.chart.subtitle') }}</p>
          </div>
          @if (byDay().length) {
            <div class="mt-4">
              <app-apex-chart type="area" [height]="290" [series]="daySeries()" [options]="dayOptions()" />
            </div>
          } @else {
            <app-empty-state icon="chart" [title]="t('common.noResults')" />
          }
        </section>

        <!-- ---- Composição por material ---- -->
        <section class="surface-card min-w-0 rounded-2xl border p-5 shadow-theme-sm">
          <h2 class="text-base font-semibold text-heading">{{ t('dashboard.composition.title') }}</h2>
          <p class="mt-1 text-xs text-muted">{{ t('dashboard.composition.subtitle') }}</p>
          @if (composition().length) {
            <div class="mt-4">
              <app-apex-chart
                type="donut"
                [height]="300"
                [series]="compositionSeries()"
                [options]="compositionOptions()"
              />
            </div>
          } @else {
            <app-empty-state icon="package" [title]="t('common.noResults')" />
          }
        </section>
      </div>

      <div class="mt-6 grid gap-6 xl:grid-cols-2">
        <!-- ---- Alertas ---- -->
        <section class="surface-card min-w-0 rounded-2xl border p-5 shadow-theme-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-base font-semibold text-heading">{{ t('dashboard.alerts.title') }}</h2>
            @if (alerts().length > 0) {
              <span
                class="rounded-full bg-error-50 px-2.5 py-1 text-xs font-semibold text-error-600 dark:bg-error-500/15 dark:text-error-500"
              >
                {{ t(pl('common.itemsCount', alerts().length), { count: alerts().length }) }}
              </span>
            }
          </div>

          @if (alerts().length) {
            <ul class="mt-4 divide-y divide-themed">
              @for (alert of alerts(); track alert.id) {
                <li>
                  <a
                    [routerLink]="alert.to"
                    class="group flex items-center gap-3 py-3 transition hover:bg-gray-50 dark:hover:bg-white/[0.03]"
                  >
                    <span [class]="'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ' + alert.bg">
                      <app-icon [name]="alert.icon" [size]="17" [strokeWidth]="2" />
                    </span>
                    <p class="min-w-0 flex-1 text-sm text-body group-hover:text-heading">{{ alert.text }}</p>
                    <app-icon name="chevron-right" [size]="16" class="shrink-0 text-muted" />
                  </a>
                </li>
              }
            </ul>
          } @else {
            <app-empty-state
              icon="check-circle"
              [title]="t('dashboard.alerts.none')"
              [description]="t('dashboard.alerts.noneDesc')"
            />
          }
        </section>

        <!-- ---- Rotas de hoje ---- -->
        <section class="surface-card min-w-0 rounded-2xl border p-5 shadow-theme-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-base font-semibold text-heading">{{ t('dashboard.routesToday.title') }}</h2>
            <a routerLink="/app/rotas" class="text-xs font-medium text-brand-500 transition hover:text-brand-600">
              {{ t('common.viewAll') }}
            </a>
          </div>

          @if (todayRoutes().length) {
            <ul class="mt-4 flex flex-col gap-3">
              @for (row of todayRoutes(); track row.route.id) {
                <li
                  [class]="
                    'rounded-xl border p-4 transition ' +
                    (row.over
                      ? 'border-error-300 bg-error-50/40 dark:border-error-500/40 dark:bg-error-500/5'
                      : 'border-themed')
                  "
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <a
                      [routerLink]="['/app/rota', row.route.id]"
                      class="text-sm font-semibold text-heading transition hover:text-brand-600 dark:hover:text-brand-400"
                    >
                      {{ row.route.code }}
                    </a>
                    <ws-status-pill kind="route" [status]="row.route.status" size="sm" />
                  </div>
                  <p class="mt-1 truncate text-xs text-muted">{{ row.subtitle }}</p>
                  <div class="mt-3">
                    <ws-load-gauge [load]="row.load" [lang]="lang()" size="sm" />
                  </div>
                </li>
              }
            </ul>
          } @else {
            <app-empty-state
              icon="truck"
              [title]="t('dashboard.routesToday.empty')"
              [description]="t('dashboard.routesToday.emptyDesc')"
            >
              <a
                routerLink="/app/rotas"
                class="inline-flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
              >
                <app-icon name="truck" [size]="17" />
                {{ t('routes.title') }}
              </a>
            </app-empty-state>
          }
        </section>
      </div>
    </div>
  `,
})
export class DashboardPageComponent {
  private waste = inject(WasteService);
  private transloco = inject(TranslocoService);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);

  // "Agora" resolvido UMA vez pela semente da base — nada de `Date.now()` no render.
  private readonly today = computed(() => dayOf(this.waste.seededAt()));
  private readonly range30 = computed<Range>(() => ({
    from: dayOf(this.waste.seededAt() - (WINDOW_DAYS - 1) * DAY_MS),
    to: this.today(),
  }));

  // ---- KPIs -------------------------------------------------------------
  private readonly collectedToday = computed(() =>
    collectedKg(this.waste.ctx(), { from: this.today(), to: this.today() })
  );
  private readonly diversion = computed(() => diversionRate(this.waste.ctx(), this.range30()));
  private readonly running = computed(() => this.waste.routes().filter((r) => r.status === 'em-curso'));
  private readonly drafts = computed(() => draftMtrs(this.waste.mtrs()));
  protected readonly runningStops = computed(() => this.running().reduce((acc, r) => acc + r.stops.length, 0));
  private readonly draftKg = computed(() => this.drafts().reduce((acc, m) => acc + mtrTotalKg(m), 0));

  protected readonly collectedTodayText = computed(() => formatKg(this.collectedToday(), this.lang()));
  protected readonly todayLabel = computed(() => formatDayLabel(this.today(), this.lang()));
  protected readonly diversionRateText = computed(() => formatPercent(this.diversion().rate, this.lang()));
  protected readonly diversionHint = computed(() => {
    const lang = this.lang();
    const diversion = this.diversion();
    return `${formatKg(diversion.divertedKg, lang)} / ${formatKg(diversion.totalKg, lang)}`;
  });
  protected readonly runningCountText = computed(() => formatNumber(this.running().length, this.lang()));
  protected readonly draftCountText = computed(() => formatNumber(this.drafts().length, this.lang()));
  protected readonly draftKgText = computed(() => formatKg(this.draftKg(), this.lang()));

  // ---- Coleta por dia ---------------------------------------------------
  protected readonly byDay = computed(() => collectedByDay(this.waste.ctx(), this.range30()));

  protected readonly daySeries = computed<ApexOptions['series']>(() => {
    this.lang();
    return [{ name: this.transloco.translate('dashboard.chart.title'), data: this.byDay().map((d) => Math.round(d.kg)) }];
  });

  protected readonly dayOptions = computed<ApexOptions>(() => {
    const lang = this.lang();
    const byDay = this.byDay();
    return {
      chart: { id: 'ws-collected-by-day' },
      colors: ['#12b76a'],
      xaxis: {
        categories: byDay.map((d) => formatDayLabel(d.date, lang)),
        labels: { rotate: 0, hideOverlappingLabels: true },
        tickAmount: 8,
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: { labels: { formatter: (v: number) => formatNumber(Math.round(v), lang) } },
      fill: { type: 'gradient', gradient: { opacityFrom: 0.35, opacityTo: 0.03 } },
      tooltip: { y: { formatter: (v: number) => formatKg(v, lang) } },
    };
  });

  // ---- Composição por material -----------------------------------------
  protected readonly composition = computed<{ material: Material; kg: number }[]>(() => {
    const materials = this.waste.materials();
    const map = kgByMaterial(this.waste.ctx(), this.range30());
    return [...map.entries()]
      .map(([materialId, kg]) => ({ material: materialById(materials, materialId), kg }))
      .filter((row): row is { material: Material; kg: number } => Boolean(row.material))
      .sort((a, b) => b.kg - a.kg);
  });

  protected readonly compositionSeries = computed<ApexOptions['series']>(() =>
    this.composition().map((row) => Math.round(row.kg))
  );

  protected readonly compositionOptions = computed<ApexOptions>(() => {
    const lang = this.lang();
    const composition = this.composition();
    return {
      chart: { id: 'ws-composition' },
      labels: composition.map((row) => row.material.name),
      colors: composition.map((row) => row.material.color),
      stroke: { width: 0 },
      legend: { position: 'bottom', itemMargin: { horizontal: 8, vertical: 3 } },
      plotOptions: { pie: { donut: { size: '62%' } } },
      tooltip: { y: { formatter: (v: number) => formatKg(v, lang) } },
    };
  });

  // ---- Alertas ----------------------------------------------------------
  // Toda linha aqui sai de uma regra de `query.ts`: capacidade estourada,
  // rateio fora da tolerância, licença vencendo e manifesto em rascunho.
  protected readonly alerts = computed<OpsAlert[]>(() => {
    const lang = this.lang();
    const t = (key: string, params?: Record<string, unknown>) => this.transloco.translate(key, params);
    const vehicles = this.waste.vehicles();
    const now = this.waste.seededAt();
    const out: OpsAlert[] = [];

    for (const route of overloadedRoutes(this.waste.routes(), vehicles)) {
      const load = routeLoad(route, vehicles);
      out.push({
        id: `overload-${route.id}`,
        tone: 'error',
        bg: ALERT_BG.error,
        icon: 'alert-triangle',
        text: t('dashboard.alerts.overload', {
          route: route.code,
          kg: formatKg(load.overflowKg, lang),
          order: load.overflowFromOrder,
        }),
        to: `/app/rota/${route.id}`,
      });
    }

    for (const weighing of divergentWeighings(this.waste.weighings())) {
      const check = weighingCheck(weighing);
      out.push({
        id: `divergence-${weighing.id}`,
        tone: 'warning',
        bg: ALERT_BG.warning,
        icon: 'calculator',
        text: t('dashboard.alerts.divergence', {
          ticket: weighing.ticket,
          pct: formatSignedPct(check.diffPct, lang),
        }),
        to: '/app/balanca',
      });
    }

    for (const destination of expiringLicenses(this.waste.destinations(), now, 45)) {
      out.push({
        id: `license-${destination.id}`,
        tone: 'warning',
        bg: ALERT_BG.warning,
        icon: 'shield-check',
        text: t('dashboard.alerts.license', {
          name: destination.name,
          date: formatDate(destination.licenseUntil, lang),
        }),
        to: '/app/configuracoes',
      });
    }

    const drafts = this.drafts();
    if (drafts.length) {
      out.push({
        id: 'drafts',
        tone: 'info',
        bg: ALERT_BG.info,
        icon: 'file-text',
        text: t(this.pl('dashboard.alerts.drafts', drafts.length), { count: drafts.length }),
        to: '/app/mtr',
      });
    }

    return out;
  });

  // ---- Rotas de hoje ----------------------------------------------------
  protected readonly todayRoutes = computed<TodayRouteRow[]>(() => {
    const lang = this.lang();
    const vehicles = this.waste.vehicles();
    return routesOfDay(this.waste.routes(), this.today()).map((route) => {
      const load = routeLoad(route, vehicles);
      const vehicle = vehicleById(vehicles, route.vehicleId);
      const stops = this.transloco.translate(this.pl('common.stopsCount', route.stops.length), {
        count: route.stops.length,
      });
      return {
        route,
        load,
        over: load.overflowFromOrder !== null,
        subtitle: `${vehicle?.plate ?? '—'} · ${vehicle?.model ?? '—'} · ${route.driver} · ${stops}`,
      };
    });
  });

  constructor() {
    usePageTitle('dashboard.title');
  }
}
