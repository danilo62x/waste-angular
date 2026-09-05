import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import { UiService } from '@app/core/services/ui.service';
import { DIVERGENT_WEIGHING_TICKET } from '@app/core/data/mock';
import {
  divergentWeighings,
  netKg,
  routeById,
  vehicleById,
  weighingByTicket,
  weighingCheck,
} from '@app/core/data/query';
import { formatDayLabel, formatKg, formatSignedPct, formatTime } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { ModalComponent } from '@app/components/ui/modal.component';
import { SwitchToggleComponent } from '@app/components/ui/switch-toggle.component';
import { ScaleTicketComponent } from '@app/components/ws/scale-ticket.component';
import type { Weighing } from '@app/core/data/types';

interface NewTicketForm {
  routeId: number;
  vehicleId: number;
  grossKg: number;
  tareKg: number;
}

interface ListRow {
  weighing: Weighing;
  ok: boolean;
  netText: string;
  plate: string;
  routeCode: string;
  dateText: string;
  diffText: string;
}

@Component({
  selector: 'app-scale-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoModule,
    PageHeaderComponent,
    EmptyStateComponent,
    IconComponent,
    ModalComponent,
    SwitchToggleComponent,
    ScaleTicketComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('scale.title')" [subtitle]="t('scale.subtitle')">
        <button
          type="button"
          (click)="openNew()"
          class="focus-ring inline-flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
        >
          <app-icon name="plus" [size]="18" />
          {{ t('scale.newTicket') }}
        </button>
      </app-page-header>

      <div class="grid gap-5 lg:grid-cols-[21rem_minmax(0,1fr)] xl:grid-cols-[24rem_minmax(0,1fr)]">
        <!-- ---- Fila de bilhetes ------------------------------------------ -->
        <aside class="surface-card overflow-hidden rounded-2xl border">
          <div class="border-b border-themed px-4 py-3">
            <div class="flex items-center justify-between gap-3">
              <h2 class="text-sm font-semibold text-heading">{{ t('scale.list.title') }}</h2>
              <span class="text-xs text-muted">
                {{ t(pl('common.ticketsCount', waste.weighings().length), { count: waste.weighings().length }) }}
              </span>
            </div>
            <label class="mt-3 flex items-center justify-between gap-3 text-xs text-muted">
              <span class="inline-flex items-center gap-2">
                {{ t('scale.list.onlyPending') }}
                @if (pending().length > 0) {
                  <span
                    class="rounded-full bg-error-50 px-2 py-0.5 text-[11px] font-semibold text-error-600 dark:bg-error-500/15 dark:text-error-500"
                  >
                    {{ pending().length }}
                  </span>
                }
              </span>
              <app-switch-toggle [checked]="onlyPending()" (changed)="onlyPending.set($event)" size="sm" />
            </label>
          </div>

          @if (list().length) {
            <ul class="max-h-[38rem] divide-y divide-themed overflow-y-auto">
              @for (row of list(); track row.weighing.id) {
                <li>
                  <button
                    type="button"
                    (click)="selectedId.set(row.weighing.id)"
                    [class]="
                      'focus-ring block w-full px-4 py-3 text-left transition ' +
                      (selected()?.id === row.weighing.id
                        ? 'bg-brand-50/70 dark:bg-brand-500/10'
                        : 'hover:bg-gray-50 dark:hover:bg-white/5')
                    "
                  >
                    <span class="flex items-center justify-between gap-2">
                      <span class="font-mono text-sm font-semibold text-heading">{{ row.weighing.ticket }}</span>
                      <span class="text-sm font-semibold text-brand-600 dark:text-brand-400">{{ row.netText }}</span>
                    </span>
                    <span class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span>{{ row.plate }}</span>
                      <span aria-hidden="true">·</span>
                      <span>{{ row.routeCode }}</span>
                      <span aria-hidden="true">·</span>
                      <span>{{ row.dateText }}</span>
                    </span>
                    @if (!row.ok) {
                      <span
                        class="mt-2 inline-flex items-center gap-1.5 rounded-full bg-error-50 px-2 py-0.5 text-[11px] font-medium text-error-600 dark:bg-error-500/15 dark:text-error-500"
                      >
                        <app-icon name="alert-triangle" [size]="12" [strokeWidth]="2.4" />
                        {{ t('scale.pendingBadge') }} {{ row.diffText }}
                      </span>
                    }
                  </button>
                </li>
              }
            </ul>
          } @else {
            <app-empty-state
              icon="calculator"
              [title]="t('scale.list.empty')"
              [description]="t('scale.list.emptyDesc')"
            />
          }
        </aside>

        <!-- ---- Bilhete aberto --------------------------------------------- -->
        <section class="min-w-0 space-y-5">
          @if (selected(); as selected) {
            <!-- Bruto e tara são digitados aqui; o líquido é conta, nunca campo. -->
            <div class="surface-card rounded-2xl border p-5">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p class="text-xs uppercase tracking-wider text-muted">{{ t('scale.ticket') }}</p>
                  <p class="font-mono text-lg font-bold text-heading">{{ selected.ticket }}</p>
                </div>
                <span class="text-xs text-muted">{{ t('scale.check.tolerance') }}</span>
              </div>

              <div class="mt-4 grid gap-4 sm:grid-cols-3">
                <label class="block">
                  <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('scale.gross') }}</span>
                  <input
                    type="number"
                    name="gross"
                    [min]="0"
                    [step]="10"
                    [ngModel]="selected.grossKg"
                    (ngModelChange)="waste.saveWeighing({ id: selected.id, grossKg: +$event || 0 })"
                    [class]="numberControl"
                  />
                </label>
                <label class="block">
                  <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('scale.tare') }}</span>
                  <input
                    type="number"
                    name="tare"
                    [min]="0"
                    [step]="10"
                    [ngModel]="selected.tareKg"
                    (ngModelChange)="waste.saveWeighing({ id: selected.id, tareKg: +$event || 0 })"
                    [class]="numberControl"
                  />
                </label>
                <div class="rounded-lg bg-brand-50/60 px-3 py-2 dark:bg-brand-500/10">
                  <span class="block text-sm font-medium text-heading">{{ t('scale.net') }}</span>
                  <span class="mt-1 block text-xl font-bold text-brand-700 dark:text-brand-400">{{ netText() }}</span>
                </div>
              </div>

              <p class="mt-4 rounded-lg border border-themed px-3 py-2 text-center font-mono text-xs text-muted">
                {{ t('scale.formula') }} · {{ grossText() }} − {{ tareText() }} =
                <span class="font-semibold text-heading">{{ netText() }}</span>
              </p>
            </div>

            <ws-scale-ticket
              [weighing]="selected"
              [materials]="waste.materials()"
              [vehicle]="selectedVehicle()"
              [route]="selectedRoute()"
              [lang]="lang()"
              [editable]="true"
              (changeLine)="waste.setWeighingLine(selected.id, $event.materialId, $event.kg)"
              (removeLine)="waste.removeWeighingLine(selected.id, $event)"
              (addLine)="waste.setWeighingLine(selected.id, $event, 0)"
              (balance)="balance($event)"
            />
          } @else {
            <div class="surface-card rounded-2xl border">
              <app-empty-state
                icon="calculator"
                [title]="t('scale.list.empty')"
                [description]="t('scale.list.emptyDesc')"
              >
                <button
                  type="button"
                  (click)="openNew()"
                  class="focus-ring rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
                >
                  {{ t('scale.newTicket') }}
                </button>
              </app-empty-state>
            </div>
          }
        </section>
      </div>

      <!-- ---- Novo bilhete ------------------------------------------------- -->
      <app-modal
        [open]="newOpen()"
        (closed)="newOpen.set(false)"
        [title]="t('scale.newTicket')"
        [subtitle]="t('scale.formula')"
        size="lg"
        [hasFooter]="true"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('scale.route') }}</span>
            <select
              name="new-route"
              [ngModel]="form().routeId"
              (ngModelChange)="pickRoute(+$event)"
              [class]="control"
            >
              @for (route of recentRoutes(); track route.id) {
                <option [value]="route.id">{{ route.code }} · {{ route.dateText }}</option>
              }
            </select>
          </label>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('scale.vehicle') }}</span>
            <select
              name="new-vehicle"
              [ngModel]="form().vehicleId"
              (ngModelChange)="pickVehicle(+$event)"
              [class]="control"
            >
              @for (vehicle of waste.vehicles(); track vehicle.id) {
                <option [value]="vehicle.id">{{ vehicle.plate }} · {{ vehicle.model }}</option>
              }
            </select>
          </label>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('scale.gross') }}</span>
            <input
              type="number"
              name="new-gross"
              [min]="0"
              [step]="10"
              [ngModel]="form().grossKg"
              (ngModelChange)="setForm({ grossKg: +$event || 0 })"
              [class]="numberControl"
            />
          </label>
          <label class="block">
            <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('scale.tare') }}</span>
            <input
              type="number"
              name="new-tare"
              [min]="0"
              [step]="10"
              [ngModel]="form().tareKg"
              (ngModelChange)="setForm({ tareKg: +$event || 0 })"
              [class]="numberControl"
            />
          </label>
          <p class="sm:col-span-2 rounded-lg border border-themed px-3 py-2 text-center font-mono text-xs text-muted">
            {{ formGrossText() }} − {{ formTareText() }} =
            <span class="font-semibold text-heading">{{ formNetText() }}</span>
          </p>
          <p class="sm:col-span-2 text-xs text-muted">
            {{ t('scale.check.title') }}: {{ t('scale.check.tolerance') }}
          </p>
        </div>

        <ng-container modalFooter>
          <button
            type="button"
            (click)="newOpen.set(false)"
            class="focus-ring h-11 rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            (click)="createTicket()"
            class="focus-ring h-11 rounded-lg bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600"
          >
            {{ t('common.save') }}
          </button>
        </ng-container>
      </app-modal>
    </div>
  `,
})
export class ScalePageComponent {
  protected waste = inject(WasteService);
  private ui = inject(UiService);
  private transloco = inject(TranslocoService);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);

  protected readonly control =
    'focus-ring h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body outline-none focus:border-brand-300';
  protected readonly numberControl = `${this.control} text-right font-medium`;

  // A tela abre no bilhete que NÃO fecha: é a divergência de −3,4% que o
  // operador precisa ver antes de qualquer outra coisa.
  protected readonly selectedId = signal<number | null>(
    weighingByTicket(this.waste.weighings(), DIVERGENT_WEIGHING_TICKET)?.id ?? this.waste.weighings()[0]?.id ?? null
  );
  protected readonly onlyPending = signal(false);
  protected readonly newOpen = signal(false);
  protected readonly form = signal<NewTicketForm>({ routeId: 0, vehicleId: 0, grossKg: 0, tareKg: 0 });

  protected readonly pending = computed(() => divergentWeighings(this.waste.weighings()));

  protected readonly list = computed<ListRow[]>(() => {
    const lang = this.lang();
    const vehicles = this.waste.vehicles();
    const routes = this.waste.routes();
    const base = this.onlyPending() ? divergentWeighings(this.waste.weighings()) : this.waste.weighings();
    return [...base]
      .sort((a, b) => b.inAt.localeCompare(a.inAt))
      .map((weighing) => {
        const check = weighingCheck(weighing);
        const vehicle = vehicleById(vehicles, weighing.vehicleId);
        const route = routeById(routes, weighing.routeId);
        return {
          weighing,
          ok: check.ok,
          netText: formatKg(netKg(weighing), lang),
          plate: vehicle?.plate ?? '—',
          routeCode: route?.code ?? '—',
          dateText: route ? formatDayLabel(route.date, lang) : formatTime(weighing.inAt, lang),
          diffText: formatSignedPct(check.diffPct, lang),
        };
      });
  });

  // O bilhete aberto pode ter saído do filtro — cai no primeiro da lista.
  protected readonly selected = computed<Weighing | undefined>(() => {
    const id = this.selectedId();
    return this.waste.weighings().find((w) => w.id === id) ?? this.list()[0]?.weighing;
  });

  protected readonly selectedVehicle = computed(() => {
    const selected = this.selected();
    return selected ? vehicleById(this.waste.vehicles(), selected.vehicleId) : undefined;
  });

  protected readonly selectedRoute = computed(() => {
    const selected = this.selected();
    return selected ? routeById(this.waste.routes(), selected.routeId) : undefined;
  });

  private readonly selectedCheck = computed(() => {
    const selected = this.selected();
    return selected ? weighingCheck(selected) : null;
  });

  protected readonly netText = computed(() => formatKg(this.selectedCheck()?.net ?? 0, this.lang()));
  protected readonly grossText = computed(() => formatKg(this.selected()?.grossKg ?? 0, this.lang()));
  protected readonly tareText = computed(() => formatKg(this.selected()?.tareKg ?? 0, this.lang()));

  protected readonly formGrossText = computed(() => formatKg(this.form().grossKg, this.lang()));
  protected readonly formTareText = computed(() => formatKg(this.form().tareKg, this.lang()));
  protected readonly formNetText = computed(() =>
    formatKg(Math.max(0, this.form().grossKg - this.form().tareKg), this.lang())
  );

  protected readonly recentRoutes = computed(() => {
    const lang = this.lang();
    return [...this.waste.routes()]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 40)
      .map((route) => ({ ...route, dateText: formatDayLabel(route.date, lang) }));
  });

  constructor() {
    usePageTitle('scale.title');
  }

  protected setForm(patch: Partial<NewTicketForm>) {
    this.form.update((prev) => ({ ...prev, ...patch }));
  }

  protected openNew() {
    const route = this.recentRoutes()[0];
    const vehicle = vehicleById(this.waste.vehicles(), route?.vehicleId) ?? this.waste.vehicles()[0];
    this.form.set({
      routeId: route?.id ?? 0,
      vehicleId: vehicle?.id ?? 0,
      // Bruto começa igual à tara: líquido zero até a balança marcar de fato.
      grossKg: vehicle?.tareKg ?? 0,
      tareKg: vehicle?.tareKg ?? 0,
    });
    this.newOpen.set(true);
  }

  protected pickRoute(routeId: number) {
    const route = routeById(this.waste.routes(), routeId);
    const vehicle = vehicleById(this.waste.vehicles(), route?.vehicleId);
    this.form.update((prev) => ({
      routeId,
      vehicleId: vehicle?.id ?? prev.vehicleId,
      tareKg: vehicle?.tareKg ?? prev.tareKg,
      grossKg: vehicle?.tareKg ?? prev.grossKg,
    }));
  }

  protected pickVehicle(vehicleId: number) {
    const vehicle = vehicleById(this.waste.vehicles(), vehicleId);
    this.form.update((prev) => ({ ...prev, vehicleId, tareKg: vehicle?.tareKg ?? prev.tareKg }));
  }

  protected createTicket() {
    const form = this.form();
    const created = this.waste.saveWeighing({
      routeId: form.routeId,
      vehicleId: form.vehicleId,
      grossKg: form.grossKg,
      tareKg: form.tareKg,
      lines: [],
    });
    this.selectedId.set(created.id);
    this.onlyPending.set(false);
    this.newOpen.set(false);
    this.ui.notifySuccess(this.transloco.translate('scale.saved'));
  }

  protected balance(materialId: number) {
    const selected = this.selected();
    if (!selected) return;
    this.waste.balanceWeighing(selected.id, materialId);
    this.ui.notifySuccess(this.transloco.translate('scale.check.fixed'));
  }
}
