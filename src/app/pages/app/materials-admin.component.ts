import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import { UiService } from '@app/core/services/ui.service';
import { materialsSorted, searchMaterials } from '@app/core/data/query';
import { formatNumber, formatSignedCurrency } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { FilterBarComponent } from '@app/components/ui/filter-bar.component';
import { FilterSelectComponent } from '@app/components/ui/filter-select.component';
import { EmptyStateComponent } from '@app/components/ui/empty-state.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { BadgeComponent } from '@app/components/ui/badge.component';
import { ModalComponent } from '@app/components/ui/modal.component';
import { SwitchToggleComponent } from '@app/components/ui/switch-toggle.component';
import { StreamPillComponent } from '@app/components/ws/stream-pill.component';
import { ClassBadgeComponent } from '@app/components/ws/class-badge.component';
import type { Material, Stream, WasteClass } from '@app/core/data/types';

const STREAMS: Stream[] = ['reciclavel', 'organico', 'rejeito', 'perigoso'];
const CLASSES: WasteClass[] = ['I', 'II-A', 'II-B'];

interface FormState {
  id?: number;
  name: string;
  stream: Stream;
  wasteClass: WasteClass;
  pricePerTon: number;
  co2FactorPerKg: number;
  destination: string;
  howToPrepare: string;
  accepted: boolean;
  refusalReason: string;
  icon: string;
  color: string;
}

const EMPTY_FORM: FormState = {
  name: '',
  stream: 'reciclavel',
  wasteClass: 'II-B',
  pricePerTon: 0,
  co2FactorPerKg: 0,
  destination: '',
  howToPrepare: '',
  accepted: true,
  refusalReason: '',
  icon: 'package',
  color: '#1f9d55',
};

function toForm(material: Material): FormState {
  return {
    id: material.id,
    name: material.name,
    stream: material.stream,
    wasteClass: material.wasteClass,
    pricePerTon: material.pricePerTon,
    co2FactorPerKg: material.co2FactorPerKg,
    destination: material.destination,
    howToPrepare: material.howToPrepare,
    accepted: material.accepted,
    refusalReason: material.refusalReason ?? '',
    icon: material.icon,
    color: material.color,
  };
}

interface MaterialRow {
  material: Material;
  priceText: string;
  co2Text: string;
  credit: boolean;
}

