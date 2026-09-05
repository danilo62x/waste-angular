import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import { UiService } from '@app/core/services/ui.service';
import { wsImage } from '@app/core/data/mock';
import {
  diversionRate,
  lastMonths,
  materialById,
  materialsSorted,
  monthRange,
  settlement,
} from '@app/core/data/query';
import { formatCurrency, formatDate, formatKg, formatMonth, formatSignedCurrency } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { FilterBarComponent } from '@app/components/ui/filter-bar.component';
import { FilterSelectComponent } from '@app/components/ui/filter-select.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { PaginationComponent } from '@app/components/ui/pagination.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { AvatarComponent } from '@app/components/ui/avatar.component';
import { BadgeComponent } from '@app/components/ui/badge.component';
import { ModalComponent } from '@app/components/ui/modal.component';
import { DrawerComponent } from '@app/components/ui/drawer.component';
import { SwitchToggleComponent } from '@app/components/ui/switch-toggle.component';
import { StreamPillComponent } from '@app/components/ws/stream-pill.component';
import { DiversionDonutComponent } from '@app/components/ws/diversion-donut.component';
import type { Frequency, Generator, GeneratorKind, Material } from '@app/core/data/types';

const KINDS: GeneratorKind[] = ['condominio', 'escola', 'industria', 'comercio', 'evento'];
const FREQUENCIES: Frequency[] = ['semanal', 'quinzenal', 'mensal', 'sob-demanda'];
const PAGE_SIZE = 8;

interface FormState {
  id?: number;
  name: string;
  kind: GeneratorKind;
  cnpj: string;
  contact: string;
  email: string;
  phone: string;
  street: string;
  district: string;
  city: string;
  uf: string;
  zip: string;
  frequency: Frequency;
  materialIds: number[];
  contractSince: string;
  active: boolean;
}

function emptyForm(contractSince: string): FormState {
  return {
    name: '',
    kind: 'condominio',
    cnpj: '',
    contact: '',
    email: '',
    phone: '',
    street: '',
    district: '',
    city: '',
    uf: 'SP',
    zip: '',
    frequency: 'semanal',
    materialIds: [],
    contractSince,
    active: true,
  };
}

function toForm(generator: Generator): FormState {
  return {
    id: generator.id,
    name: generator.name,
    kind: generator.kind,
    cnpj: generator.cnpj,
    contact: generator.contact,
    email: generator.email,
    phone: generator.phone,
    street: generator.address.street,
    district: generator.address.district,
    city: generator.address.city,
    uf: generator.address.uf,
    zip: generator.address.zip,
    frequency: generator.frequency,
    materialIds: [...generator.materialIds],
    contractSince: generator.contractSince,
    active: generator.active,
  };
}

interface ClientRow {
  generator: Generator;
  avatar: string;
  materialNames: string;
  sinceText: string;
}

interface SettlementRow {
  materialId: number;
  material?: Material;
  kgText: string;
  valueText: string;
  credit: boolean;
}

