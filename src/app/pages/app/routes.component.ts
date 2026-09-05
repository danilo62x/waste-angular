import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import { routeLoad, vehicleById } from '@app/core/data/query';
import { formatDayLabel, formatKg, formatPct } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { FilterBarComponent } from '@app/components/ui/filter-bar.component';
import { FilterSelectComponent } from '@app/components/ui/filter-select.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { PaginationComponent } from '@app/components/ui/pagination.component';
import { SwitchToggleComponent } from '@app/components/ui/switch-toggle.component';
import { LoadGaugeComponent } from '@app/components/ws/load-gauge.component';
import { StatusPillComponent } from '@app/components/ws/status-pill.component';
import type { Route, RouteLoad, RouteStatus } from '@app/core/data/types';

const PAGE_SIZE = 12;
const STATUSES: RouteStatus[] = ['planejada', 'em-curso', 'concluida'];

interface RouteRow {
  route: Route;
  load: RouteLoad;
  over: boolean;
  dateText: string;
  plate: string;
  model: string;
  stopsText: string;
  overflowText: string;
  loadText: string;
}

@Component({
  selector: 'app-routes-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoModule,
    PageHeaderComponent,
    FilterBarComponent,
    FilterSelectComponent,
    EmptyStateComponent,
    IconComponent,
    PaginationComponent,
    SwitchToggleComponent,
    LoadGaugeComponent,
    StatusPillComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('routes.title')" [subtitle]="t('routes.subtitle')">
        <button
          type="button"
          (click)="onlyOverloaded.set(true)"
          class="inline-flex h-11 items-center gap-2 rounded-lg border border-error-300 bg-error-50 px-4 text-sm font-medium text-error-600 transition hover:bg-error-100 dark:border-error-500/40 dark:bg-error-500/10 dark:text-error-500 dark:hover:bg-error-500/20"
        >
          <app-icon name="alert-triangle" [size]="17" [strokeWidth]="2" />
          {{ t('routes.overflowTitle') }}
          <span class="rounded-full bg-error-500 px-2 py-0.5 text-xs font-bold text-white">{{ totalOver() }}</span>
        </button>
      </app-page-header>

      <app-filter-bar [searchable]="false">
        <app-filter-select [label]="t('routes.filterDate')" [value]="date()" (valueChange)="date.set($event)">
          <option value="">{{ t('common.all') }}</option>
          @for (d of dates(); track d.value) {
            <option [value]="d.value">{{ d.label }}</option>
          }
        </app-filter-select>

        <app-filter-select
          [label]="t('routes.filterVehicle')"
          [value]="vehicleId()"
          (valueChange)="vehicleId.set($event)"
        >
          <option value="">{{ t('common.all') }}</option>
          @for (v of waste.vehicles(); track v.id) {
            <option [value]="v.id">{{ v.plate }} — {{ v.model }}</option>
          }
        </app-filter-select>

        <app-filter-select [label]="t('routes.filterStatus')" [value]="status()" (valueChange)="status.set($event)">
          <option value="">{{ t('common.all') }}</option>
          @for (s of statuses; track s) {
            <option [value]="s">{{ t('routeStatus.' + s) }}</option>
          }
        </app-filter-select>

        <label class="flex items-center gap-2 text-sm text-muted">
          <app-switch-toggle [checked]="onlyOverloaded()" (changed)="onlyOverloaded.set($event)" size="sm" />
          <span class="whitespace-nowrap">{{ t('routes.onlyOverloaded') }}</span>
        </label>

        @if (hasFilters()) {
          <button
            filterAction
            type="button"
            (click)="clearFilters()"
            class="text-sm font-medium text-brand-500 transition hover:text-brand-600"
          >
            {{ t('common.clearFilters') }}
          </button>
        }
      </app-filter-bar>

      <!-- Resumo do filtro: quantas rotas e quantas passam do teto do veículo. -->
      <div class="mb-5 flex flex-wrap items-center gap-2 text-xs">
        <span
          class="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300"
        >
          {{ t(pl('common.routesCount', filtered().length), { count: filtered().length }) }}
        </span>
        <span
          class="inline-flex items-center gap-1.5 rounded-full bg-error-50 px-3 py-1 font-medium text-error-600 dark:bg-error-500/15 dark:text-error-500"
        >
          <app-icon name="alert-triangle" [size]="13" [strokeWidth]="2.2" />
          {{ t('routes.overflowTitle') }}: {{ overCount() }}
        </span>
        <span
          class="inline-flex items-center gap-1.5 rounded-full bg-success-50 px-3 py-1 font-medium text-success-700 dark:bg-success-500/15 dark:text-success-500"
        >
          <app-icon name="check-circle" [size]="13" [strokeWidth]="2.2" />
          {{ t('routes.withinCapacity') }}: {{ filtered().length - overCount() }}
        </span>
      </div>

      @if (pageRows().length) {
        <div class="surface-card overflow-hidden rounded-2xl border shadow-theme-sm">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[68rem] text-left text-sm">
              <thead>
                <tr class="border-b border-themed text-xs uppercase tracking-wider text-muted">
                  <th class="px-5 py-3 font-medium">{{ t('routes.columns.code') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('routes.columns.date') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('routes.columns.vehicle') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('routes.columns.driver') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('routes.columns.stops') }}</th>
                  <th class="w-72 px-5 py-3 font-medium">{{ t('routes.columns.load') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('routes.columns.status') }}</th>
                  <th class="px-5 py-3 text-right font-medium">{{ t('common.actions') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of pageRows(); track row.route.id) {
                  <tr
                    [class]="
                      'border-b border-themed last:border-0 ' + (row.over ? 'bg-error-50/50 dark:bg-error-500/[0.07]' : '')
                    "
                  >
                    <td class="px-5 py-3">
                      <div [class]="'border-l-2 pl-3 ' + (row.over ? 'border-error-500' : 'border-transparent')">
                        <a
                          [routerLink]="['/app/rota', row.route.id]"
                          class="font-semibold text-heading transition hover:text-brand-600 dark:hover:text-brand-400"
                        >
                          {{ row.route.code }}
                        </a>
                        @if (row.over) {
                          <span
                            class="mt-1 flex w-fit items-center gap-1 rounded-full bg-error-500 px-2 py-0.5 text-[11px] font-semibold text-white"
                          >
                            <app-icon name="alert-triangle" [size]="11" [strokeWidth]="2.4" />
                            {{ t('routes.overflowTitle') }}
                          </span>
                        }
                      </div>
                    </td>
                    <td class="whitespace-nowrap px-5 py-3 text-body">{{ row.dateText }}</td>
                    <td class="px-5 py-3">
                      <span class="block font-medium text-body">{{ row.plate }}</span>
                      <span class="block truncate text-xs text-muted">{{ row.model }}</span>
                    </td>
                    <td class="max-w-[12rem] truncate px-5 py-3 text-body">{{ row.route.driver }}</td>
                    <td class="whitespace-nowrap px-5 py-3 text-body">{{ row.stopsText }}</td>
                    <td class="px-5 py-3"><ws-load-gauge [load]="row.load" [lang]="lang()" size="sm" /></td>
                    <td class="px-5 py-3"><ws-status-pill kind="route" [status]="row.route.status" size="sm" /></td>
                    <td class="px-5 py-3">
                      <div class="flex justify-end">
                        <a
                          [routerLink]="['/app/rota', row.route.id]"
                          class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-themed px-3 py-2 text-xs font-medium text-body transition hover:border-brand-300 hover:text-brand-600 dark:hover:text-brand-400"
                        >
                          {{ t('routes.open') }}
                          <app-icon name="chevron-right" [size]="14" />
                        </a>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <!-- A mesma leitura em cartão para telas pequenas fica cara; a tabela
             rola na horizontal e o resumo do estouro vem repetido abaixo. -->
        @if (overCount() > 0) {
          <ul class="mt-4 flex flex-col gap-2">
            @for (row of overRows(); track row.route.id) {
              <li
                class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-error-300 bg-error-50/60 px-4 py-3 text-sm dark:border-error-500/40 dark:bg-error-500/10"
              >
                <app-icon name="alert-triangle" [size]="16" [strokeWidth]="2.2" class="text-error-500" />
                <a [routerLink]="['/app/rota', row.route.id]" class="font-semibold text-error-600 dark:text-error-500">
                  {{ row.route.code }}
                </a>
                <span class="text-error-600 dark:text-error-500">{{ row.overflowText }}</span>
                <span class="ml-auto text-xs font-medium text-error-600 dark:text-error-500">{{ row.loadText }}</span>
              </li>
            }
          </ul>
        }

        @if (totalPages() > 1) {
          <div class="mt-6">
            <app-pagination [page]="page()" [totalPages]="totalPages()" (onChange)="page.set($event)" />
          </div>
        }
      } @else {
        <div class="surface-card rounded-2xl border">
          <app-empty-state icon="truck" [title]="t('routes.empty')" [description]="t('routes.emptyDesc')">
            @if (hasFilters()) {
              <button
                type="button"
                (click)="clearFilters()"
                class="inline-flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
              >
                <app-icon name="refresh-cw" [size]="17" />
                {{ t('common.clearFilters') }}
              </button>
            }
          </app-empty-state>
        </div>
      }
    </div>
  `,
})
export class RoutesPageComponent {
  protected waste = inject(WasteService);
  private transloco = inject(TranslocoService);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);
  protected readonly statuses = STATUSES;

  protected readonly date = signal('');
  protected readonly vehicleId = signal('');
  protected readonly status = signal('');
  protected readonly onlyOverloaded = signal(false);
  protected readonly page = signal(1);

  // Toda a lista já vem com a carga resolvida: a ocupação é o que a tela
  // ordena, filtra e destaca, então calcular uma vez evita `routeLoad` por célula.
  private readonly rows = computed<RouteRow[]>(() => {
    const lang = this.lang();
    const vehicles = this.waste.vehicles();
    const pl = this.pl;
    const translate = (key: string, params?: Record<string, unknown>) => this.transloco.translate(key, params);
    return [...this.waste.routes()]
      .sort((a, b) => b.date.localeCompare(a.date) || a.vehicleId - b.vehicleId)
      .map((route) => {
        const load = routeLoad(route, vehicles);
        const vehicle = vehicleById(vehicles, route.vehicleId);
        return {
          route,
          load,
          over: load.overflowFromOrder !== null,
          dateText: formatDayLabel(route.date, lang),
          plate: vehicle?.plate ?? '—',
          model: vehicle?.model ?? '—',
          stopsText: translate(pl('common.stopsCount', route.stops.length), { count: route.stops.length }),
          overflowText: translate('routes.overflowText', {
            kg: formatKg(load.overflowKg, lang),
            order: load.overflowFromOrder,
          }),
          loadText: `${formatKg(load.total, lang)} / ${formatKg(load.capacity, lang)} · ${formatPct(
            load.ratio * 100,
            lang,
            0
          )}`,
        };
      });
  });

  protected readonly totalOver = computed(() => this.rows().filter((r) => r.over).length);

  protected readonly dates = computed(() => {
    const lang = this.lang();
    return [...new Set(this.rows().map((r) => r.route.date))].map((value) => ({
      value,
      label: formatDayLabel(value, lang),
    }));
  });

  protected readonly filtered = computed(() => {
    const date = this.date();
    const vehicleId = this.vehicleId();
    const status = this.status();
    const onlyOverloaded = this.onlyOverloaded();
    return this.rows().filter((row) => {
      if (date && row.route.date !== date) return false;
      if (vehicleId && String(row.route.vehicleId) !== vehicleId) return false;
      if (status && row.route.status !== status) return false;
      if (onlyOverloaded && !row.over) return false;
      return true;
    });
  });

  protected readonly overCount = computed(() => this.filtered().filter((r) => r.over).length);
  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)));
  protected readonly pageRows = computed(() =>
    this.filtered().slice((this.page() - 1) * PAGE_SIZE, this.page() * PAGE_SIZE)
  );
  protected readonly overRows = computed(() => this.pageRows().filter((row) => row.over));

  protected readonly hasFilters = computed(() =>
    Boolean(this.date() || this.vehicleId() || this.status() || this.onlyOverloaded())
  );

  constructor() {
    usePageTitle('routes.title');

    // Trocou o filtro, volta para a primeira página — senão a lista some.
    effect(() => {
      this.date();
      this.vehicleId();
      this.status();
      this.onlyOverloaded();
      this.page.set(1);
    });
  }

  protected clearFilters() {
    this.date.set('');
    this.vehicleId.set('');
    this.status.set('');
    this.onlyOverloaded.set(false);
  }
}
