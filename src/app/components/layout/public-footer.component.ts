import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { WasteService } from '@app/core/services/waste.service';
import { materialsSorted } from '@app/core/data/query';
import { IconComponent } from '@app/components/ui/icon-base.component';

@Component({
  selector: 'app-public-footer',
  standalone: true,
  imports: [RouterLink, TranslocoModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="surface-card border-t border-themed" *transloco="let t">
      <div class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div class="flex flex-col items-start justify-between gap-8 lg:flex-row">
          <div class="max-w-sm">
            <a routerLink="/" class="flex items-center gap-2.5">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white">
                <app-icon name="refresh-cw" [size]="18" />
              </span>
              <span class="text-lg font-bold text-heading">{{ t('brand') }}</span>
            </a>
            <p class="mt-4 text-sm text-muted">{{ t('footer.tagline') }}</p>
          </div>

          <div class="flex flex-wrap gap-x-10 gap-y-2 text-sm">
            <a routerLink="/materiais" class="text-muted transition hover:text-brand-600">{{ t('nav.materials') }}</a>
            @for (material of topMaterials(); track material.id) {
              <a
                routerLink="/materiais"
                [queryParams]="{ material: material.slug }"
                class="text-muted transition hover:text-brand-600"
              >
                {{ material.name }}
              </a>
            }
            <a routerLink="/servicos" class="text-muted transition hover:text-brand-600">{{ t('nav.services') }}</a>
            <a routerLink="/transparencia" class="text-muted transition hover:text-brand-600">
              {{ t('nav.transparency') }}
            </a>
          </div>
        </div>

        <div class="mt-10 flex flex-col items-center justify-between gap-4 border-t border-themed pt-6 sm:flex-row">
          <p class="text-xs text-muted">© {{ year() }} {{ t('brand') }}. {{ t('footer.rights') }}</p>
          <div class="flex flex-wrap items-center justify-center gap-4 text-xs text-muted">
            <a routerLink="/servicos" class="hover:text-brand-500">{{ t('footer.notice') }}</a>
            <a href="#" class="hover:text-brand-500">{{ t('footer.privacy') }}</a>
            <a href="#" class="hover:text-brand-500">{{ t('footer.terms') }}</a>
          </div>
        </div>
      </div>
    </footer>
  `,
})
export class PublicFooterComponent {
  private waste = inject(WasteService);

  protected readonly topMaterials = computed(() =>
    materialsSorted(this.waste.materials())
      .filter((m) => m.accepted)
      .slice(0, 4)
  );

  protected readonly year = computed(() => new Date(this.waste.seededAt()).getFullYear());
}
