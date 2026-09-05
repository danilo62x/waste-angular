import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { StreamPillComponent } from './stream-pill.component';
import { ClassBadgeComponent } from './class-badge.component';
import { wsImage } from '@app/core/data/mock';
import { formatCurrency } from '@app/lib/format';
import type { Material } from '@app/core/data/types';

/**
 * Cartão de material. O preço por tonelada aparece com o sinal invertido em
 * palavra: negativo = "pagamos ao gerador", porque o número sozinho confunde.
 */
@Component({
  selector: 'ws-material-card',
  standalone: true,
  imports: [RouterLink, TranslocoModule, IconComponent, StreamPillComponent, ClassBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      [class]="
        'surface-card group flex flex-col overflow-hidden rounded-2xl border transition hover:shadow-theme-md ' +
        (material().accepted ? '' : 'opacity-90')
      "
      *transloco="let t"
    >
      <div class="relative h-40 w-full overflow-hidden">
        <img
          [src]="image()"
          [alt]="material().name"
          loading="lazy"
          class="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <span class="absolute left-3 top-3">
          <ws-stream-pill [stream]="material().stream" size="sm" />
        </span>
        @if (!material().accepted) {
          <span
            class="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-gray-900/80 px-2.5 py-1 text-[11px] font-medium text-white"
          >
            <app-icon name="ban" [size]="12" [strokeWidth]="2.4" />
            {{ t('materials.notAccepted') }}
          </span>
        }
      </div>

      <div class="flex flex-1 flex-col p-5">
        <div class="flex items-start justify-between gap-3">
          <h3 class="text-base font-semibold text-heading">{{ material().name }}</h3>
          <ws-class-badge [wasteClass]="material().wasteClass" size="sm" />
        </div>

        @if (!compact()) {
          <p class="mt-3 text-xs uppercase tracking-wider text-muted">{{ t('materials.howToPrepare') }}</p>
          <p class="mt-1 text-sm text-body">{{ material().howToPrepare }}</p>

          <p class="mt-4 text-xs uppercase tracking-wider text-muted">{{ t('materials.destination') }}</p>
          <p class="mt-1 text-sm text-body">{{ material().destination }}</p>

          @if (!material().accepted && material().refusalReason) {
            <div
              class="mt-4 rounded-lg border border-warning-200 bg-warning-50/70 p-3 dark:border-warning-500/30 dark:bg-warning-500/10"
            >
              <p class="text-xs font-semibold text-warning-700 dark:text-warning-500">{{ t('materials.why') }}</p>
              <p class="mt-1 text-xs text-body">{{ material().refusalReason }}</p>
            </div>
          }
        }

        <div class="mt-auto flex items-end justify-between gap-3 pt-5">
          <div>
            <p class="text-xs text-muted">
              {{
                free() ? t('materials.priceZero') : credit() ? t('materials.priceCredit') : t('materials.priceDebit')
              }}
            </p>
            <p
              [class]="
                'text-lg font-bold ' +
                (credit() ? 'text-success-600 dark:text-success-500' : free() ? 'text-muted' : 'text-heading')
              "
            >
              {{ free() ? '—' : priceText() }}
              @if (!free()) {
                <span class="text-xs font-normal text-muted"> /t</span>
              }
            </p>
          </div>
          @if (material().accepted) {
            <a
              routerLink="/agendar"
              [queryParams]="{ material: material().slug }"
              class="focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg border border-themed px-3 text-xs font-medium text-body transition hover:border-brand-400 hover:text-brand-600"
            >
              <app-icon name="truck" [size]="14" />
              {{ t('nav.schedule') }}
            </a>
          }
        </div>
      </div>
    </article>
  `,
})
export class MaterialCardComponent {
  readonly material = input.required<Material>();
  readonly lang = input('pt-BR');
  /** Versão compacta usada na home. */
  readonly compact = input(false);

  protected readonly credit = computed(() => this.material().pricePerTon < 0);
  protected readonly free = computed(() => this.material().pricePerTon === 0);
  protected readonly image = computed(() => wsImage(this.material().imageSeed, 640, 400));
  protected readonly priceText = computed(() => formatCurrency(Math.abs(this.material().pricePerTon), this.lang()));
}