@Component({
  selector: 'app-clients-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoModule,
    PageHeaderComponent,
    FilterBarComponent,
    FilterSelectComponent,
    EmptyStateComponent,
    PaginationComponent,
    IconComponent,
    AvatarComponent,
    BadgeComponent,
    ModalComponent,
    DrawerComponent,
    SwitchToggleComponent,
    StreamPillComponent,
    DiversionDonutComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('clients.title')" [subtitle]="t('clients.subtitle')">
        <button
          type="button"
          (click)="openNew()"
          class="inline-flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
        >
          <app-icon name="plus" [size]="18" />
          {{ t('clients.new') }}
        </button>
      </app-page-header>

      <app-filter-bar
        [search]="search()"
        (searchChange)="onFilter(search, $event)"
        [searchPlaceholder]="t('clients.searchPlaceholder')"
      >
        <app-filter-select [value]="kind()" (valueChange)="onFilter(kind, $event)" [label]="t('clients.filterKind')">
          <option value="">{{ t('common.all') }}</option>
          @for (k of kinds; track k) {
            <option [value]="k">{{ t('kind.' + k) }}</option>
          }
        </app-filter-select>
        <app-filter-select
          [value]="active()"
          (valueChange)="onFilter(active, $event)"
          [label]="t('clients.filterActive')"
        >
          <option value="">{{ t('common.all') }}</option>
          <option value="yes">{{ t('clients.active') }}</option>
          <option value="no">{{ t('clients.inactive') }}</option>
        </app-filter-select>

        <span filterAction class="text-sm text-muted">
          {{ t(pl('common.clientsCount', rows().length), { count: rows().length }) }}
        </span>
      </app-filter-bar>

      @if (pageRows().length) {
        <div class="surface-card overflow-hidden rounded-2xl border">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[68rem] text-left text-sm">
              <thead>
                <tr class="border-b border-themed text-xs uppercase tracking-wider text-muted">
                  <th class="px-5 py-3 font-medium">{{ t('clients.columns.name') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('clients.columns.kind') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('clients.columns.frequency') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('clients.columns.materials') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('clients.columns.city') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('clients.columns.since') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('clients.columns.status') }}</th>
                  <th class="px-5 py-3 text-right font-medium">{{ t('common.actions') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of pageRows(); track row.generator.id) {
                  <tr class="border-b border-themed last:border-0">
                    <td class="px-5 py-3">
                      <button type="button" (click)="selectedId.set(row.generator.id)" class="flex items-center gap-3 text-left">
                        <app-avatar [src]="row.avatar" [name]="row.generator.contact" size="sm" />
                        <span class="block min-w-0 max-w-[16rem]">
                          <span class="block truncate font-medium text-heading">{{ row.generator.name }}</span>
                          <span class="block truncate text-xs text-muted">{{ row.generator.contact }}</span>
                        </span>
                      </button>
                    </td>
                    <td class="whitespace-nowrap px-5 py-3 text-muted">{{ t('kind.' + row.generator.kind) }}</td>
                    <td class="whitespace-nowrap px-5 py-3 text-muted">
                      {{ t('frequency.' + row.generator.frequency) }}
                    </td>
                    <td class="px-5 py-3">
                      <p class="font-medium text-body">
                        {{
                          t(pl('common.materialsCount', row.generator.materialIds.length), {
                            count: row.generator.materialIds.length
                          })
                        }}
                      </p>
                      <p class="max-w-[14rem] truncate text-xs text-muted">{{ row.materialNames }}</p>
                    </td>
                    <td class="whitespace-nowrap px-5 py-3 text-muted">
                      {{ row.generator.address.city }}/{{ row.generator.address.uf }}
                    </td>
                    <td class="whitespace-nowrap px-5 py-3 text-muted">{{ row.sinceText }}</td>
                    <td class="px-5 py-3">
                      <div class="flex items-center gap-2">
                        <app-switch-toggle
                          size="sm"
                          [checked]="row.generator.active"
                          (changed)="waste.toggleGeneratorActive(row.generator.id)"
                        />
                        <span class="text-xs text-muted">
                          {{ row.generator.active ? t('clients.active') : t('clients.inactive') }}
                        </span>
                      </div>
                    </td>
                    <td class="px-5 py-3">
                      <div class="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          (click)="selectedId.set(row.generator.id)"
                          [title]="t('common.details')"
                          [attr.aria-label]="t('common.details')"
                          class="rounded-lg border border-themed p-2 text-muted transition hover:text-brand-600"
                        >
                          <app-icon name="chart" [size]="15" />
                        </button>
                        <button
                          type="button"
                          (click)="edit(row.generator)"
                          [title]="t('common.edit')"
                          [attr.aria-label]="t('common.edit')"
                          class="rounded-lg border border-themed p-2 text-muted transition hover:text-brand-600"
                        >
                          <app-icon name="edit" [size]="15" />
                        </button>
                        <button
                          type="button"
                          (click)="remove(row.generator)"
                          [title]="t('common.remove')"
                          [attr.aria-label]="t('common.remove')"
                          class="rounded-lg border border-themed p-2 text-muted transition hover:text-error-500"
                        >
                          <app-icon name="trash" [size]="15" />
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="mt-6">
          <app-pagination [page]="current()" [totalPages]="totalPages()" (onChange)="page.set($event)" />
        </div>
      } @else {
        <div class="surface-card rounded-2xl border">
          <app-empty-state icon="users" [title]="t('clients.empty')" [description]="t('clients.emptyDesc')">
            <button
              type="button"
              (click)="resetFilters()"
              class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
            >
              {{ t('common.clearFilters') }}
            </button>
          </app-empty-state>
        </div>
      }

      <!-- ---- Painel do cliente: desvio de aterro + acerto do mês ---------- -->
      <app-drawer
        [open]="selected() !== null"
        (closed)="selectedId.set(null)"
        [title]="selected()?.name"
        [subtitle]="drawerSubtitle()"
        width="max-w-2xl"
      >
        @if (selected(); as selected) {
          @if (diversion(); as diversion) {
            @if (account(); as account) {
              <div class="space-y-5">
                <div class="surface-card rounded-xl border p-4">
                  <div class="flex items-start gap-3">
                    <app-avatar [src]="selectedAvatar()" [name]="selected.contact" size="md" />
                    <div class="min-w-0">
                      <p class="font-medium text-heading">{{ selected.contact }}</p>
                      <p class="truncate text-xs text-muted">{{ selected.email }}</p>
                      <p class="text-xs text-muted">{{ selected.phone }}</p>
                    </div>
                    <span class="ml-auto">
                      @if (selected.active) {
                        <app-badge color="success" [dot]="true">{{ t('clients.active') }}</app-badge>
                      } @else {
                        <app-badge color="gray" [dot]="true">{{ t('clients.inactive') }}</app-badge>
                      }
                    </span>
                  </div>
                  <dl class="mt-4 grid gap-3 border-t border-themed pt-4 text-xs sm:grid-cols-2">
                    <div>
                      <dt class="text-muted">{{ t('clients.form.street') }}</dt>
                      <dd class="text-body">{{ selected.address.street }} — {{ selected.address.district }}</dd>
                    </div>
                    <div>
                      <dt class="text-muted">{{ t('clients.columns.city') }}</dt>
                      <dd class="text-body">
                        {{ selected.address.city }}/{{ selected.address.uf }} · {{ selected.address.zip }}
                      </dd>
                    </div>
                    <div>
                      <dt class="text-muted">{{ t('clients.form.cnpj') }}</dt>
                      <dd class="text-body">{{ selected.cnpj }}</dd>
                    </div>
                    <div>
                      <dt class="text-muted">{{ t('clients.columns.since') }}</dt>
                      <dd class="text-body">{{ selectedSince() }}</dd>
                    </div>
                  </dl>
                  <div class="mt-4 flex flex-wrap gap-1.5 border-t border-themed pt-4">
                    @for (material of selectedMaterials(); track material.id) {
                      <span class="inline-flex items-center gap-1.5 text-xs text-body">
                        <ws-stream-pill [stream]="material.stream" size="sm" [withIcon]="false" />
                        {{ material.name }}
                      </span>
                    }
                  </div>
                </div>

                <label class="flex items-center gap-2 text-sm text-muted">
                  <span class="whitespace-nowrap">{{ t('common.month') }}</span>
                  <select
                    name="month"
                    [ngModel]="activeMonth()"
                    (ngModelChange)="month.set($event)"
                    class="focus-ring rounded-lg border border-themed bg-transparent px-3 py-2 text-sm text-body"
                  >
                    @for (m of monthOptions(); track m.value) {
                      <option [value]="m.value">{{ m.label }}</option>
                    }
                  </select>
                </label>

                <section class="surface-card rounded-xl border p-4">
                  <h3 class="text-sm font-semibold text-heading">{{ t('clients.diversionTitle') }}</h3>
                  <p class="mt-0.5 text-xs text-muted">{{ t('reports.diversion.subtitle') }}</p>
                  @if (diversion.totalKg > 0) {
                    <div class="mt-3"><ws-diversion-donut [result]="diversion" [lang]="lang()" [height]="260" /></div>
                  } @else {
                    <p class="mt-6 text-center text-sm text-muted">{{ t('reports.diversion.empty') }}</p>
                  }
                </section>

                <section class="surface-card rounded-xl border p-4">
                  <h3 class="text-sm font-semibold text-heading">{{ t('clients.settlementTitle') }}</h3>
                  <p class="mt-0.5 text-xs text-muted">{{ t('clients.settlementNote') }}</p>

                  @if (account.lines.length) {
                    <div class="mt-4 overflow-x-auto">
                      <table class="w-full text-left text-sm">
                        <thead>
                          <tr class="border-b border-themed text-xs uppercase tracking-wider text-muted">
                            <th class="py-2 pr-3 font-medium">{{ t('reports.finance.columns.material') }}</th>
                            <th class="py-2 px-3 text-right font-medium">{{ t('reports.finance.columns.kg') }}</th>
                            <th class="py-2 pl-3 text-right font-medium">{{ t('reports.finance.columns.value') }}</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (line of settlementRows(); track line.materialId) {
                            <tr class="border-b border-themed last:border-0">
                              <td class="py-2 pr-3">
                                <div class="flex items-center gap-2">
                                  @if (line.material) {
                                    <ws-stream-pill [stream]="line.material!.stream" size="sm" [withIcon]="false" />
                                  }
                                  <span class="text-body">{{ line.material?.name ?? '—' }}</span>
                                </div>
                              </td>
                              <td class="whitespace-nowrap py-2 px-3 text-right text-muted">{{ line.kgText }}</td>
                              <td
                                [class]="
                                  'whitespace-nowrap py-2 pl-3 text-right font-medium ' +
                                  (line.credit ? 'text-success-600 dark:text-success-500' : 'text-body')
                                "
                              >
                                {{ line.valueText }}
                              </td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>

                    <dl class="mt-4 space-y-2 border-t border-themed pt-4 text-sm">
                      <div class="flex items-center justify-between gap-3">
                        <dt class="text-muted">{{ t('reports.finance.credits') }}</dt>
                        <dd class="font-medium text-success-600 dark:text-success-500">{{ creditsText() }}</dd>
                      </div>
                      <div class="flex items-center justify-between gap-3">
                        <dt class="text-muted">{{ t('reports.finance.debits') }}</dt>
                        <dd class="font-medium text-body">{{ debitsText() }}</dd>
                      </div>
                      <div class="flex items-center justify-between gap-3 border-t border-themed pt-2">
                        <dt class="font-medium text-heading">{{ t('reports.finance.net') }}</dt>
                        <dd
                          [class]="
                            'text-lg font-bold ' +
                            (account.total < 0 ? 'text-success-600 dark:text-success-500' : 'text-heading')
                          "
                        >
                          {{ totalText() }}
                        </dd>
                      </div>
                    </dl>

                    <!-- Fechar negativo é resultado esperado, não erro de conta. -->
                    @if (account.total < 0) {
                      <div
                        class="mt-4 rounded-xl border border-success-200 bg-success-50 p-4 dark:border-success-500/30 dark:bg-success-500/10"
                      >
                        <p class="flex items-center gap-2 text-sm font-semibold text-success-700 dark:text-success-500">
                          <app-icon name="check-circle" [size]="16" />
                          {{ t('reports.finance.favorClient') }}
                        </p>
                        <p class="mt-1 text-xs text-muted">{{ t('reports.finance.note') }}</p>
                      </div>
                    } @else {
                      <div class="mt-4 rounded-xl border border-themed bg-gray-50 p-4 dark:bg-white/5">
                        <p class="flex items-center gap-2 text-sm font-semibold text-heading">
                          <app-icon name="receipt" [size]="16" />
                          {{ t('reports.finance.favorCompany') }}
                        </p>
                        <p class="mt-1 text-xs text-muted">{{ t('reports.finance.note') }}</p>
                      </div>
                    }
                  } @else {
                    <p class="mt-6 text-center text-sm text-muted">{{ t('reports.finance.empty') }}</p>
                  }
                </section>

                <button
                  type="button"
                  (click)="edit(selected)"
                  class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-themed text-sm font-medium text-body transition hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <app-icon name="edit" [size]="16" />
                  {{ t('clients.edit') }}
                </button>
              </div>
            }
          }
        }
      </app-drawer>

      <!-- ---- Cadastro do gerador ------------------------------------------ -->
      <app-modal
        [open]="form() !== null"
        (closed)="form.set(null)"
        [title]="form()?.id ? t('clients.edit') : t('clients.new')"
        [subtitle]="t('clients.subtitle')"
        size="xl"
        [hasFooter]="true"
      >
        @if (form(); as form) {
          <div class="max-h-[65vh] space-y-5 overflow-y-auto pr-1">
            <div class="grid gap-4 sm:grid-cols-2">
              <div class="sm:col-span-2">
                <label [class]="label">{{ t('clients.form.name') }}</label>
                <input name="c-name" [ngModel]="form.name" (ngModelChange)="setForm({ name: $event })" [class]="control" />
              </div>
              <div>
                <label [class]="label">{{ t('clients.form.kind') }}</label>
                <select name="c-kind" [ngModel]="form.kind" (ngModelChange)="setForm({ kind: $event })" [class]="control">
                  @for (k of kinds; track k) {
                    <option [value]="k">{{ t('kind.' + k) }}</option>
                  }
                </select>
              </div>
              <div>
                <label [class]="label">{{ t('clients.form.cnpj') }}</label>
                <input name="c-cnpj" [ngModel]="form.cnpj" (ngModelChange)="setForm({ cnpj: $event })" [class]="control" />
              </div>
              <div>
                <label [class]="label">{{ t('clients.form.contact') }}</label>
                <input
                  name="c-contact"
                  [ngModel]="form.contact"
                  (ngModelChange)="setForm({ contact: $event })"
                  [class]="control"
                />
              </div>
              <div>
                <label [class]="label">{{ t('clients.form.email') }}</label>
                <input
                  name="c-email"
                  type="email"
                  [ngModel]="form.email"
                  (ngModelChange)="setForm({ email: $event })"
                  [class]="control"
                />
              </div>
              <div>
                <label [class]="label">{{ t('clients.form.phone') }}</label>
                <input
                  name="c-phone"
                  [ngModel]="form.phone"
                  (ngModelChange)="setForm({ phone: $event })"
                  [class]="control"
                />
              </div>
              <div>
                <label [class]="label">{{ t('clients.form.frequency') }}</label>
                <select
                  name="c-frequency"
                  [ngModel]="form.frequency"
                  (ngModelChange)="setForm({ frequency: $event })"
                  [class]="control"
                >
                  @for (f of frequencies; track f) {
                    <option [value]="f">{{ t('frequency.' + f) }}</option>
                  }
                </select>
              </div>
            </div>

            <div class="grid gap-4 border-t border-themed pt-5 sm:grid-cols-6">
              <div class="sm:col-span-4">
                <label [class]="label">{{ t('clients.form.street') }}</label>
                <input
                  name="c-street"
                  [ngModel]="form.street"
                  (ngModelChange)="setForm({ street: $event })"
                  [class]="control"
                />
              </div>
              <div class="sm:col-span-2">
                <label [class]="label">{{ t('clients.form.district') }}</label>
                <input
                  name="c-district"
                  [ngModel]="form.district"
                  (ngModelChange)="setForm({ district: $event })"
                  [class]="control"
                />
              </div>
              <div class="sm:col-span-3">
                <label [class]="label">{{ t('clients.form.city') }}</label>
                <input name="c-city" [ngModel]="form.city" (ngModelChange)="setForm({ city: $event })" [class]="control" />
              </div>
              <div class="sm:col-span-1">
                <label [class]="label">{{ t('clients.form.uf') }}</label>
                <input
                  name="c-uf"
                  maxlength="2"
                  [ngModel]="form.uf"
                  (ngModelChange)="setForm({ uf: $event.toUpperCase() })"
                  [class]="control"
                />
              </div>
              <div class="sm:col-span-2">
                <label [class]="label">{{ t('clients.form.zip') }}</label>
                <input name="c-zip" [ngModel]="form.zip" (ngModelChange)="setForm({ zip: $event })" [class]="control" />
              </div>
            </div>

            <div class="border-t border-themed pt-5">
              <p [class]="label">{{ t('clients.form.materials') }}</p>
              <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                @for (m of sortedMaterials(); track m.id) {
                  <label
                    [class]="
                      'flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm transition ' +
                      (form.materialIds.includes(m.id)
                        ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10'
                        : 'border-themed')
                    "
                  >
                    <input
                      type="checkbox"
                      [checked]="form.materialIds.includes(m.id)"
                      (change)="toggleMaterial(m.id)"
                      class="h-4 w-4 accent-brand-500"
                    />
                    <span class="min-w-0 flex-1 truncate text-body">{{ m.name }}</span>
                    <ws-stream-pill [stream]="m.stream" size="sm" [withIcon]="false" />
                  </label>
                }
              </div>
            </div>

            <div class="grid gap-4 border-t border-themed pt-5 sm:grid-cols-2">
              <div>
                <label [class]="label">{{ t('clients.form.contractSince') }}</label>
                <input
                  name="c-since"
                  type="date"
                  [ngModel]="form.contractSince"
                  (ngModelChange)="setForm({ contractSince: $event })"
                  [class]="control"
                />
              </div>
              <div class="flex items-end justify-between gap-4 pb-1">
                <span class="text-sm font-medium text-heading">{{ t('clients.form.active') }}</span>
                <app-switch-toggle [checked]="form.active" (changed)="setForm({ active: $event })" />
              </div>
            </div>
          </div>
        }

        <ng-container modalFooter>
          <button
            type="button"
            (click)="form.set(null)"
            class="rounded-lg border border-themed px-4 py-2 text-sm font-medium text-body transition hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            (click)="submit()"
            class="inline-flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
          >
            <app-icon name="check" [size]="16" />
            {{ t('common.save') }}
          </button>
        </ng-container>
      </app-modal>
    </div>
  `,
})
export class ClientsPageComponent {
  protected waste = inject(WasteService);
  private ui = inject(UiService);
  private transloco = inject(TranslocoService);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);
  protected readonly kinds = KINDS;
  protected readonly frequencies = FREQUENCIES;

  protected readonly control =
    'h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body outline-none focus:border-brand-300 focus-ring';
  protected readonly label = 'mb-1.5 block text-sm font-medium text-heading';

  protected readonly search = signal('');
  protected readonly kind = signal('');
  protected readonly active = signal('');
  protected readonly page = signal(1);

  protected readonly form = signal<FormState | null>(null);
  protected readonly selectedId = signal<number | null>(null);
  protected readonly month = signal('');

  // O "agora" é resolvido UMA vez e desce para as funções de `query.ts`.
  private readonly months = computed(() => lastMonths(this.waste.seededAt(), 6));
  protected readonly activeMonth = computed(() => this.month() || this.months()[this.months().length - 1]);
  protected readonly sortedMaterials = computed(() => materialsSorted(this.waste.materials()));
  private readonly today = computed(() => new Date(this.waste.seededAt()).toISOString().slice(0, 10));

  protected readonly monthOptions = computed(() => {
    const lang = this.lang();
    return [...this.months()].reverse().map((value) => ({ value, label: formatMonth(value, lang) }));
  });

  protected readonly rows = computed<ClientRow[]>(() => {
    const lang = this.lang();
    const materials = this.waste.materials();
    const q = this.search().trim().toLowerCase();
    const kind = this.kind();
    const active = this.active();
    return this.waste
      .generators()
      .filter((g) => {
        if (kind && g.kind !== kind) return false;
        if (active === 'yes' && !g.active) return false;
        if (active === 'no' && g.active) return false;
        if (!q) return true;
        return [g.name, g.contact, g.address.district, g.address.city].some((v) => v.toLowerCase().includes(q));
      })
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((generator) => ({
        generator,
        avatar: wsImage(generator.avatarSeed, 80, 80),
        materialNames: generator.materialIds
          .map((id) => materialById(materials, id)?.name)
          .filter((n): n is string => Boolean(n))
          .slice(0, 3)
          .join(' · '),
        sinceText: this.dayDate(generator.contractSince, lang),
      }));
  });

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.rows().length / PAGE_SIZE)));
  protected readonly current = computed(() => Math.min(this.page(), this.totalPages()));
  protected readonly pageRows = computed(() =>
    this.rows().slice((this.current() - 1) * PAGE_SIZE, this.current() * PAGE_SIZE)
  );

  protected readonly selected = computed(() => {
    const id = this.selectedId();
    return id ? (this.waste.generators().find((g) => g.id === id) ?? null) : null;
  });

  protected readonly selectedAvatar = computed(() => {
    const selected = this.selected();
    return selected ? wsImage(selected.avatarSeed, 96, 96) : '';
  });

  protected readonly selectedSince = computed(() => {
    const selected = this.selected();
    return selected ? this.dayDate(selected.contractSince, this.lang()) : '';
  });

  protected readonly selectedMaterials = computed(() => {
    const selected = this.selected();
    if (!selected) return [];
    const materials = this.waste.materials();
    return selected.materialIds
      .map((id) => materialById(materials, id))
      .filter((m): m is Material => m !== undefined);
  });

  protected readonly drawerSubtitle = computed(() => {
    this.lang();
    const selected = this.selected();
    if (!selected) return undefined;
    return `${this.transloco.translate('kind.' + selected.kind)} · ${this.transloco.translate(
      'frequency.' + selected.frequency
    )}`;
  });

  // Mecânicas 4 e 5 do cliente aberto: desvio derivado das pesagens e acerto do mês.
  protected readonly diversion = computed(() => {
    const selected = this.selected();
    return selected ? diversionRate(this.waste.ctx(), monthRange(this.activeMonth()), selected.id) : null;
  });

  protected readonly account = computed(() => {
    const selected = this.selected();
    return selected ? settlement(this.waste.ctx(), selected.id, this.activeMonth()) : null;
  });

  protected readonly settlementRows = computed<SettlementRow[]>(() => {
    const lang = this.lang();
    const materials = this.waste.materials();
    return (this.account()?.lines ?? []).map((line) => ({
      materialId: line.materialId,
      material: materialById(materials, line.materialId),
      kgText: formatKg(line.kg, lang),
      valueText: formatSignedCurrency(line.value, lang),
      credit: line.value < 0,
    }));
  });

  protected readonly creditsText = computed(() => formatCurrency(this.account()?.credits ?? 0, this.lang()));
  protected readonly debitsText = computed(() => formatCurrency(this.account()?.debits ?? 0, this.lang()));
  protected readonly totalText = computed(() => formatSignedCurrency(this.account()?.total ?? 0, this.lang()));

  constructor() {
    usePageTitle('clients.title');
  }

  /** "YYYY-MM-DD" vira data local: sem a hora o `Date` lê como UTC e volta um dia. */
  private dayDate(day: string, lang: string) {
    return formatDate(`${day}T00:00:00`, lang);
  }

  protected onFilter(target: { set: (value: string) => void }, value: string) {
    target.set(value);
    this.page.set(1);
  }

  protected resetFilters() {
    this.search.set('');
    this.kind.set('');
    this.active.set('');
    this.page.set(1);
  }

  protected openNew() {
    this.form.set(emptyForm(this.today()));
  }

  protected edit(generator: Generator) {
    this.form.set(toForm(generator));
  }

  protected setForm(patch: Partial<FormState>) {
    this.form.update((prev) => (prev ? { ...prev, ...patch } : prev));
  }

  protected toggleMaterial(id: number) {
    this.form.update((f) =>
      f
        ? {
            ...f,
            materialIds: f.materialIds.includes(id)
              ? f.materialIds.filter((m) => m !== id)
              : [...f.materialIds, id],
          }
        : f
    );
  }

  protected submit() {
    const form = this.form();
    if (!form) return;
    this.waste.saveGenerator({
      id: form.id,
      name: form.name.trim() || this.transloco.translate('clients.new'),
      kind: form.kind,
      cnpj: form.cnpj,
      contact: form.contact,
      email: form.email,
      phone: form.phone,
      address: { street: form.street, district: form.district, city: form.city, uf: form.uf, zip: form.zip },
      frequency: form.frequency,
      materialIds: form.materialIds,
      contractSince: form.contractSince,
      active: form.active,
    });
    this.ui.notifySuccess(this.transloco.translate('clients.saved'));
    this.form.set(null);
  }

  protected remove(generator: Generator) {
    if (!window.confirm(this.transloco.translate('clients.confirmRemove'))) return;
    if (this.selectedId() === generator.id) this.selectedId.set(null);
    this.waste.removeGenerator(generator.id);
    this.ui.notify(this.transloco.translate('clients.removed'), 'warning');
  }
}
