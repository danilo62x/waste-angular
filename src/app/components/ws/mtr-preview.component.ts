import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { ClassBadgeComponent } from './class-badge.component';
import { StatusPillComponent } from './status-pill.component';
import { mtrTotalKg } from '@app/core/data/query';
import { formatDate, formatKg } from '@app/lib/format';
import type { Destination, Generator, Material, Mtr, MtrLine, Transporter } from '@app/core/data/types';

interface PreviewLine {
  line: MtrLine;
  name: string;
  kgText: string;
}

/** Prévia do manifesto — o papel que o motorista leva na cabine. */
@Component({
  selector: 'ws-mtr-preview',
  standalone: true,
  imports: [TranslocoModule, IconComponent, ClassBadgeComponent, StatusPillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="surface-card rounded-2xl border shadow-theme-sm" *transloco="let t">
      <div class="flex flex-wrap items-start justify-between gap-3 border-b border-themed px-5 py-4">
        <div>
          <p class="text-[11px] uppercase tracking-wider text-muted">{{ t('mtr.number') }}</p>
          <p class="font-mono text-lg font-bold text-heading">{{ mtr().number }}</p>
        </div>
        <div class="flex flex-col items-end gap-2">
          <ws-status-pill kind="mtr" [status]="mtr().status" size="sm" />
          <p class="text-xs text-muted">{{ t('mtr.issuedAt') }}: {{ issuedAtText() }}</p>
        </div>
      </div>

      <div class="grid gap-4 border-b border-themed px-5 py-4 sm:grid-cols-3">
        <div class="min-w-0">
          <p class="text-[11px] uppercase tracking-wider text-muted">{{ t('mtr.generator') }}</p>
          <p class="mt-1 truncate text-sm font-semibold text-heading">{{ generator()?.name ?? '—' }}</p>
          @if (generator()?.cnpj) {
            <p class="truncate text-xs text-muted">{{ generator()!.cnpj }}</p>
          }
          @if (generator()?.address?.city) {
            <p class="truncate text-xs text-muted">{{ generator()!.address.city }}</p>
          }
        </div>
        <div class="min-w-0">
          <p class="text-[11px] uppercase tracking-wider text-muted">{{ t('mtr.transporter') }}</p>
          <p class="mt-1 truncate text-sm font-semibold text-heading">{{ transporter()?.name ?? '—' }}</p>
          @if (transporter()?.cnpj) {
            <p class="truncate text-xs text-muted">{{ transporter()!.cnpj }}</p>
          }
          @if (transporter()?.licenseNumber) {
            <p class="truncate text-xs text-muted">{{ transporter()!.licenseNumber }}</p>
          }
        </div>
        <div class="min-w-0">
          <p class="text-[11px] uppercase tracking-wider text-muted">{{ t('mtr.destination') }}</p>
          <p class="mt-1 truncate text-sm font-semibold text-heading">{{ destination()?.name ?? '—' }}</p>
          @if (destination()?.cnpj) {
            <p class="truncate text-xs text-muted">{{ destination()!.cnpj }}</p>
          }
          @if (destination(); as dest) {
            <p class="truncate text-xs text-muted">
              {{ t('destinationKind.' + dest.kind) }} · {{ dest.city }}/{{ dest.uf }}
            </p>
          }
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead>
            <tr class="border-b border-themed text-xs text-muted">
              <th class="px-5 py-2.5 font-medium">{{ t('mtr.material') }}</th>
              <th class="px-5 py-2.5 font-medium">{{ t('mtr.class') }}</th>
              <th class="px-5 py-2.5 text-right font-medium">{{ t('mtr.kg') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of lines(); track $index) {
              <tr class="border-b border-themed last:border-0">
                <td class="px-5 py-2.5 text-body">{{ row.name }}</td>
                <td class="px-5 py-2.5"><ws-class-badge [wasteClass]="row.line.wasteClass" size="sm" /></td>
                <td class="px-5 py-2.5 text-right font-medium text-heading">{{ row.kgText }}</td>
              </tr>
            }
            @if (!mtr().lines.length) {
              <tr>
                <td colspan="3" class="px-5 py-6 text-center text-muted">{{ t('common.none') }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <div class="flex items-center justify-between border-t border-themed px-5 py-3">
        <span class="inline-flex items-center gap-1.5 text-xs text-muted">
          <app-icon name="shield-check" [size]="14" />
          {{ destination() ? t('mtr.licenseUntil') + ' ' + licenseUntilText() : t('mtr.previewHint') }}
        </span>
        <span class="text-sm font-bold text-heading">{{ totalKgText() }}</span>
      </div>
    </div>
  `,
})
export class MtrPreviewComponent {
  readonly mtr = input.required<Mtr>();
  readonly generator = input<Generator | undefined>(undefined);
  readonly transporter = input<Transporter | undefined>(undefined);
  readonly destination = input<Destination | undefined>(undefined);
  readonly materials = input<Material[]>([]);
  readonly lang = input('pt-BR');

  protected readonly issuedAtText = computed(() => formatDate(this.mtr().issuedAt.slice(0, 10), this.lang()));
  protected readonly totalKgText = computed(() => formatKg(mtrTotalKg(this.mtr()), this.lang()));
  protected readonly licenseUntilText = computed(() => {
    const dest = this.destination();
    return dest ? formatDate(dest.licenseUntil, this.lang()) : '';
  });

  protected readonly lines = computed<PreviewLine[]>(() => {
    const materials = this.materials();
    const lang = this.lang();
    return this.mtr().lines.map((line) => ({
      line,
      name: materials.find((m) => m.id === line.materialId)?.name ?? '—',
      kgText: formatKg(line.kg, lang),
    }));
  });
}
