import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import { wsImage, TESTIMONIALS } from '@app/core/data/mock';
import { generatorsByKind, impactStats, materialsSorted } from '@app/core/data/query';
import { formatCompact, formatNumber, formatPercent, formatTons } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { AvatarComponent } from '@app/components/ui/avatar.component';
import { MaterialCardComponent } from '@app/components/ws/material-card.component';
import type { GeneratorKind } from '@app/core/data/types';

/** Os quatro passos do fluxo — o texto vem do i18n, aqui fica só o ícone. */
const STEPS = [
  { key: 's1', icon: 'search', index: '01' },
  { key: 's2', icon: 'truck', index: '02' },
  { key: 's3', icon: 'calculator', index: '03' },
  { key: 's4', icon: 'file-text', index: '04' },
];

/** Tipos de gerador na ordem do contrato — a contagem sai dos dados. */
const KINDS: { kind: GeneratorKind; icon: string }[] = [
  { kind: 'condominio', icon: 'home' },
  { kind: 'escola', icon: 'award' },
  { kind: 'industria', icon: 'wrench' },
  { kind: 'comercio', icon: 'store' },
  { kind: 'evento', icon: 'calendar' },
];

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [RouterLink, TranslocoModule, IconComponent, AvatarComponent, MaterialCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <!-- ---- Capa ---- -->
      <section class="relative isolate overflow-hidden border-b border-themed">
        <div class="absolute inset-0">
          <img [src]="heroImage" alt="" class="h-full w-full object-cover" />
          <div class="absolute inset-0 bg-gray-900/80"></div>
        </div>

        <div class="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div class="grid items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
            <div class="min-w-0">
              <p
                class="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/90 backdrop-blur"
              >
                <app-icon name="refresh-cw" [size]="13" />
                {{ t('home.hero.eyebrow') }}
              </p>

              <h1 class="mt-5 text-3xl font-bold text-white sm:text-title-md lg:text-title-lg">
                {{ t('home.hero.title') }}
              </h1>
              <p class="mt-5 max-w-2xl text-base leading-relaxed text-white/80">{{ t('home.hero.subtitle') }}</p>

              <div class="mt-8 flex flex-wrap items-center gap-3">
                <a
                  routerLink="/agendar"
                  class="focus-ring inline-flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600"
                >
                  <app-icon name="truck" [size]="16" />
                  {{ t('home.hero.cta') }}
                </a>
                <a
                  routerLink="/materiais"
                  class="focus-ring inline-flex h-11 items-center gap-2 rounded-lg border border-white/30 px-5 text-sm font-medium text-white transition hover:bg-white/10"
                >
                  {{ t('home.hero.secondary') }}
                </a>
              </div>

              <p class="mt-6 inline-flex items-center gap-2 text-xs text-white/60">
                <app-icon name="shield-check" [size]="14" />
                {{ t('home.hero.badge') }}
              </p>
            </div>

            <!-- Cartão com os números do período — todos derivados das pesagens. -->
            <div class="min-w-0 rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur">
              <p class="text-xs uppercase tracking-wider text-white/60">{{ t('home.stats.title') }}</p>

              <p class="mt-4 text-title-md font-bold leading-none text-white">{{ rateText() }}</p>
              <p class="mt-2 text-sm text-white/70">{{ t('home.stats.rate') }}</p>

              <dl class="mt-6 space-y-3 text-sm">
                <div class="flex items-center justify-between gap-3 border-t border-white/15 pt-3">
                  <dt class="text-white/60">{{ t('home.stats.diverted') }}</dt>
                  <dd class="font-medium text-white">{{ divertedText() }}</dd>
                </div>
                <div class="flex items-center justify-between gap-3 border-t border-white/15 pt-3">
                  <dt class="text-white/60">{{ t('home.stats.clients') }}</dt>
                  <dd class="font-medium text-white">
                    {{ t(pl('common.clientsCount', stats().clients), { count: stats().clients }) }}
                  </dd>
                </div>
              </dl>

              <a
                routerLink="/transparencia"
                class="focus-ring mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-white/90 transition hover:text-white"
              >
                {{ t('nav.transparency') }}
                <app-icon name="arrow-right" [size]="15" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <!-- ---- Faixa de impacto ---- -->
      <section class="border-b border-themed" style="background-color: var(--tx-card-bg)">
        <div class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <h2 class="text-title-sm font-bold text-heading">{{ t('home.stats.title') }}</h2>

          <dl class="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            @for (item of statBand(); track item.key) {
              <div class="rounded-2xl border border-themed p-5">
                <span
                  class="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-500 dark:bg-brand-500/15"
                >
                  <app-icon [name]="item.icon" [size]="18" />
                </span>
                <dd class="mt-4 text-2xl font-bold text-heading">{{ item.value }}</dd>
                <dt class="mt-1 text-sm text-muted">{{ t('home.stats.' + item.key) }}</dt>
              </div>
            }
          </dl>

          <p class="mt-6 inline-flex items-start gap-2 text-xs text-muted">
            <app-icon name="info" [size]="14" class="mt-0.5" />
            {{ t('home.stats.note') }}
          </p>
        </div>
      </section>

      <!-- ---- Como funciona ---- -->
      <section class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div class="max-w-2xl">
          <h2 class="text-title-sm font-bold text-heading">{{ t('home.how.title') }}</h2>
          <p class="mt-2 text-base text-muted">{{ t('home.how.subtitle') }}</p>
        </div>

        <ol class="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          @for (step of steps; track step.key) {
            <li class="surface-card rounded-2xl border p-6">
              <div class="flex items-center justify-between">
                <span
                  class="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-500 dark:bg-brand-500/15"
                >
                  <app-icon [name]="step.icon" [size]="20" />
                </span>
                <span class="text-2xl font-bold text-brand-500/25">{{ step.index }}</span>
              </div>
              <h3 class="mt-4 font-semibold text-heading">{{ t('home.how.' + step.key + '.title') }}</h3>
              <p class="mt-2 text-sm leading-relaxed text-muted">{{ t('home.how.' + step.key + '.text') }}</p>
            </li>
          }
        </ol>
      </section>

      <!-- ---- Quem atendemos ---- -->
      <section class="border-y border-themed" style="background-color: var(--tx-card-bg)">
        <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div class="max-w-2xl">
            <h2 class="text-title-sm font-bold text-heading">{{ t('home.kinds.title') }}</h2>
            <p class="mt-2 text-base text-muted">{{ t('home.kinds.subtitle') }}</p>
          </div>

          <div class="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            @for (row of kindRows(); track row.kind) {
              <article class="group overflow-hidden rounded-2xl border border-themed">
                <div class="relative h-32 overflow-hidden">
                  <img
                    [src]="row.image"
                    alt=""
                    loading="lazy"
                    class="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <span class="absolute inset-0 bg-gray-900/35"></span>
                  <span class="absolute bottom-3 left-3 inline-flex items-center gap-2 text-sm font-semibold text-white">
                    <app-icon [name]="row.icon" [size]="16" />
                    {{ t('kind.' + row.kind) }}
                  </span>
                </div>
                <div class="p-5">
                  <p class="text-sm leading-relaxed text-muted">{{ t('home.kinds.' + row.kind) }}</p>
                  <p class="mt-4 text-xs font-medium text-brand-600 dark:text-brand-400">
                    {{ t(pl('common.clientsCount', row.count), { count: row.count }) }}
                  </p>
                </div>
              </article>
            }
          </div>
        </div>
      </section>

      <!-- ---- Materiais em destaque ---- -->
      <section class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div class="max-w-2xl">
            <h2 class="text-title-sm font-bold text-heading">{{ t('home.materials.title') }}</h2>
            <p class="mt-2 text-base text-muted">{{ t('home.materials.subtitle') }}</p>
          </div>
          <a
            routerLink="/materiais"
            class="focus-ring inline-flex h-10 items-center gap-1.5 rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:border-brand-400 hover:text-brand-600"
          >
            {{ t('home.materials.cta') }}
            <app-icon name="arrow-right" [size]="15" />
          </a>
        </div>

        <div class="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          @for (material of featuredMaterials(); track material.id) {
            <ws-material-card [material]="material" [lang]="lang()" [compact]="true" />
          }
        </div>

        <p class="mt-6 text-xs text-muted">{{ t('materials.priceNote') }}</p>
      </section>

      <!-- ---- Depoimentos ---- -->
      <section class="border-y border-themed" style="background-color: var(--tx-card-bg)">
        <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div class="max-w-2xl">
            <h2 class="text-title-sm font-bold text-heading">{{ t('home.testimonials.title') }}</h2>
            <p class="mt-2 text-base text-muted">{{ t('home.testimonials.subtitle') }}</p>
          </div>

          <div class="mt-10 grid gap-5 lg:grid-cols-3">
            @for (tm of testimonials; track tm.id) {
              <figure class="flex flex-col rounded-2xl border border-themed p-6">
                <app-icon name="message-circle" [size]="20" class="text-brand-500" />
                <blockquote class="mt-4 flex-1 text-sm leading-relaxed text-body">“{{ tm.quote }}”</blockquote>
                <figcaption class="mt-6 flex items-center gap-3 border-t border-themed pt-5">
                  <app-avatar [src]="tm.avatar" [name]="tm.name" size="md" />
                  <span class="min-w-0">
                    <span class="block truncate text-sm font-semibold text-heading">{{ tm.name }}</span>
                    <span class="block truncate text-xs text-muted">{{ tm.role }}</span>
                  </span>
                </figcaption>
              </figure>
            }
          </div>
        </div>
      </section>

      <!-- ---- Chamada final ---- -->
      <section class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div class="overflow-hidden rounded-3xl bg-brand-500 px-6 py-12 text-center sm:px-12">
          <h2 class="mx-auto max-w-3xl text-2xl font-bold text-white sm:text-title-sm">{{ t('home.cta.title') }}</h2>
          <p class="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-white/80">{{ t('home.cta.text') }}</p>
          <a
            routerLink="/agendar"
            class="focus-ring mt-8 inline-flex h-11 items-center gap-2 rounded-lg bg-white px-6 text-sm font-semibold text-brand-600 transition hover:bg-brand-50"
          >
            <app-icon name="truck" [size]="16" />
            {{ t('home.cta.button') }}
          </a>
        </div>
      </section>
    </div>
  `,
})
export class HomePageComponent {
  private waste = inject(WasteService);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);
  protected readonly steps = STEPS;
  protected readonly heroImage = wsImage('hero-coleta-seletiva', 1600, 900);
  protected readonly testimonials = TESTIMONIALS.map((tm) => ({ ...tm, avatar: wsImage(tm.avatarSeed, 120, 120) }));

  // "Agora" é lido UMA vez e desce para todas as derivações — nada de Date.now()
  // espalhado pela árvore, senão dois números da mesma tela discordam.
  protected readonly stats = computed(() =>
    impactStats(this.waste.ctx(), this.waste.generators(), this.waste.seededAt())
  );

  protected readonly rateText = computed(() => formatPercent(this.stats().rate, this.lang()));
  protected readonly divertedText = computed(() => formatTons(this.stats().divertedKg, this.lang()));

  protected readonly statBand = computed(() => {
    const stats = this.stats();
    const lang = this.lang();
    return [
      { key: 'diverted', icon: 'refresh-cw', value: formatTons(stats.divertedKg, lang) },
      { key: 'total', icon: 'package', value: formatTons(stats.totalKg, lang) },
      { key: 'rate', icon: 'trending-up', value: formatPercent(stats.rate, lang) },
      { key: 'co2', icon: 'sparkles', value: `${formatCompact(stats.co2Kg, lang)} kg` },
      { key: 'clients', icon: 'users', value: formatNumber(stats.clients, lang) },
    ];
  });

  protected readonly kindRows = computed(() => {
    const byKind = generatorsByKind(this.waste.generators());
    return KINDS.map(({ kind, icon }) => ({
      kind,
      icon,
      count: byKind.get(kind)?.length ?? 0,
      image: wsImage(`gerador-${kind}`, 480, 320),
    }));
  });

  protected readonly featuredMaterials = computed(() =>
    materialsSorted(this.waste.materials())
      .filter((m) => m.accepted)
      .slice(0, 4)
  );

  constructor() {
    usePageTitle();
  }
}