@Component({
  selector: 'app-materials-admin-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoModule,
    PageHeaderComponent,
    FilterBarComponent,
    FilterSelectComponent,
    EmptyStateComponent,
    IconComponent,
    BadgeComponent,
    ModalComponent,
    SwitchToggleComponent,
    StreamPillComponent,
    ClassBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('materialsAdmin.title')" [subtitle]="t('materialsAdmin.subtitle')">
        <button
          type="button"
          (click)="openNew()"
          class="inline-flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition hover:bg-brand-600"
        >
          <app-icon name="plus" [size]="18" />
          {{ t('materialsAdmin.new') }}
        </button>
      </app-page-header>

      <app-filter-bar
        [search]="search()"
        (searchChange)="search.set($event)"
        [searchPlaceholder]="t('common.search')"
      >
        <app-filter-select [value]="stream()" (valueChange)="stream.set($event)" [label]="t('common.stream')">
          <option value="">{{ t('common.all') }}</option>
          @for (s of streams; track s) {
            <option [value]="s">{{ t('stream.' + s) }}</option>
          }
        </app-filter-select>
        <app-filter-select [value]="wasteClass()" (valueChange)="wasteClass.set($event)" [label]="t('common.class')">
          <option value="">{{ t('common.all') }}</option>
          @for (c of classes; track c) {
            <option [value]="c">{{ t('wasteClass.' + c) }}</option>
          }
        </app-filter-select>

        <span filterAction class="text-sm text-muted">
          {{ t(pl('common.itemsCount', rows().length), { count: rows().length }) }}
        </span>
      </app-filter-bar>

      @if (rows().length) {
        <div class="surface-card overflow-hidden rounded-2xl border">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[68rem] text-left text-sm">
              <thead>
                <tr class="border-b border-themed text-xs uppercase tracking-wider text-muted">
                  <th class="px-5 py-3 font-medium">{{ t('materialsAdmin.columns.name') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('materialsAdmin.columns.stream') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('materialsAdmin.columns.class') }}</th>
                  <th class="px-5 py-3 text-right font-medium">{{ t('materialsAdmin.columns.price') }}</th>
                  <th class="px-5 py-3 text-right font-medium">{{ t('materialsAdmin.columns.co2') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('materialsAdmin.columns.destination') }}</th>
                  <th class="px-5 py-3 font-medium">{{ t('materialsAdmin.columns.accepted') }}</th>
                  <th class="px-5 py-3 text-right font-medium">{{ t('common.actions') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of rows(); track row.material.id) {
                  <tr class="border-b border-themed last:border-0">
                    <td class="px-5 py-3">
                      <div class="flex items-center gap-3">
                        <span
                          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
                          [style.background-color]="row.material.color"
                        >
                          <app-icon [name]="row.material.icon" [size]="17" />
                        </span>
                        <div class="min-w-0 max-w-[16rem]">
                          <p class="truncate font-medium text-heading">{{ row.material.name }}</p>
                          <p class="truncate text-xs text-muted">{{ row.material.howToPrepare }}</p>
                        </div>
                      </div>
                    </td>
                    <td class="px-5 py-3"><ws-stream-pill [stream]="row.material.stream" size="sm" /></td>
                    <td class="px-5 py-3"><ws-class-badge [wasteClass]="row.material.wasteClass" size="sm" /></td>
                    <!-- Preço negativo = a empresa paga ao gerador: crédito, em verde. -->
                    <td class="whitespace-nowrap px-5 py-3 text-right">
                      <span
                        [class]="'font-semibold ' + (row.credit ? 'text-success-600 dark:text-success-500' : 'text-body')"
                      >
                        {{ row.priceText }}
                      </span>
                      @if (row.material.pricePerTon !== 0) {
                        <span class="mt-1 block">
                          <app-badge [color]="row.credit ? 'success' : 'gray'">
                            {{ row.credit ? t('materialsAdmin.credit') : t('materialsAdmin.debit') }}
                          </app-badge>
                        </span>
                      }
                    </td>
                    <td class="whitespace-nowrap px-5 py-3 text-right text-muted">{{ row.co2Text }}</td>
                    <td class="px-5 py-3">
                      <p class="max-w-[14rem] truncate text-body">{{ row.material.destination }}</p>
                      @if (!row.material.accepted && row.material.refusalReason) {
                        <p class="max-w-[14rem] truncate text-xs text-error-500">{{ row.material.refusalReason }}</p>
                      }
                    </td>
                    <td class="px-5 py-3">
                      <div class="flex items-center gap-2">
                        <app-switch-toggle
                          size="sm"
                          [checked]="row.material.accepted"
                          (changed)="waste.saveMaterial({ id: row.material.id, accepted: $event })"
                        />
                        <span class="text-xs text-muted">
                          {{ row.material.accepted ? t('common.yes') : t('common.no') }}
                        </span>
                      </div>
                    </td>
                    <td class="px-5 py-3">
                      <div class="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          (click)="edit(row.material)"
                          [title]="t('common.edit')"
                          [attr.aria-label]="t('common.edit')"
                          class="rounded-lg border border-themed p-2 text-muted transition hover:text-brand-600"
                        >
                          <app-icon name="edit" [size]="15" />
                        </button>
                        <button
                          type="button"
                          (click)="remove(row.material)"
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
      } @else {
        <div class="surface-card rounded-2xl border">
          <app-empty-state
            icon="package"
            [title]="t('materialsAdmin.empty')"
            [description]="t('materialsAdmin.emptyDesc')"
          >
            <button
              type="button"
              (click)="openNew()"
              class="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600"
            >
              {{ t('materialsAdmin.new') }}
            </button>
          </app-empty-state>
        </div>
      }

      <app-modal
        [open]="form() !== null"
        (closed)="form.set(null)"
        [title]="form()?.id ? t('materialsAdmin.edit') : t('materialsAdmin.new')"
        [subtitle]="t('materialsAdmin.subtitle')"
        size="xl"
        [hasFooter]="true"
      >
        @if (form(); as form) {
          <div class="max-h-[65vh] space-y-5 overflow-y-auto pr-1">
            <div class="grid gap-4 sm:grid-cols-2">
              <div class="sm:col-span-2">
                <label [class]="label">{{ t('materialsAdmin.form.name') }}</label>
                <input name="m-name" [ngModel]="form.name" (ngModelChange)="setForm({ name: $event })" [class]="control" />
              </div>
              <div>
                <label [class]="label">{{ t('materialsAdmin.form.stream') }}</label>
                <select
                  name="m-stream"
                  [ngModel]="form.stream"
                  (ngModelChange)="setForm({ stream: $event })"
                  [class]="control"
                >
                  @for (s of streams; track s) {
                    <option [value]="s">{{ t('stream.' + s) }}</option>
                  }
                </select>
              </div>
              <div>
                <label [class]="label">{{ t('materialsAdmin.form.class') }}</label>
                <select
                  name="m-class"
                  [ngModel]="form.wasteClass"
                  (ngModelChange)="setForm({ wasteClass: $event })"
                  [class]="control"
                >
                  @for (c of classes; track c) {
                    <option [value]="c">{{ t('wasteClass.' + c) }} · {{ t('wasteClass.' + c + '_desc') }}</option>
                  }
                </select>
              </div>
              <div>
                <label [class]="label">{{ t('materialsAdmin.form.price') }}</label>
                <input
                  name="m-price"
                  type="number"
                  [step]="10"
                  [ngModel]="form.pricePerTon"
                  (ngModelChange)="setForm({ pricePerTon: +$event })"
                  [class]="control"
                />
                <p [class]="hint">{{ t('materialsAdmin.form.priceHint') }}</p>
                <p class="mt-1 text-xs">
                  <span
                    [class]="
                      form.pricePerTon < 0 ? 'font-medium text-success-600 dark:text-success-500' : 'text-muted'
                    "
                  >
                    {{ formPriceText() }} ·
                    {{ form.pricePerTon < 0 ? t('materialsAdmin.credit') : t('materialsAdmin.debit') }}
                  </span>
                </p>
              </div>
              <div>
                <label [class]="label">{{ t('materialsAdmin.form.co2') }}</label>
                <input
                  name="m-co2"
                  type="number"
                  [step]="0.1"
                  [min]="0"
                  [ngModel]="form.co2FactorPerKg"
                  (ngModelChange)="setForm({ co2FactorPerKg: +$event })"
                  [class]="control"
                />
                <p [class]="hint">{{ t('materialsAdmin.form.co2Hint') }}</p>
              </div>
              <div class="sm:col-span-2">
                <label [class]="label">{{ t('materialsAdmin.form.destination') }}</label>
                <input
                  name="m-destination"
                  [ngModel]="form.destination"
                  (ngModelChange)="setForm({ destination: $event })"
                  [class]="control"
                />
              </div>
              <div class="sm:col-span-2">
                <label [class]="label">{{ t('materialsAdmin.form.howToPrepare') }}</label>
                <textarea
                  name="m-prepare"
                  [rows]="3"
                  [ngModel]="form.howToPrepare"
                  (ngModelChange)="setForm({ howToPrepare: $event })"
                  class="w-full rounded-lg border border-themed bg-transparent p-3 text-sm text-body outline-none focus:border-brand-300 focus-ring"
                ></textarea>
              </div>
            </div>

            <div class="space-y-4 border-t border-themed pt-5">
              <div class="flex items-center justify-between gap-4">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-heading">{{ t('materialsAdmin.form.accepted') }}</p>
                  <p class="mt-0.5 text-xs text-muted">{{ t('materialsAdmin.subtitle') }}</p>
                </div>
                <app-switch-toggle [checked]="form.accepted" (changed)="setForm({ accepted: $event })" />
              </div>
              @if (!form.accepted) {
                <div>
                  <label [class]="label">{{ t('materialsAdmin.form.refusalReason') }}</label>
                  <input
                    name="m-refusal"
                    [ngModel]="form.refusalReason"
                    (ngModelChange)="setForm({ refusalReason: $event })"
                    [class]="control"
                  />
                </div>
              }
            </div>

            <div class="grid gap-4 border-t border-themed pt-5 sm:grid-cols-2">
              <div>
                <label [class]="label">{{ t('materialsAdmin.form.icon') }}</label>
                <div class="flex items-center gap-3">
                  <span
                    class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-white"
                    [style.background-color]="form.color"
                  >
                    <app-icon [name]="form.icon" [size]="19" />
                  </span>
                  <input name="m-icon" [ngModel]="form.icon" (ngModelChange)="setForm({ icon: $event })" [class]="control" />
                </div>
              </div>
              <div>
                <label [class]="label">{{ t('materialsAdmin.form.color') }}</label>
                <div class="flex items-center gap-3">
                  <input
                    name="m-color-picker"
                    type="color"
                    [ngModel]="form.color"
                    (ngModelChange)="setForm({ color: $event })"
                    class="h-11 w-14 shrink-0 cursor-pointer rounded-lg border border-themed bg-transparent"
                  />
                  <input
                    name="m-color"
                    [ngModel]="form.color"
                    (ngModelChange)="setForm({ color: $event })"
                    [class]="control"
                  />
                </div>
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
export class MaterialsAdminPageComponent {
  protected waste = inject(WasteService);
  private ui = inject(UiService);
  private transloco = inject(TranslocoService);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);
  protected readonly streams = STREAMS;
  protected readonly classes = CLASSES;

  protected readonly control =
    'h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body outline-none focus:border-brand-300 focus-ring';
  protected readonly label = 'mb-1.5 block text-sm font-medium text-heading';
  protected readonly hint = 'mt-1 text-xs text-muted';

  protected readonly search = signal('');
  protected readonly stream = signal('');
  protected readonly wasteClass = signal('');
  protected readonly form = signal<FormState | null>(null);

  protected readonly rows = computed<MaterialRow[]>(() => {
    const lang = this.lang();
    let list = searchMaterials(this.waste.materials(), this.search());
    const stream = this.stream();
    const wasteClass = this.wasteClass();
    if (stream) list = list.filter((m) => m.stream === stream);
    if (wasteClass) list = list.filter((m) => m.wasteClass === wasteClass);
    return materialsSorted(list).map((material) => ({
      material,
      priceText: formatSignedCurrency(material.pricePerTon, lang),
      co2Text: formatNumber(material.co2FactorPerKg, lang),
      credit: material.pricePerTon < 0,
    }));
  });

  protected readonly formPriceText = computed(() =>
    formatSignedCurrency(this.form()?.pricePerTon ?? 0, this.lang())
  );

  constructor() {
    usePageTitle('materialsAdmin.title');
  }

  protected openNew() {
    this.form.set({ ...EMPTY_FORM });
  }

  protected edit(material: Material) {
    this.form.set(toForm(material));
  }

  protected setForm(patch: Partial<FormState>) {
    this.form.update((prev) => (prev ? { ...prev, ...patch } : prev));
  }

  protected submit() {
    const form = this.form();
    if (!form) return;
    this.waste.saveMaterial({
      id: form.id,
      name: form.name.trim() || this.transloco.translate('materialsAdmin.new'),
      stream: form.stream,
      wasteClass: form.wasteClass,
      pricePerTon: form.pricePerTon,
      co2FactorPerKg: form.co2FactorPerKg,
      destination: form.destination,
      howToPrepare: form.howToPrepare,
      accepted: form.accepted,
      // O motivo da recusa só faz sentido quando o material não é aceito.
      refusalReason: form.accepted ? undefined : form.refusalReason,
      icon: form.icon,
      color: form.color,
    });
    this.ui.notifySuccess(this.transloco.translate('materialsAdmin.saved'));
    this.form.set(null);
  }

  protected remove(material: Material) {
    if (!window.confirm(this.transloco.translate('materialsAdmin.confirmRemove'))) return;
    this.waste.removeMaterial(material.id);
    this.ui.notify(this.transloco.translate('materialsAdmin.removed'), 'warning');
  }
}
