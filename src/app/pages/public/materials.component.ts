import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoModule } from '@jsverse/transloco';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import { materialBySlug, searchMaterials } from '@app/core/data/query';
import { formatKg, formatSignedCurrency } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { FilterBarComponent } from '@app/components/ui/filter-bar.component';
import { FilterSelectComponent } from '@app/components/ui/filter-select.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { MaterialCardComponent } from '@app/components/ws/material-card.component';
import { StreamPillComponent } from '@app/components/ws/stream-pill.component';
import { ClassBadgeComponent } from '@app/components/ws/class-badge.component';
import type { Material, Stream } from '@app/core/data/types';

const STREAMS: Stream[] = ['reciclavel', 'organico', 'rejeito', 'perigoso'];

interface TableRow {
  material: Material;
  priceText: string;
  co2Text: string;
}

@Component({
  selector: 'app-materials-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoModule,
    IconComponent,
    FilterBarComponent,
    FilterSelectComponent,
    EmptyStateComponent,
    MaterialCardComponent,
    StreamPillComponent,
    ClassBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14" *transloco="let t">
      <header class="max-w-3xl">
        <h1 class="text-title-sm font-bold text-heading">{{ t('materials.title') }}</h1>
        <p class="mt-3 text-base leading-relaxed text-muted">{{ t('materials.subtitle') }}</p>
      </header>

      <!-- ---- Busca e filtro por fluxo ---- -->
      <div class="mt-8">
        <app-filter-bar
          [search]="term()"
          (searchChange)="term.set($event)"
          [searchPlaceholder]="t('materials.searchPlaceholder')"
        >
          <app-filter-select
            [value]="stream()"
            (valueChange)="stream.set($any($event))"
            [label]="t('materials.filterStream')"
          >
            <option value="todos">{{ t('common.all') }}</option>
            @for (s of streams; track s) {
              <option [value]="s">{{ t('stream.' + s) }}</option>
            }
          </app-filter-select>

          @if (term() || stream() !== 'todos') {
            <button
              type="button"
              (click)="clear()"
              class="focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg border border-themed px-3 text-sm text-body transition hover:border-brand-400 hover:text-brand-600"
            >
              <app-icon name="x" [size]="14" />
              {{ t('common.clearFilters') }}
            </button>
          }

          <span filterAction class="text-sm text-muted">
            {{ t(pl('common.materialsCount', results().length), { count: results().length }) }}
          </span>
        </app-filter-bar>
      </div>

      <!-- ---- Grade de materiais ---- -->
      @if (results().length === 0) {
        <div class="surface-card rounded-2xl border">
          <app-empty-state icon="search" [title]="t('materials.empty')" [description]="t('materials.emptyDesc')">
            <button
              type="button"
              (click)="clear()"
              class="focus-ring inline-flex h-10 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
            >
              <app-icon name="refresh-cw" [size]="15" />
              {{ t('common.clearFilters') }}
            </button>
          </app-empty-state>
        </div>
      } @else {
        <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          @for (material of results(); track material.id) {
            <ws-material-card [material]="material" [lang]="lang()" />
          }
        </div>

        <p class="mt-5 text-xs text-muted">
          {{ t('materials.accepted') }}:
          {{ t(pl('common.materialsCount', acceptedCount()), { count: acceptedCount() }) }}
        </p>
      }

      <!-- ---- Notas de preço e de CO₂ ---- -->
      <section class="mt-12 grid gap-5 lg:grid-cols-2">
        <div class="surface-card rounded-2xl border p-6">
          <h2 class="flex items-center gap-2 text-base font-semibold text-heading">
            <app-icon name="banknote" [size]="18" class="text-success-600 dark:text-success-500" />
            {{ t('materials.price') }}
          </h2>
          <p class="mt-3 text-sm leading-relaxed text-body">{{ t('materials.priceNote') }}</p>
          <dl class="mt-5 space-y-2 text-sm">
            <div class="flex items-center justify-between gap-3 border-t border-themed pt-2">
              <dt class="text-muted">{{ t('materials.priceCredit') }}</dt>
              <dd class="font-medium text-success-600 dark:text-success-500">
                {{ t(pl('common.materialsCount', creditCount()), { count: creditCount() }) }}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-3 border-t border-themed pt-2">
              <dt class="text-muted">{{ t('materials.priceDebit') }}</dt>
              <dd class="font-medium text-heading">
                {{ t(pl('common.materialsCount', debitCount()), { count: debitCount() }) }}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-3 border-t border-themed pt-2">
              <dt class="text-muted">{{ t('materials.priceZero') }}</dt>
              <dd class="font-medium text-heading">
                {{ t(pl('common.materialsCount', zeroCount()), { count: zeroCount() }) }}
              </dd>
            </div>
          </dl>
        </div>

        <div class="surface-card rounded-2xl border p-6">
          <h2 class="flex items-center gap-2 text-base font-semibold text-heading">
            <app-icon name="sparkles" [size]="18" class="text-brand-500" />
            {{ t('materials.co2') }}
          </h2>
          <p class="mt-3 text-sm leading-relaxed text-body">{{ t('materials.co2Note') }}</p>
          <p class="mt-5 border-t border-themed pt-4 text-sm text-muted">{{ t('transparency.methodText') }}</p>
        </div>
      </section>

      <!-- ---- Tabela-resumo: preço e CO₂e por tonelada lado a lado ---- -->
      @if (results().length > 0) {
        <section class="mt-12">
          <h2 class="text-xl font-bold text-heading">{{ t('materials.title') }}</h2>
          <p class="mt-1 text-sm text-muted">{{ t('materials.price') }} · {{ t('materials.co2') }}</p>

          <div class="surface-card mt-5 overflow-x-auto rounded-2xl border">
            <table class="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr class="border-b border-themed text-xs uppercase tracking-wider text-muted">
                  <th class="px-5 py-3 font-medium">{{ t('common.material') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('common.stream') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('common.class') }}</th>
                  <th class="px-5 py-3 text-right font-medium">{{ t('materials.price') }}</th>
                  <th class="px-5 py-3 text-right font-medium">{{ t('materials.co2') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of tableRows(); track row.material.id) {
                  <tr class="border-b border-themed last:border-0">
                    <td class="px-5 py-3">
                      <span class="font-medium text-heading">{{ row.material.name }}</span>
                      @if (!row.material.accepted) {
                        <span
                          class="ml-2 inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                        >
                          <app-icon name="ban" [size]="11" [strokeWidth]="2.4" />
                          {{ t('materials.notAccepted') }}
                        </span>
                      }
                    </td>
                    <td class="px-5 py-3"><ws-stream-pill [stream]="row.material.stream" size="sm" /></td>
                    <td class="px-5 py-3"><ws-class-badge [wasteClass]="row.material.wasteClass" size="sm" /></td>
                    <td
                      [class]="
                        'px-5 py-3 text-right font-medium tabular-nums ' +
                        (row.material.pricePerTon < 0 ? 'text-success-600 dark:text-success-500' : 'text-heading')
                      "
                    >
                      {{ row.priceText }}
                    </td>
                    <!-- Fator por kg × 1.000 = CO₂e evitado por tonelada desviada. -->
                    <td class="px-5 py-3 text-right tabular-nums text-body">{{ row.co2Text }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <p class="mt-3 text-xs text-muted">{{ t('materials.priceNote') }} {{ t('materials.co2Note') }}</p>
        </section>
      }

      <!-- ---- Chamada ---- -->
      <section class="mt-12 overflow-hidden rounded-3xl bg-brand-500 px-6 py-10 text-center sm:px-12">
        <h2 class="mx-auto max-w-2xl text-2xl font-bold text-white">{{ t('home.cta.title') }}</h2>
        <p class="mx-auto mt-3 max-w-xl text-sm text-white/80">{{ t('home.cta.text') }}</p>
        <a
          routerLink="/agendar"
          class="focus-ring mt-7 inline-flex h-11 items-center gap-2 rounded-lg bg-white px-6 text-sm font-semibold text-brand-600 transition hover:bg-brand-50"
        >
          <app-icon name="truck" [size]="16" />
          {{ t('materials.cta') }}
        </a>
      </section>
    </div>
  `,
})
export class MaterialsPageComponent {
  private waste = inject(WasteService);
  private route = inject(ActivatedRoute);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);
  protected readonly streams = STREAMS;

  protected readonly term = signal('');
  protected readonly stream = signal<'todos' | Stream>('todos');

  private readonly slugParam = toSignal(this.route.queryParamMap, { requireSync: true });

  protected readonly results = computed(() => {
    const found = searchMaterials(this.waste.materials(), this.term());
    const stream = this.stream();
    return stream === 'todos' ? found : found.filter((m) => m.stream === stream);
  });

  protected readonly acceptedCount = computed(() => this.results().filter((m) => m.accepted).length);
  protected readonly creditCount = computed(() => this.results().filter((m) => m.pricePerTon < 0).length);
  protected readonly debitCount = computed(() => this.results().filter((m) => m.pricePerTon > 0).length);
  protected readonly zeroCount = computed(() => this.results().filter((m) => m.pricePerTon === 0).length);

  protected readonly tableRows = computed<TableRow[]>(() => {
    const lang = this.lang();
    return this.results().map((material) => ({
      material,
      priceText: material.pricePerTon === 0 ? '—' : formatSignedCurrency(material.pricePerTon, lang),
      co2Text: formatKg(material.co2FactorPerKg * 1000, lang),
    }));
  });

  constructor() {
    usePageTitle('materials.title');

    // `/materiais?material=papelao` chega dos cartões e do rodapé: a busca já
    // entra preenchida com o nome do material, não com o slug.
    effect(() => {
      const slug = this.slugParam().get('material') ?? '';
      if (!slug) return;
      const found = materialBySlug(this.waste.materials(), slug);
      if (found) this.term.set(found.name);
    });
  }

  protected clear() {
    this.term.set('');
    this.stream.set('todos');
  }
}
