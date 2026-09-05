import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { setLiteralTitle } from '@app/core/page-title';
import { WasteService, type AddStopResult } from '@app/core/services/waste.service';
import { UiService } from '@app/core/services/ui.service';
import { generatorById, routeById, routeLoad, vehicleById } from '@app/core/data/query';
import { formatDayLabel, formatKg, formatPct } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { TabsComponent, type TabItem } from '@app/components/ui/tabs.component';
import { LoadGaugeComponent } from '@app/components/ws/load-gauge.component';
import { RouteMapSvgComponent } from '@app/components/ws/route-map-svg.component';
import { RouteStopListComponent } from '@app/components/ws/route-stop-list.component';
import { StatusPillComponent } from '@app/components/ws/status-pill.component';
import type { Crumb } from '@app/components/ui/breadcrumb.component';
import type { Stop } from '@app/core/data/types';

const CHECKS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];

interface RunRow {
  stop: Stop;
  generatorName: string;
  over: boolean;
  windowText: string;
}

@Component({
  selector: 'app-route-detail-page',
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    TranslocoModule,
    PageHeaderComponent,
    EmptyStateComponent,
    IconComponent,
    TabsComponent,
    LoadGaugeComponent,
    RouteMapSvgComponent,
    RouteStopListComponent,
    StatusPillComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      @if (route(); as route) {
        <app-page-header
          [title]="route.code"
          [subtitle]="t('route.subtitle', { vehicle: vehicle()?.plate ?? '—', driver: route.driver })"
          [crumbs]="crumbs()"
        >
          <a
            routerLink="/app/rotas"
            class="inline-flex h-11 items-center gap-2 rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:border-brand-300 hover:text-brand-600 dark:hover:text-brand-400"
          >
            <app-icon name="chevron-left" [size]="17" />
            {{ t('route.back') }}
          </a>
        </app-page-header>

        <!-- ---- Ocupação da carga ---- -->
        <section
          [class]="
            'surface-card rounded-2xl border p-5 shadow-theme-sm ' +
            (over() ? 'border-error-300 dark:border-error-500/40' : '')
          "
        >
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-base font-semibold text-heading">{{ t('route.load.title') }}</h2>
              <p class="mt-0.5 text-xs text-muted">
                {{ dateText() }} · {{ vehicle()?.model ?? '—' }} ·
                {{ t(pl('common.stopsCount', route.stops.length), { count: route.stops.length }) }}
              </p>
            </div>
            <ws-status-pill kind="route" [status]="route.status" />
          </div>

          <div class="mt-5 grid gap-4 sm:grid-cols-3">
            <div class="rounded-xl border border-themed p-4">
              <p class="text-xs text-muted">{{ t('route.load.used') }}</p>
              <p class="mt-1 text-xl font-bold text-heading">{{ totalText() }}</p>
            </div>
            <div class="rounded-xl border border-themed p-4">
              <p class="text-xs text-muted">{{ t('route.load.capacity') }}</p>
              <p class="mt-1 text-xl font-bold text-heading">{{ capacityText() }}</p>
              <p class="mt-0.5 text-xs text-muted">{{ vehicle()?.plate ?? '—' }}</p>
            </div>
            <div
              [class]="
                'rounded-xl border p-4 ' +
                (over()
                  ? 'border-error-300 bg-error-50/60 dark:border-error-500/40 dark:bg-error-500/10'
                  : 'border-success-200 bg-success-50/60 dark:border-success-500/30 dark:bg-success-500/10')
              "
            >
              <p
                [class]="
                  'text-xs ' + (over() ? 'text-error-600 dark:text-error-500' : 'text-success-700 dark:text-success-500')
                "
              >
                {{ over() ? t('route.load.over') : t('route.load.free') }}
              </p>
              <p
                [class]="
                  'mt-1 text-xl font-bold ' +
                  (over() ? 'text-error-600 dark:text-error-500' : 'text-success-700 dark:text-success-500')
                "
              >
                {{ slackText() }}
              </p>
              <p class="mt-0.5 text-xs text-muted">{{ ratioText() }}</p>
            </div>
          </div>

          <div class="mt-5"><ws-load-gauge [load]="load()!" [lang]="lang()" /></div>
        </section>

        <div class="mt-6">
          <app-tabs [tabs]="tabs()" [value]="tab()" (onChange)="tab.set($event)">
            <!-- ---- Aba: paradas ---- -->
            @if (tab() === 0) {
              <div class="grid gap-6 xl:grid-cols-5">
                <section class="min-w-0 xl:col-span-3">
                  <div class="mb-3">
                    <h2 class="text-base font-semibold text-heading">{{ t('route.stops.title') }}</h2>
                    <p class="mt-0.5 text-xs text-muted">{{ t('route.stops.subtitle') }}</p>
                  </div>

                  @if (orderedStops().length) {
                    <ws-route-stop-list
                      [stops]="route.stops"
                      [load]="load()!"
                      [generators]="waste.generators()"
                      [lang]="lang()"
                      [editable]="editable()"
                      [removable]="true"
                      (reorder)="onReorder($event)"
                      (remove)="onRemove($event)"
                    />
                  } @else {
                    <div class="surface-card rounded-2xl border">
                      <app-empty-state
                        icon="map-pin"
                        [title]="t('route.stops.empty')"
                        [description]="t('route.stops.emptyDesc')"
                      />
                    </div>
                  }
                </section>

                <!-- ---- Encaixar parada: aqui mora a recusa de capacidade ---- -->
                <section class="surface-card min-w-0 self-start rounded-2xl border p-5 shadow-theme-sm xl:col-span-2">
                  <h2 class="text-base font-semibold text-heading">{{ t('route.add.title') }}</h2>
                  <p class="mt-0.5 text-xs text-muted">
                    {{ t('route.load.capacity') }}: {{ capacityText() }} · {{ vehicle()?.plate ?? '—' }}
                  </p>

                  <form (ngSubmit)="submitStop()" class="mt-4 space-y-4">
                    <div>
                      <label for="add-generator" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('route.add.generator') }}
                      </label>
                      <select
                        id="add-generator"
                        name="add-generator"
                        [ngModel]="genId()"
                        (ngModelChange)="genId.set($event)"
                        [class]="control"
                      >
                        @for (g of activeGenerators(); track g.id) {
                          <option [value]="g.id">{{ g.name }} — {{ g.address.district }}</option>
                        }
                      </select>
                    </div>

                    <div>
                      <label for="add-kg" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('route.add.kg') }}
                      </label>
                      <input
                        id="add-kg"
                        name="add-kg"
                        type="number"
                        [min]="0"
                        [step]="10"
                        [ngModel]="kg()"
                        (ngModelChange)="kg.set($event)"
                        [class]="control"
                      />
                    </div>

                    <div class="grid grid-cols-2 gap-3">
                      <div>
                        <label for="add-from" class="mb-1.5 block text-sm font-medium text-heading">
                          {{ t('route.add.from') }}
                        </label>
                        <input
                          id="add-from"
                          name="add-from"
                          type="time"
                          [ngModel]="from()"
                          (ngModelChange)="from.set($event)"
                          [class]="control"
                        />
                      </div>
                      <div>
                        <label for="add-to" class="mb-1.5 block text-sm font-medium text-heading">
                          {{ t('route.add.to') }}
                        </label>
                        <input
                          id="add-to"
                          name="add-to"
                          type="time"
                          [ngModel]="to()"
                          (ngModelChange)="to.set($event)"
                          [class]="control"
                        />
                      </div>
                    </div>

                    <div>
                      <label for="add-note" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('route.add.note') }}
                        <span class="font-normal text-muted">({{ t('common.optional') }})</span>
                      </label>
                      <textarea
                        id="add-note"
                        name="add-note"
                        [rows]="2"
                        [ngModel]="note()"
                        (ngModelChange)="note.set($event)"
                        class="focus-ring w-full rounded-lg border border-themed bg-transparent px-3 py-2.5 text-sm text-body outline-none transition focus:border-brand-300"
                      ></textarea>
                    </div>

                    <button
                      type="submit"
                      class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
                    >
                      <app-icon name="plus" [size]="17" />
                      {{ t('route.add.cta') }}
                    </button>
                  </form>

                  @if (refusal(); as refusal) {
                    @if (!refusal.ok) {
                      <div
                        role="alert"
                        class="mt-5 rounded-2xl border-2 border-error-400 bg-error-50 p-4 dark:border-error-500/60 dark:bg-error-500/10"
                      >
                        <div class="flex items-start gap-3">
                          <span
                            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-error-500 text-white"
                          >
                            <app-icon name="ban" [size]="20" [strokeWidth]="2.2" />
                          </span>
                          <div class="min-w-0">
                            <h3 class="text-sm font-bold text-error-600 dark:text-error-500">
                              {{ t('route.add.refusedTitle') }}
                            </h3>
                            <p class="mt-1.5 text-sm leading-relaxed text-error-600 dark:text-error-500">
                              {{ refusalText() }}
                            </p>
                            <p
                              class="mt-2 inline-flex items-start gap-1.5 text-xs text-error-600/90 dark:text-error-500/90"
                            >
                              <app-icon name="info" [size]="13" [strokeWidth]="2.2" class="mt-px" />
                              {{ t('route.add.refusedHint') }}
                            </p>
                          </div>
                        </div>
                      </div>
                    }
                  }
                </section>
              </div>
            }

            <!-- ---- Aba: mapa ---- -->
            @if (tab() === 1) {
              <section class="surface-card rounded-2xl border p-5 shadow-theme-sm">
                <h2 class="text-base font-semibold text-heading">{{ t('route.map.title') }}</h2>
                <p class="mt-0.5 text-xs text-muted">{{ t('route.map.subtitle') }}</p>
                <div class="mt-4">
                  <ws-route-map-svg [load]="load()!" [generators]="waste.generators()" [height]="360" />
                </div>
              </section>
            }

            <!-- ---- Aba: execução ---- -->
            @if (tab() === 2) {
              <div class="grid gap-6 xl:grid-cols-5">
                <section class="surface-card min-w-0 self-start rounded-2xl border p-5 shadow-theme-sm xl:col-span-2">
                  <h2 class="text-base font-semibold text-heading">{{ t('route.run.title') }}</h2>
                  <p class="mt-0.5 text-xs text-muted">{{ t('route.run.subtitle') }}</p>

                  <div class="mt-4">
                    <div class="flex items-center justify-between text-xs font-medium text-muted">
                      <span>{{ t('route.run.progress', { done: doneChecks(), total: checks.length }) }}</span>
                      <span class="text-heading">{{ checkPctText() }}</span>
                    </div>
                    <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                      <span
                        class="block h-full rounded-full bg-brand-500 transition-all"
                        [style.width.%]="checkPct()"
                      ></span>
                    </div>
                  </div>

                  <ul class="mt-4 flex flex-col gap-1">
                    @for (key of checks; track key) {
                      <li>
                        <label
                          class="flex cursor-pointer items-start gap-3 rounded-lg p-2.5 transition hover:bg-gray-50 dark:hover:bg-white/[0.03]"
                        >
                          <input
                            type="checkbox"
                            [checked]="checked()[key]"
                            (change)="toggleCheck(key)"
                            class="mt-0.5 h-4 w-4 shrink-0 accent-brand-500"
                          />
                          <span [class]="'text-sm ' + (checked()[key] ? 'text-muted line-through' : 'text-body')">
                            {{ t('route.run.checklist.' + key) }}
                          </span>
                        </label>
                      </li>
                    }
                  </ul>
                </section>

                <section class="min-w-0 xl:col-span-3">
                  <div class="mb-3">
                    <h2 class="text-base font-semibold text-heading">{{ t('route.stops.title') }}</h2>
                    <p class="mt-0.5 text-xs text-muted">{{ t('route.stops.status') }}</p>
                  </div>

                  @if (runRows().length) {
                    <ul class="flex flex-col gap-2">
                      @for (row of runRows(); track row.stop.id) {
                        <li
                          [class]="
                            'surface-card flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center ' +
                            (row.over ? 'border-error-300 dark:border-error-500/40' : '')
                          "
                        >
                          <span
                            [class]="
                              'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold ' +
                              (row.over
                                ? 'bg-error-500 text-white'
                                : 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400')
                            "
                          >
                            {{ row.stop.order }}
                          </span>

                          <div class="min-w-0 flex-1">
                            <p class="truncate text-sm font-semibold text-heading">{{ row.generatorName }}</p>
                            <p class="mt-0.5 truncate text-xs text-muted">{{ row.windowText }}</p>
                          </div>

                          <div class="flex shrink-0 flex-wrap items-center gap-2">
                            <ws-status-pill kind="pickup" [status]="row.stop.status" size="sm" />
                            <button
                              type="button"
                              [disabled]="row.stop.status === 'coletada'"
                              (click)="markStop(row.stop.id, 'coletada')"
                              class="inline-flex items-center gap-1.5 rounded-lg border border-themed px-3 py-2 text-xs font-medium text-success-600 transition hover:bg-success-50 disabled:opacity-40 dark:text-success-500 dark:hover:bg-success-500/10"
                            >
                              <app-icon name="check-circle" [size]="14" [strokeWidth]="2.2" />
                              {{ t('route.run.markCollected') }}
                            </button>
                            <button
                              type="button"
                              [disabled]="row.stop.status === 'cancelada'"
                              (click)="markStop(row.stop.id, 'cancelada')"
                              class="inline-flex items-center gap-1.5 rounded-lg border border-themed px-3 py-2 text-xs font-medium text-muted transition hover:text-error-600 disabled:opacity-40 dark:hover:text-error-500"
                            >
                              <app-icon name="ban" [size]="14" [strokeWidth]="2.2" />
                              {{ t('route.run.markSkipped') }}
                            </button>
                          </div>
                        </li>
                      }
                    </ul>
                  } @else {
                    <div class="surface-card rounded-2xl border">
                      <app-empty-state
                        icon="map-pin"
                        [title]="t('route.stops.empty')"
                        [description]="t('route.stops.emptyDesc')"
                      />
                    </div>
                  }
                </section>
              </div>
            }
          </app-tabs>
        </div>
      } @else {
        <app-page-header [title]="t('routes.title')" [subtitle]="t('routes.subtitle')" />
        <div class="surface-card rounded-2xl border">
          <app-empty-state icon="truck" [title]="t('routes.empty')" [description]="t('routes.emptyDesc')">
            <a
              routerLink="/app/rotas"
              class="inline-flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
            >
              <app-icon name="chevron-left" [size]="17" />
              {{ t('route.back') }}
            </a>
          </app-empty-state>
        </div>
      }
    </div>
  `,
})
export class RouteDetailPageComponent {
  protected waste = inject(WasteService);
  private ui = inject(UiService);
  private transloco = inject(TranslocoService);
  private activatedRoute = inject(ActivatedRoute);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);
  protected readonly checks = CHECKS;

  protected readonly control =
    'h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body outline-none transition focus:border-brand-300 focus-ring';

  private readonly params = toSignal(this.activatedRoute.paramMap, { requireSync: true });
  private readonly routeId = computed(() => Number(this.params().get('id')));

  protected readonly route = computed(() => routeById(this.waste.routes(), this.routeId()));
  protected readonly vehicle = computed(() => {
    const route = this.route();
    return route ? vehicleById(this.waste.vehicles(), route.vehicleId) : undefined;
  });
  protected readonly load = computed(() => {
    const route = this.route();
    return route ? routeLoad(route, this.waste.vehicles()) : null;
  });

  protected readonly over = computed(() => this.load()?.overflowFromOrder !== null);
  protected readonly editable = computed(() => this.route()?.status !== 'concluida');
  protected readonly orderedStops = computed(() =>
    [...(this.route()?.stops ?? [])].sort((a, b) => a.order - b.order)
  );

  protected readonly activeGenerators = computed(() =>
    this.waste
      .generators()
      .filter((g) => g.active)
      .sort((a, b) => a.name.localeCompare(b.name))
  );

  protected readonly tab = signal(0);
  protected readonly genId = signal(String(this.waste.generators().find((g) => g.active)?.id ?? ''));
  protected readonly kg = signal('400');
  protected readonly from = signal('08:00');
  protected readonly to = signal('09:30');
  protected readonly note = signal('');
  /** Recusa da última tentativa de encaixe — fica na tela até dar certo. */
  protected readonly refusal = signal<AddStopResult | null>(null);
  protected readonly checked = signal<Record<string, boolean>>(
    Object.fromEntries(CHECKS.map((c) => [c, false]))
  );

  protected readonly doneChecks = computed(() => CHECKS.filter((c) => this.checked()[c]).length);
  protected readonly checkPct = computed(() => (this.doneChecks() / CHECKS.length) * 100);
  protected readonly checkPctText = computed(() => formatPct(this.checkPct(), this.lang(), 0));

  protected readonly dateText = computed(() => formatDayLabel(this.route()?.date ?? '', this.lang()));
  protected readonly totalText = computed(() => formatKg(this.load()?.total ?? 0, this.lang()));
  protected readonly capacityText = computed(() => formatKg(this.load()?.capacity ?? 0, this.lang()));
  protected readonly ratioText = computed(() => formatPct((this.load()?.ratio ?? 0) * 100, this.lang(), 0));
  protected readonly slackText = computed(() => {
    const load = this.load();
    if (!load) return '';
    return formatKg(this.over() ? load.overflowKg : load.capacity - load.total, this.lang());
  });

  protected readonly refusalText = computed(() => {
    const refusal = this.refusal();
    if (!refusal) return '';
    const lang = this.lang();
    return this.transloco.translate('route.add.refusedText', {
      total: formatKg(refusal.wouldBe, lang),
      over: formatKg(refusal.overflowKg, lang),
      capacity: formatKg(refusal.capacity, lang),
      vehicle: this.vehicle()?.plate ?? '—',
      order: refusal.fromOrder,
    });
  });

  protected readonly crumbs = computed<Crumb[]>(() => {
    this.lang();
    return [
      { label: this.transloco.translate('routes.title'), href: '/app/rotas', icon: 'truck' },
      { label: this.route()?.code ?? '' },
    ];
  });

  protected readonly tabs = computed<TabItem[]>(() => {
    this.lang();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { label: t('route.tabs.stops'), icon: 'list' },
      { label: t('route.tabs.map'), icon: 'map-pin' },
      { label: t('route.tabs.run'), icon: 'check-circle' },
    ];
  });

  protected readonly runRows = computed<RunRow[]>(() => {
    const lang = this.lang();
    const load = this.load();
    const generators = this.waste.generators();
    return this.orderedStops().map((stop) => {
      const point = load?.points.find((p) => p.stopId === stop.id);
      return {
        stop,
        generatorName: generatorById(generators, stop.generatorId)?.name ?? '—',
        over: point?.over ?? false,
        windowText: `${stop.windowFrom}–${stop.windowTo} · ${formatKg(stop.estimatedKg, lang)}`,
      };
    });
  });

  constructor() {
    // Título: o código da rota; sem rota casada, o rótulo da lista. Os dois
    // caminhos leem o estado atual, então a ordem de chegada não importa.
    const destroyRef = inject(DestroyRef);
    this.transloco
      .selectTranslate('routes.title')
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((title) => setLiteralTitle(this.route()?.code ?? title));

    effect(() => {
      const route = this.route();
      if (route) setLiteralTitle(route.code);
    });
  }

  protected submitStop() {
    const route = this.route();
    if (!route) return;

    const result = this.waste.addStop(route.id, {
      generatorId: Number(this.genId()),
      estimatedKg: Math.max(0, Math.round(Number(this.kg()) || 0)),
      windowFrom: this.from(),
      windowTo: this.to(),
      note: this.note().trim() || undefined,
    });

    if (result.ok) {
      // Cabe: a folga que sobrou é o que a operação precisa saber para o próximo encaixe.
      this.refusal.set(null);
      this.note.set('');
      this.ui.notifySuccess(
        this.transloco.translate('route.add.accepted', {
          kg: formatKg(result.capacity - result.wouldBe, this.lang()),
        })
      );
      return;
    }
    // Recusada: a parada NÃO entra na rota — a tela diz quanto passou e onde.
    this.refusal.set(result);
  }

  protected onReorder(ids: number[]) {
    const route = this.route();
    if (!route) return;
    this.waste.reorderStops(route.id, ids);
    this.ui.notifySuccess(this.transloco.translate('route.stops.reordered'));
  }

  protected onRemove(stopId: number) {
    const route = this.route();
    if (!route) return;
    this.waste.removeStop(route.id, stopId);
    this.ui.notify(this.transloco.translate('route.stops.removed'), 'warning');
  }

  protected markStop(stopId: number, status: 'coletada' | 'cancelada') {
    const route = this.route();
    if (!route) return;
    this.waste.setStopStatus(route.id, stopId, status);
    this.ui.notify(this.transloco.translate('route.run.statusChanged'));
  }

  protected toggleCheck(key: string) {
    this.checked.update((prev) => ({ ...prev, [key]: !prev[key] }));
  }
}
