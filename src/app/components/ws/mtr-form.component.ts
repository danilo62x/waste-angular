import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { ClassBadgeComponent } from './class-badge.component';
import { mtrTotalKg, mtrValidate } from '@app/core/data/query';
import { formatDate, formatKg } from '@app/lib/format';
import { usePlural } from '@app/lib/i18n';
import type { Destination, Generator, Material, Mtr, MtrLine, Transporter } from '@app/core/data/types';

interface LineRow {
  index: number;
  line: MtrLine;
  wasteClass: MtrLine['wasteClass'];
  notLicensed: boolean;
}

/**
 * Formulário do manifesto.
 *
 * A validação roda a cada tecla: o botão de emitir só libera com os três elos
 * preenchidos, com linha válida e com a classe dentro da licença do
 * destinador. Quando não libera, a lista abaixo diz **exatamente** o que falta
 * — inclusive "esse destinador não é licenciado para classe I".
 */
@Component({
  selector: 'ws-mtr-form',
  standalone: true,
  imports: [FormsModule, TranslocoModule, IconComponent, ClassBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5" *transloco="let t">
      <!-- ---- Os três elos ---- -->
      <div class="grid gap-4 sm:grid-cols-3">
        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('mtr.generator') }}</span>
          <select
            [ngModel]="mtr().generatorId ?? ''"
            (ngModelChange)="change.emit({ generatorId: $event ? +$event : null })"
            [class]="selectClass"
          >
            <option value="">—</option>
            @for (g of generators(); track g.id) {
              <option [value]="g.id">{{ g.name }}</option>
            }
          </select>
        </label>

        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('mtr.transporter') }}</span>
          <select
            [ngModel]="mtr().transporterId ?? ''"
            (ngModelChange)="change.emit({ transporterId: $event ? +$event : null })"
            [class]="selectClass"
          >
            <option value="">—</option>
            @for (tr of transporters(); track tr.id) {
              <option [value]="tr.id">{{ tr.name }}</option>
            }
          </select>
        </label>

        <label class="block">
          <span class="mb-1.5 block text-sm font-medium text-heading">{{ t('mtr.destination') }}</span>
          <select
            [ngModel]="mtr().destinationId ?? ''"
            (ngModelChange)="change.emit({ destinationId: $event ? +$event : null })"
            [class]="selectClass"
          >
            <option value="">—</option>
            @for (d of destinations(); track d.id) {
              <option [value]="d.id">{{ d.name }}</option>
            }
          </select>
        </label>
      </div>

      @if (destination(); as dest) {
        <div class="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-themed px-4 py-3 text-xs">
          <span class="text-muted">
            {{ t('mtr.licensed') }}:
            <span class="inline-flex flex-wrap gap-1 align-middle">
              @for (c of dest.licensedClasses; track c) {
                <ws-class-badge [wasteClass]="c" size="sm" />
              }
            </span>
          </span>
          <span class="text-muted">
            {{ t('mtr.licenseUntil') }}: <span class="text-body">{{ licenseUntilText() }}</span>
          </span>
          <span class="text-muted">{{ t('destinationKind.' + dest.kind) }}</span>
        </div>
      }

      <!-- ---- Linhas do manifesto ---- -->
      <div class="surface-card rounded-xl border">
        <div class="flex items-center justify-between border-b border-themed px-4 py-3">
          <h4 class="text-sm font-semibold text-heading">{{ t('mtr.lines') }}</h4>
          <button
            type="button"
            (click)="addLine()"
            class="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-themed px-3 text-xs font-medium text-body transition hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <app-icon name="plus" [size]="14" />
            {{ t('mtr.addLine') }}
          </button>
        </div>

        <ul class="divide-y divide-themed">
          @for (row of lineRows(); track row.index) {
            <li class="flex flex-wrap items-end gap-3 px-4 py-3">
              <label class="min-w-0 flex-1">
                <span class="mb-1 block text-xs text-muted">{{ t('mtr.material') }}</span>
                <select
                  [ngModel]="row.line.materialId || ''"
                  (ngModelChange)="setLine(row.index, { materialId: +$event })"
                  [class]="selectClass"
                >
                  <option value="">—</option>
                  @for (m of materials(); track m.id) {
                    <option [value]="m.id">{{ m.name }}</option>
                  }
                </select>
              </label>
              <label class="w-32">
                <span class="mb-1 block text-xs text-muted">{{ t('mtr.kg') }}</span>
                <input
                  type="number"
                  [min]="0"
                  [step]="10"
                  [ngModel]="row.line.kg"
                  (ngModelChange)="setLine(row.index, { kg: +$event || 0 })"
                  class="focus-ring w-full rounded-lg border border-themed bg-transparent px-3 py-2.5 text-right text-sm text-body"
                />
              </label>
              <div class="pb-2.5">
                <ws-class-badge [wasteClass]="row.wasteClass" size="sm" />
                @if (row.notLicensed) {
                  <span class="ml-2 inline-flex items-center gap-1 text-xs font-medium text-error-600 dark:text-error-500">
                    <app-icon name="ban" [size]="12" [strokeWidth]="2.4" />
                  </span>
                }
              </div>
              <button
                type="button"
                (click)="removeLine(row.index)"
                [attr.aria-label]="t('common.remove')"
                class="mb-3 text-gray-400 transition hover:text-error-500"
              >
                <app-icon name="trash" [size]="16" />
              </button>
            </li>
          }
          @if (!mtr().lines.length) {
            <li class="px-4 py-6 text-center text-sm text-muted">{{ t('mtr.issues.noLines') }}</li>
          }
        </ul>

        <div class="flex items-center justify-between border-t border-themed px-4 py-3 text-sm">
          <span class="text-muted">{{ t('mtr.totalKg') }}</span>
          <span class="font-semibold text-heading">{{ totalKgText() }}</span>
        </div>
      </div>

      <!-- ---- Recusa explicada ---- -->
      @if (!validation().ok) {
        <div class="rounded-xl border border-error-200 bg-error-50/70 p-4 dark:border-error-500/30 dark:bg-error-500/10">
          <p class="flex items-center gap-2 text-sm font-semibold text-error-700 dark:text-error-400">
            <app-icon name="alert-triangle" [size]="16" [strokeWidth]="2.2" />
            {{ t('mtr.refusedTitle') }}
            <span class="font-normal text-muted">
              · {{ t(pl('common.reasonsCount', validation().missing.length), { count: validation().missing.length }) }}
            </span>
          </p>
          <p class="mt-1 text-xs text-muted">{{ t('mtr.refusedText') }}</p>
          <ul class="mt-3 space-y-1.5">
            @for (issue of validation().missing; track $index) {
              <li class="flex gap-2 text-sm text-body">
                <app-icon name="x" [size]="15" class="mt-0.5 shrink-0 text-error-500" [strokeWidth]="2.4" />
                <span>{{ t(issue.key, issue.params ?? {}) }}</span>
              </li>
            }
          </ul>
        </div>
      }

      <div class="flex flex-wrap items-center gap-3">
        <button
          type="button"
          (click)="issue.emit()"
          [disabled]="!validation().ok"
          class="focus-ring inline-flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <app-icon name="file-text" [size]="16" />
          {{ t('mtr.issue') }}
        </button>
        @if (validation().ok) {
          <span class="inline-flex items-center gap-1.5 text-sm text-success-600 dark:text-success-500">
            <app-icon name="check-circle" [size]="15" [strokeWidth]="2.2" />
            {{ t('settings.licenses.valid') }}
          </span>
        }
      </div>
    </div>
  `,
})
export class MtrFormComponent {
  readonly mtr = input.required<Mtr>();
  readonly generators = input<Generator[]>([]);
  readonly transporters = input<Transporter[]>([]);
  readonly destinations = input<Destination[]>([]);
  readonly materials = input<Material[]>([]);
  readonly lang = input('pt-BR');

  readonly change = output<Partial<Mtr>>();
  readonly issue = output<void>();

  protected readonly pl = usePlural();
  protected readonly selectClass =
    'focus-ring w-full rounded-lg border border-themed bg-transparent px-3 py-2.5 text-sm text-body';

  protected readonly validation = computed(() =>
    mtrValidate(this.mtr(), {
      generators: this.generators(),
      transporters: this.transporters(),
      destinations: this.destinations(),
      materials: this.materials(),
    })
  );

  protected readonly destination = computed(() =>
    this.destinations().find((d) => d.id === this.mtr().destinationId)
  );

  protected readonly licenseUntilText = computed(() => {
    const dest = this.destination();
    return dest ? formatDate(dest.licenseUntil, this.lang()) : '';
  });

  protected readonly totalKgText = computed(() => formatKg(mtrTotalKg(this.mtr()), this.lang()));

  protected readonly lineRows = computed<LineRow[]>(() => {
    const destination = this.destination();
    const materials = this.materials();
    return this.mtr().lines.map((line, index) => {
      const material = materials.find((m) => m.id === line.materialId);
      return {
        index,
        line,
        wasteClass: material?.wasteClass ?? line.wasteClass,
        notLicensed: destination ? !destination.licensedClasses.includes(line.wasteClass) : false,
      };
    });
  });

  protected setLine(index: number, patch: Partial<MtrLine>) {
    const materials = this.materials();
    const lines = this.mtr().lines.map((line, i) => {
      if (i !== index) return line;
      const merged = { ...line, ...patch };
      if (patch.materialId !== undefined) {
        // A classe acompanha o material: é ela que a licença confere.
        const material = materials.find((m) => m.id === patch.materialId);
        if (material) merged.wasteClass = material.wasteClass;
      }
      return merged;
    });
    this.change.emit({ lines });
  }

  protected addLine() {
    const materials = this.materials();
    const material = materials.find((m) => m.accepted) ?? materials[0];
    this.change.emit({
      lines: [
        ...this.mtr().lines,
        { materialId: material?.id ?? 0, kg: 0, wasteClass: material?.wasteClass ?? 'II-B' },
      ],
    });
  }

  protected removeLine(index: number) {
    this.change.emit({ lines: this.mtr().lines.filter((_, i) => i !== index) });
  }
}
