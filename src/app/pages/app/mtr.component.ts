import { ChangeDetectionStrategy, Component, TemplateRef, computed, inject, signal, viewChild } from '@angular/core';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import { UiService } from '@app/core/services/ui.service';
import {
  destinationById,
  draftMtrs,
  generatorById,
  mtrTotalKg,
  mtrValidate,
  slugify,
  transporterById,
} from '@app/core/data/query';
import { formatDate, formatKg } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { DataTableComponent, type DataColumn } from '@app/components/ui/data-table.component';
import { FilterBarComponent } from '@app/components/ui/filter-bar.component';
import { FilterSelectComponent } from '@app/components/ui/filter-select.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { StatusPillComponent } from '@app/components/ws/status-pill.component';
import { MtrFormComponent } from '@app/components/ws/mtr-form.component';
import { MtrPreviewComponent } from '@app/components/ws/mtr-preview.component';
import type { Mtr, MtrStatus } from '@app/core/data/types';

const STATUSES: MtrStatus[] = ['rascunho', 'emitido', 'recebido', 'cancelado'];

@Component({
  selector: 'app-mtr-page',
  standalone: true,
  imports: [
    TranslocoModule,
    PageHeaderComponent,
    DataTableComponent,
    FilterBarComponent,
    FilterSelectComponent,
    EmptyStateComponent,
    IconComponent,
    StatusPillComponent,
    MtrFormComponent,
    MtrPreviewComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('mtr.title')" [subtitle]="t('mtr.subtitle')">
        <button
          type="button"
          (click)="createDraft()"
          class="focus-ring inline-flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
        >
          <app-icon name="plus" [size]="18" />
          {{ t('mtr.new') }}
        </button>
      </app-page-header>

      <!-- ---- Editor + prévia: a recusa aparece sem clique nenhum ---------- -->
      @if (selected(); as selected) {
        <section class="mb-6 grid gap-5 xl:grid-cols-5">
          <div class="surface-card rounded-2xl border xl:col-span-3">
            <header class="flex flex-wrap items-center justify-between gap-3 border-b border-themed px-5 py-4">
              <div class="min-w-0">
                <p class="text-xs uppercase tracking-wider text-muted">{{ t('mtr.number') }}</p>
                <p class="font-mono text-lg font-bold text-heading">{{ selected.number }}</p>
              </div>
              <div class="flex items-center gap-2">
                <ws-status-pill kind="mtr" [status]="selected.status" size="sm" />
                <button
                  type="button"
                  (click)="selectedId.set(null)"
                  [title]="t('common.close')"
                  [attr.aria-label]="t('common.close')"
                  [class]="iconButton"
                >
                  <app-icon name="x" [size]="16" />
                </button>
              </div>
            </header>
            <div class="p-5">
              <ws-mtr-form
                [mtr]="selected"
                [generators]="waste.generators()"
                [transporters]="waste.transporters()"
                [destinations]="waste.destinations()"
                [materials]="waste.materials()"
                [lang]="lang()"
                (change)="patchMtr(selected.id, $event)"
                (issue)="issue(selected)"
              />
            </div>
          </div>

          <div class="space-y-3 xl:col-span-2">
            <div class="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 class="text-sm font-semibold text-heading">{{ t('mtr.preview') }}</h2>
                <p class="mt-0.5 text-xs text-muted">{{ t('mtr.previewHint') }}</p>
              </div>
              <button
                type="button"
                (click)="print()"
                class="focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg border border-themed px-3 text-xs font-medium text-body transition hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                <app-icon name="printer" [size]="14" />
                {{ t('mtr.print') }}
              </button>
            </div>
            <ws-mtr-preview
              [mtr]="selected"
              [generator]="selectedGenerator()"
              [transporter]="selectedTransporter()"
              [destination]="selectedDestination()"
              [materials]="waste.materials()"
              [lang]="lang()"
            />
          </div>
        </section>
      }

      <app-filter-bar
        [search]="search()"
        (searchChange)="search.set($event)"
        [searchPlaceholder]="t('common.search')"
      >
        <app-filter-select [value]="status()" (valueChange)="status.set($event)" [label]="t('mtr.statusFilter')">
          <option value="">{{ t('common.all') }}</option>
          @for (s of statuses; track s) {
            <option [value]="s">{{ t('mtrStatus.' + s) }}</option>
          }
        </app-filter-select>
        @if (drafts().length > 0) {
          <button
            type="button"
            (click)="status.set('rascunho')"
            class="focus-ring inline-flex items-center gap-1.5 rounded-full bg-warning-50 px-3 py-1.5 text-xs font-medium text-warning-700 transition hover:bg-warning-100 dark:bg-warning-500/15 dark:text-warning-500"
          >
            <app-icon name="alert-triangle" [size]="13" [strokeWidth]="2.2" />
            {{ t('mtr.draftBadge') }} · {{ drafts().length }}
          </button>
        }
      </app-filter-bar>

      @if (rows().length) {
        <app-data-table [columns]="columns()" [data]="rows()" [pageSize]="10" [searchable]="false" />
      } @else {
        <div class="surface-card rounded-2xl border">
          <app-empty-state icon="file-text" [title]="t('mtr.empty')" [description]="t('mtr.emptyDesc')">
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
    </div>

    <ng-template #numberCell let-mtr>
      <div class="min-w-0">
        <button
          type="button"
          (click)="selectedId.set(mtr.id)"
          class="focus-ring block truncate font-mono text-sm font-semibold text-heading transition hover:text-brand-600 dark:hover:text-brand-400"
        >
          {{ mtr.number }}
        </button>
        @if (mtr.status === 'rascunho') {
          <span
            class="mt-1 inline-flex items-center gap-1.5 rounded-full bg-warning-50 px-2 py-0.5 text-[11px] font-medium text-warning-700 dark:bg-warning-500/15 dark:text-warning-500"
          >
            <app-icon name="alert-triangle" [size]="11" [strokeWidth]="2.4" />
            {{ tr('mtr.draftBadge') }}
            @if (pendings(mtr) > 0) {
              <span>· {{ tr(pl('common.reasonsCount', pendings(mtr)), { count: pendings(mtr) }) }}</span>
            }
          </span>
        }
      </div>
    </ng-template>

    <ng-template #generatorCell let-mtr>
      <div class="max-w-[14rem]">
        <span class="block truncate text-body">{{ generatorOf(mtr)?.name ?? '—' }}</span>
        <span class="block truncate text-xs text-muted">
          {{
            generatorOf(mtr)
              ? generatorOf(mtr)!.address.city + '/' + generatorOf(mtr)!.address.uf
              : tr('mtr.issues.generator')
          }}
        </span>
      </div>
    </ng-template>

    <ng-template #destinationCell let-mtr>
      <div class="max-w-[14rem]">
        <span class="block truncate text-body">{{ destinationOf(mtr)?.name ?? '—' }}</span>
        <span class="block truncate text-xs text-muted">
          {{
            destinationOf(mtr) ? tr('destinationKind.' + destinationOf(mtr)!.kind) : tr('mtr.issues.destination')
          }}
        </span>
      </div>
    </ng-template>

    <ng-template #kgCell let-mtr>
      <span class="whitespace-nowrap font-medium text-heading">{{ kgOf(mtr) }}</span>
    </ng-template>

    <ng-template #statusCell let-mtr>
      <ws-status-pill kind="mtr" [status]="mtr.status" size="sm" />
    </ng-template>

    <ng-template #issuedAtCell let-mtr>
      <span class="whitespace-nowrap text-muted">{{ issuedAtOf(mtr) }}</span>
    </ng-template>

    <ng-template #actionsCell let-mtr>
      <div class="flex items-center justify-end gap-1">
        <button
          type="button"
          (click)="selectedId.set(mtr.id)"
          [title]="tr('common.edit')"
          [attr.aria-label]="tr('common.edit')"
          [class]="iconButton"
        >
          <app-icon name="edit" [size]="15" />
        </button>
        @if (mtr.status === 'emitido') {
          <button
            type="button"
            (click)="markReceived(mtr)"
            [title]="tr('mtr.markReceived')"
            [attr.aria-label]="tr('mtr.markReceived')"
            [class]="iconButton + ' hover:text-success-600'"
          >
            <app-icon name="check-circle" [size]="15" />
          </button>
        }
        @if (mtr.status !== 'cancelado') {
          <button
            type="button"
            (click)="markCanceled(mtr)"
            [title]="tr('mtr.markCanceled')"
            [attr.aria-label]="tr('mtr.markCanceled')"
            [class]="iconButton + ' hover:border-error-300 hover:text-error-500'"
          >
            <app-icon name="ban" [size]="15" />
          </button>
        }
      </div>
    </ng-template>
  `,
})
export class MtrPageComponent {
  protected waste = inject(WasteService);
  private ui = inject(UiService);
  private transloco = inject(TranslocoService);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);
  protected readonly statuses = STATUSES;

  protected readonly iconButton =
    'focus-ring rounded-lg border border-themed p-2 text-muted transition hover:text-brand-600 dark:hover:text-brand-400';

  private readonly numberCell = viewChild.required<TemplateRef<{ $implicit: Mtr }>>('numberCell');
  private readonly generatorCell = viewChild.required<TemplateRef<{ $implicit: Mtr }>>('generatorCell');
  private readonly destinationCell = viewChild.required<TemplateRef<{ $implicit: Mtr }>>('destinationCell');
  private readonly kgCell = viewChild.required<TemplateRef<{ $implicit: Mtr }>>('kgCell');
  private readonly statusCell = viewChild.required<TemplateRef<{ $implicit: Mtr }>>('statusCell');
  private readonly issuedAtCell = viewChild.required<TemplateRef<{ $implicit: Mtr }>>('issuedAtCell');
  private readonly actionsCell = viewChild.required<TemplateRef<{ $implicit: Mtr }>>('actionsCell');

  // A tela abre num rascunho: é lá que a recusa da emissão fica explicada,
  // com o motivo em português — inclusive a classe fora da licença.
  protected readonly selectedId = signal<number | null>(
    draftMtrs(this.waste.mtrs())[0]?.id ?? this.waste.mtrs()[0]?.id ?? null
  );
  protected readonly status = signal('');
  protected readonly search = signal('');

  protected readonly selected = computed(() => this.waste.mtrs().find((m) => m.id === this.selectedId()));
  protected readonly drafts = computed(() => draftMtrs(this.waste.mtrs()));

  protected readonly selectedGenerator = computed(() =>
    generatorById(this.waste.generators(), this.selected()?.generatorId)
  );
  protected readonly selectedTransporter = computed(() =>
    transporterById(this.waste.transporters(), this.selected()?.transporterId)
  );
  protected readonly selectedDestination = computed(() =>
    destinationById(this.waste.destinations(), this.selected()?.destinationId)
  );

  protected readonly rows = computed(() => {
    const term = slugify(this.search());
    const status = this.status();
    const generators = this.waste.generators();
    const destinations = this.waste.destinations();
    return this.waste
      .mtrs()
      .filter((mtr) => {
        if (status && mtr.status !== status) return false;
        if (!term) return true;
        const generator = generatorById(generators, mtr.generatorId);
        const destination = destinationById(destinations, mtr.destinationId);
        return slugify(`${mtr.number} ${generator?.name ?? ''} ${destination?.name ?? ''}`).includes(term);
      })
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  });

  protected readonly columns = computed<DataColumn<Mtr>[]>(() => {
    this.lang();
    const tr = (key: string) => this.transloco.translate(key);
    return [
      { key: 'number', header: tr('mtr.columns.number'), accessor: (m) => m.number, cell: this.numberCell() },
      {
        key: 'generator',
        header: tr('mtr.columns.generator'),
        accessor: (m) => generatorById(this.waste.generators(), m.generatorId)?.name ?? '—',
        cell: this.generatorCell(),
      },
      {
        key: 'destination',
        header: tr('mtr.columns.destination'),
        accessor: (m) => destinationById(this.waste.destinations(), m.destinationId)?.name ?? '—',
        cell: this.destinationCell(),
      },
      { key: 'kg', header: tr('mtr.columns.kg'), accessor: (m) => mtrTotalKg(m), cell: this.kgCell() },
      { key: 'status', header: tr('mtr.columns.status'), accessor: (m) => m.status, cell: this.statusCell() },
      {
        key: 'issuedAt',
        header: tr('mtr.columns.issuedAt'),
        accessor: (m) => m.issuedAt,
        cell: this.issuedAtCell(),
      },
      { key: 'actions', header: tr('common.actions'), sortable: false, align: 'right', cell: this.actionsCell() },
    ];
  });

  constructor() {
    usePageTitle('mtr.title');
  }

  protected tr(key: string, params?: Record<string, unknown>) {
    return this.transloco.translate(key, params);
  }

  protected generatorOf(mtr: Mtr) {
    return generatorById(this.waste.generators(), mtr.generatorId);
  }

  protected destinationOf(mtr: Mtr) {
    return destinationById(this.waste.destinations(), mtr.destinationId);
  }

  protected kgOf(mtr: Mtr) {
    return formatKg(mtrTotalKg(mtr), this.lang());
  }

  protected issuedAtOf(mtr: Mtr) {
    return formatDate(mtr.issuedAt.slice(0, 10), this.lang());
  }

  /** Quantas pendências travam a emissão deste rascunho. */
  protected pendings(mtr: Mtr) {
    if (mtr.status !== 'rascunho') return 0;
    return mtrValidate(mtr, {
      generators: this.waste.generators(),
      transporters: this.waste.transporters(),
      destinations: this.waste.destinations(),
      materials: this.waste.materials(),
    }).missing.length;
  }

  /** O `Partial<Mtr>` do formulário entra no store junto com o id — o parser
   *  de template do Angular não aceita espalhar objeto (`...$event`). */
  protected patchMtr(id: number, patch: Partial<Mtr>) {
    this.waste.saveMtr({ id, ...patch });
  }

  protected createDraft() {
    const draft = this.waste.saveMtr({});
    this.selectedId.set(draft.id);
    this.status.set('');
    this.ui.notify(this.transloco.translate('mtr.saved'), 'info');
  }

  protected issue(mtr: Mtr) {
    const validation = this.waste.issueMtr(mtr.id);
    if (validation.ok) this.ui.notifySuccess(this.transloco.translate('mtr.issued', { number: mtr.number }));
    // A recusa não some da tela: o ws-mtr-form continua listando cada pendência.
    else this.ui.notifyError(this.transloco.translate('mtr.refusedTitle'));
  }

  protected markReceived(mtr: Mtr) {
    this.waste.setMtrStatus(mtr.id, 'recebido');
    this.ui.notifySuccess(this.transloco.translate('mtr.received'));
  }

  protected markCanceled(mtr: Mtr) {
    this.waste.setMtrStatus(mtr.id, 'cancelado');
    this.ui.notify(this.transloco.translate('mtr.canceled'), 'warning');
  }

  protected clearFilters() {
    this.status.set('');
    this.search.set('');
  }

  protected print() {
    window.print();
  }
}
