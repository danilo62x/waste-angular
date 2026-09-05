import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import { UiService } from '@app/core/services/ui.service';
import { generatorById, materialById, pickupRows, slugify, type PickupRow } from '@app/core/data/query';
import { formatDayLabel, formatKg } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { FilterBarComponent } from '@app/components/ui/filter-bar.component';
import { FilterSelectComponent } from '@app/components/ui/filter-select.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { PaginationComponent } from '@app/components/ui/pagination.component';
import { TabsComponent, type TabItem } from '@app/components/ui/tabs.component';
import { StatusPillComponent } from '@app/components/ws/status-pill.component';
import type { PickupRequest, PickupStatus } from '@app/core/data/types';

const STATUSES: PickupStatus[] = ['solicitada', 'agendada', 'em-rota', 'coletada', 'cancelada'];
const PER_PAGE = 12;

interface RequestRow {
  request: PickupRequest;
  materialsLabel: string;
  kgText: string;
  dateText: string;
}

interface StopRow {
  row: PickupRow;
  generatorName: string;
  address: string;
  kgText: string;
  dateText: string;
}

@Component({
  selector: 'app-pickups-page',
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
    TabsComponent,
    StatusPillComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('pickups.title')" [subtitle]="t('pickups.subtitle')" />

      <app-filter-bar
        [search]="search()"
        (searchChange)="onFilter(search, $event)"
        [searchPlaceholder]="t('common.search')"
      >
        <app-filter-select [value]="status()" (valueChange)="onFilter(status, $event)" [label]="t('pickups.filterStatus')">
          <option value="">{{ t('common.all') }}</option>
          @for (s of statuses; track s) {
            <option [value]="s">{{ t('pickupStatus.' + s) }}</option>
          }
        </app-filter-select>
        <app-filter-select
          [value]="generatorId()"
          (valueChange)="onFilter(generatorId, $event)"
          [label]="t('pickups.filterClient')"
        >
          <option value="">{{ t('common.all') }}</option>
          @for (generator of sortedGenerators(); track generator.id) {
            <option [value]="generator.id">{{ generator.name }}</option>
          }
        </app-filter-select>
        <app-filter-select
          [value]="materialId()"
          (valueChange)="onFilter(materialId, $event)"
          [label]="t('pickups.filterMaterial')"
        >
          <option value="">{{ t('common.all') }}</option>
          @for (material of waste.materials(); track material.id) {
            <option [value]="material.id">{{ material.name }}</option>
          }
        </app-filter-select>

        <span filterAction class="text-xs text-muted">
          {{
            tab() === 0
              ? t(pl('common.itemsCount', requestRows().length), { count: requestRows().length })
              : t(pl('common.stopsCount', routeRows().length), { count: routeRows().length })
          }}
        </span>
      </app-filter-bar>

      <app-tabs [tabs]="tabs()" [value]="tab()" (onChange)="onTab($event)">
        @if (tab() === 0) {
          @if (requestRows().length) {
            <div class="surface-card overflow-hidden rounded-2xl border">
              <div class="overflow-x-auto">
                <table class="w-full min-w-[62rem] text-left">
                  <thead>
                    <tr class="border-b border-themed">
                      <th [class]="th">{{ t('pickups.columns.code') }}</th>
                      <th [class]="th">{{ t('pickups.columns.client') }}</th>
                      <th [class]="th">{{ t('pickups.columns.kind') }}</th>
                      <th [class]="th">{{ t('pickups.columns.materials') }}</th>
                      <th [class]="th + ' text-right'">{{ t('pickups.columns.kg') }}</th>
                      <th [class]="th">{{ t('pickups.columns.window') }}</th>
                      <th [class]="th">{{ t('pickups.columns.date') }}</th>
                      <th [class]="th">{{ t('pickups.columns.status') }}</th>
                      <th [class]="th + ' text-right'">{{ t('common.actions') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of pageRequests(); track row.request.id) {
                      <tr class="border-b border-themed last:border-0">
                        <td [class]="td + ' whitespace-nowrap font-mono font-semibold text-heading'">
                          {{ row.request.code }}
                        </td>
                        <td [class]="td">
                          <div class="max-w-[16rem]">
                            <span class="block truncate font-medium text-heading">{{ row.request.company }}</span>
                            <span class="block truncate text-xs text-muted">
                              {{ row.request.contactName }} · {{ row.request.city }}/{{ row.request.uf }}
                            </span>
                            @if (row.request.generatorId === null) {
                              <span
                                class="mt-1 inline-flex items-center gap-1 rounded-full bg-blue-light-50 px-2 py-0.5 text-[11px] font-medium text-blue-light-700 dark:bg-blue-light-500/15 dark:text-blue-light-500"
                              >
                                <app-icon name="globe" [size]="11" [strokeWidth]="2.2" />
                                {{ t('pickups.fromSite') }}
                              </span>
                            }
                          </div>
                        </td>
                        <td [class]="td + ' whitespace-nowrap text-muted'">{{ t('kind.' + row.request.kind) }}</td>
                        <td [class]="td + ' max-w-[14rem] truncate text-muted'">{{ row.materialsLabel }}</td>
                        <td [class]="td + ' whitespace-nowrap text-right font-medium text-heading'">{{ row.kgText }}</td>
                        <td [class]="td + ' whitespace-nowrap text-muted'">
                          {{ row.request.windowFrom }}–{{ row.request.windowTo }}
                        </td>
                        <td [class]="td + ' whitespace-nowrap text-muted'">{{ row.dateText }}</td>
                        <td [class]="td"><ws-status-pill kind="pickup" [status]="row.request.status" size="sm" /></td>
                        <td [class]="td">
                          <div class="flex items-center justify-end gap-1">
                            @if (row.request.status === 'solicitada' || row.request.status === 'cancelada') {
                              <button
                                type="button"
                                (click)="schedule(row.request)"
                                [title]="t('pickups.schedule')"
                                [attr.aria-label]="t('pickups.schedule')"
                                [class]="iconButton"
                              >
                                <app-icon name="calendar" [size]="15" />
                              </button>
                            }
                            @if (row.request.status !== 'cancelada' && row.request.status !== 'coletada') {
                              <button
                                type="button"
                                (click)="cancel(row.request)"
                                [title]="t('pickups.cancel')"
                                [attr.aria-label]="t('pickups.cancel')"
                                [class]="iconButton + ' hover:border-error-300 hover:text-error-500'"
                              >
                                <app-icon name="ban" [size]="15" />
                              </button>
                            }
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          } @else {
            <div class="surface-card rounded-2xl border">
              <app-empty-state icon="package" [title]="t('pickups.empty')" [description]="t('pickups.emptyDesc')">
                <button
                  type="button"
                  (click)="clearFilters()"
                  class="focus-ring rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
                >
                  {{ t('common.clearFilters') }}
                </button>
              </app-empty-state>
            </div>
          }
        }

        @if (tab() === 1) {
          @if (routeRows().length) {
            <div class="surface-card overflow-hidden rounded-2xl border">
              <div class="overflow-x-auto">
                <table class="w-full min-w-[54rem] text-left">
                  <thead>
                    <tr class="border-b border-themed">
                      <th [class]="th">{{ t('pickups.columns.route') }}</th>
                      <th [class]="th + ' text-right'">{{ t('pickups.columns.order') }}</th>
                      <th [class]="th">{{ t('pickups.columns.client') }}</th>
                      <th [class]="th + ' text-right'">{{ t('pickups.columns.kg') }}</th>
                      <th [class]="th">{{ t('pickups.columns.window') }}</th>
                      <th [class]="th">{{ t('pickups.columns.date') }}</th>
                      <th [class]="th">{{ t('pickups.columns.status') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (item of pageStops(); track item.row.routeId + '-' + item.row.stopId) {
                      <tr class="border-b border-themed last:border-0">
                        <td [class]="td + ' whitespace-nowrap'">
                          <a
                            [routerLink]="['/app/rota', item.row.routeId]"
                            class="font-mono font-semibold text-heading transition hover:text-brand-600 dark:hover:text-brand-400"
                          >
                            {{ item.row.routeCode }}
                          </a>
                        </td>
                        <td [class]="td + ' whitespace-nowrap text-right text-muted'">{{ item.row.order }}</td>
                        <td [class]="td">
                          <div class="max-w-[18rem]">
                            <span class="block truncate text-heading">{{ item.generatorName }}</span>
                            <span class="block truncate text-xs text-muted">{{ item.address }}</span>
                          </div>
                        </td>
                        <td [class]="td + ' whitespace-nowrap text-right font-medium text-heading'">{{ item.kgText }}</td>
                        <td [class]="td + ' whitespace-nowrap text-muted'">
                          {{ item.row.windowFrom }}–{{ item.row.windowTo }}
                        </td>
                        <td [class]="td + ' whitespace-nowrap text-muted'">{{ item.dateText }}</td>
                        <td [class]="td"><ws-status-pill kind="pickup" [status]="item.row.status" size="sm" /></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          } @else {
            <div class="surface-card rounded-2xl border">
              <app-empty-state icon="package" [title]="t('pickups.empty')" [description]="t('pickups.emptyDesc')">
                <button
                  type="button"
                  (click)="clearFilters()"
                  class="focus-ring rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
                >
                  {{ t('common.clearFilters') }}
                </button>
              </app-empty-state>
            </div>
          }
        }
      </app-tabs>

      @if (totalPages() > 1) {
        <div class="mt-6">
          <app-pagination [page]="current()" [totalPages]="totalPages()" (onChange)="page.set($event)" />
        </div>
      }
    </div>
  `,
})
export class PickupsPageComponent {
  protected waste = inject(WasteService);
  private ui = inject(UiService);
  private transloco = inject(TranslocoService);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);
  protected readonly statuses = STATUSES;

  protected readonly th = 'px-5 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted';
  protected readonly td = 'px-5 py-3 text-sm text-body';
  protected readonly iconButton =
    'focus-ring rounded-lg border border-themed p-2 text-muted transition hover:text-brand-600 dark:hover:text-brand-400';

  protected readonly tab = signal(0);
  protected readonly page = signal(1);
  protected readonly search = signal('');
  protected readonly status = signal('');
  protected readonly generatorId = signal('');
  protected readonly materialId = signal('');

  protected readonly sortedGenerators = computed(() =>
    [...this.waste.generators()].sort((a, b) => a.name.localeCompare(b.name))
  );

  protected readonly tabs = computed<TabItem[]>(() => {
    this.lang();
    return [
      { label: this.transloco.translate('pickups.tabs.requests'), icon: 'list' },
      { label: this.transloco.translate('pickups.tabs.done'), icon: 'truck' },
    ];
  });

  // ---- Solicitações ------------------------------------------------------
  protected readonly requestRows = computed<RequestRow[]>(() => {
    const lang = this.lang();
    const term = slugify(this.search());
    const status = this.status();
    const generatorId = this.generatorId();
    const materialId = this.materialId();
    return this.waste
      .requests()
      .filter((request) => {
        if (status && request.status !== status) return false;
        if (generatorId && String(request.generatorId) !== generatorId) return false;
        if (materialId && !request.materialIds.includes(Number(materialId))) return false;
        if (!term) return true;
        return slugify(`${request.code} ${request.company} ${request.contactName} ${request.city}`).includes(term);
      })
      .sort((a, b) => b.preferredDate.localeCompare(a.preferredDate))
      .map((request) => ({
        request,
        materialsLabel: this.materialsLabel(request.materialIds),
        kgText: formatKg(request.estimatedKg, lang),
        dateText: formatDayLabel(request.preferredDate, lang),
      }));
  });

  // ---- Coletas já achatadas das rotas ------------------------------------
  protected readonly routeRows = computed<StopRow[]>(() => {
    const lang = this.lang();
    const generators = this.waste.generators();
    const term = slugify(this.search());
    const status = this.status();
    const generatorId = this.generatorId();
    const materialId = this.materialId();
    return pickupRows(this.waste.routes())
      .filter((row) => {
        if (status && row.status !== status) return false;
        if (generatorId && String(row.generatorId) !== generatorId) return false;
        if (materialId) {
          const generator = generatorById(generators, row.generatorId);
          if (!generator?.materialIds.includes(Number(materialId))) return false;
        }
        if (!term) return true;
        const generator = generatorById(generators, row.generatorId);
        return slugify(`${row.routeCode} ${generator?.name ?? ''}`).includes(term);
      })
      .map((row) => {
        const generator = generatorById(generators, row.generatorId);
        return {
          row,
          generatorName: generator?.name ?? '—',
          address: generator ? `${generator.address.district} · ${generator.address.city}` : '—',
          kgText: formatKg(row.estimatedKg, lang),
          dateText: formatDayLabel(row.date, lang),
        };
      });
  });

  private readonly total = computed(() => (this.tab() === 0 ? this.requestRows().length : this.routeRows().length));
  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / PER_PAGE)));
  protected readonly current = computed(() => Math.min(this.page(), this.totalPages()));

  protected readonly pageRequests = computed(() =>
    this.requestRows().slice((this.current() - 1) * PER_PAGE, this.current() * PER_PAGE)
  );
  protected readonly pageStops = computed(() =>
    this.routeRows().slice((this.current() - 1) * PER_PAGE, this.current() * PER_PAGE)
  );

  constructor() {
    usePageTitle('pickups.title');
  }

  /** Qualquer mexida em filtro volta para a primeira página. */
  protected onFilter(target: { set: (value: string) => void }, value: string) {
    target.set(value);
    this.page.set(1);
  }

  protected onTab(index: number) {
    this.tab.set(index);
    this.page.set(1);
  }

  protected clearFilters() {
    this.search.set('');
    this.status.set('');
    this.generatorId.set('');
    this.materialId.set('');
    this.page.set(1);
  }

  private materialsLabel(ids: number[]) {
    const materials = this.waste.materials();
    const names = ids
      .map((id) => materialById(materials, id)?.name)
      .filter((name): name is string => Boolean(name));
    if (!names.length) return '—';
    // Lista longa vira contagem: a coluna não pode empurrar a tabela.
    return names.length > 2
      ? this.transloco.translate(this.pl('common.materialsCount', names.length), { count: names.length })
      : names.join(', ');
  }

  protected schedule(request: PickupRequest) {
    this.waste.setRequestStatus(request.id, 'agendada');
    this.ui.notifySuccess(this.transloco.translate('pickups.scheduled'));
  }

  protected cancel(request: PickupRequest) {
    this.waste.setRequestStatus(request.id, 'cancelada');
    this.ui.notify(this.transloco.translate('pickups.canceled'), 'warning');
  }
}
