import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { usePageTitle } from '@app/core/page-title';
import { AuthService } from '@app/core/services/auth.service';
import { UiService } from '@app/core/services/ui.service';
import { WasteService } from '@app/core/services/waste.service';
import { expiringLicenses } from '@app/core/data/query';
import { COMPANY } from '@app/core/data/mock';
import { formatDate } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { LANGUAGES } from '@app/core/transloco-loader';
import { PageHeaderComponent } from '@app/components/app/page-header.component';
import { TabsComponent, type TabItem } from '@app/components/ui/tabs.component';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { SwitchToggleComponent } from '@app/components/ui/switch-toggle.component';
import { BadgeComponent } from '@app/components/ui/badge.component';
import { ClassBadgeComponent } from '@app/components/ws/class-badge.component';
import type { Crumb } from '@app/components/ui/breadcrumb.component';
import type { Destination, Transporter } from '@app/core/data/types';

/** Mesma janela de aviso que `expiringLicenses` usa por padrão. */
const LICENSE_WINDOW_DAYS = 60;

type LicenseState = 'valid' | 'expiring' | 'expired';

const LICENSE_COLOR: Record<LicenseState, 'success' | 'warning' | 'error'> = {
  valid: 'success',
  expiring: 'warning',
  expired: 'error',
};

/**
 * Situação da licença a partir de duas datas já resolvidas pela tela — o
 * "hoje" e o limite da janela de aviso entram prontos para que a linha não
 * chame o relógio de novo a cada render.
 */
function licenseState(until: string, today: string, limit: string): LicenseState {
  if (until < today) return 'expired';
  if (until <= limit) return 'expiring';
  return 'valid';
}

interface DestinationRow {
  destination: Destination;
  state: LicenseState;
  color: 'success' | 'warning' | 'error';
  untilText: string;
  alerting: boolean;
}

interface TransporterRow {
  transporter: Transporter;
  state: LicenseState;
  color: 'success' | 'warning' | 'error';
  untilText: string;
}

@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoModule,
    PageHeaderComponent,
    TabsComponent,
    IconComponent,
    SwitchToggleComponent,
    BadgeComponent,
    ClassBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <app-page-header [title]="t('settings.title')" [subtitle]="t('settings.subtitle')" [crumbs]="crumbs()" />

      <div class="surface-card rounded-2xl border p-5">
        <app-tabs [tabs]="tabs()" [value]="tab()" (onChange)="tab.set($event)">
          <!-- ---- Perfil ---- -->
          @if (tab() === 0) {
            <div class="max-w-2xl space-y-5">
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label [class]="labelClass">{{ t('settings.profile.name') }}</label>
                  <input
                    name="p-name"
                    [ngModel]="profile().name"
                    (ngModelChange)="setProfile({ name: $event })"
                    [class]="control"
                  />
                </div>
                <div>
                  <label [class]="labelClass">{{ t('settings.profile.email') }}</label>
                  <input
                    name="p-email"
                    type="email"
                    [ngModel]="profile().email"
                    (ngModelChange)="setProfile({ email: $event })"
                    [class]="control"
                  />
                </div>
                <div>
                  <label [class]="labelClass">{{ t('settings.profile.role') }}</label>
                  <input
                    name="p-role"
                    [ngModel]="profile().role"
                    (ngModelChange)="setProfile({ role: $event })"
                    [class]="control"
                  />
                </div>
                <div>
                  <label [class]="labelClass">{{ t('settings.profile.phone') }}</label>
                  <input
                    name="p-phone"
                    [ngModel]="profile().phone"
                    (ngModelChange)="setProfile({ phone: $event })"
                    [class]="control"
                  />
                </div>
                <div class="sm:col-span-2">
                  <label [class]="labelClass">{{ t('settings.profile.registration') }}</label>
                  <input
                    name="p-registration"
                    [ngModel]="profile().registration"
                    (ngModelChange)="setProfile({ registration: $event })"
                    [class]="control"
                  />
                </div>
              </div>

              <button
                type="button"
                (click)="saveProfile()"
                class="focus-ring h-11 rounded-lg bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600"
              >
                {{ t('common.save') }}
              </button>
            </div>
          }

          <!-- ---- Empresa ---- -->
          @if (tab() === 1) {
            <div class="max-w-2xl space-y-5">
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label [class]="labelClass">{{ t('settings.company.name') }}</label>
                  <input
                    name="co-name"
                    [ngModel]="company().name"
                    (ngModelChange)="setCompany({ name: $event })"
                    [class]="control"
                  />
                </div>
                <div>
                  <label [class]="labelClass">{{ t('settings.company.document') }}</label>
                  <input
                    name="co-cnpj"
                    [ngModel]="company().cnpj"
                    (ngModelChange)="setCompany({ cnpj: $event })"
                    [class]="control"
                  />
                </div>
                <div class="sm:col-span-2">
                  <label [class]="labelClass">{{ t('settings.company.address') }}</label>
                  <input
                    name="co-address"
                    [ngModel]="company().address"
                    (ngModelChange)="setCompany({ address: $event })"
                    [class]="control"
                  />
                </div>
                <div>
                  <label [class]="labelClass">{{ t('settings.company.city') }}</label>
                  <input
                    name="co-city"
                    [ngModel]="company().city"
                    (ngModelChange)="setCompany({ city: $event })"
                    [class]="control"
                  />
                </div>
                <div>
                  <label [class]="labelClass">{{ t('settings.company.site') }}</label>
                  <input
                    name="co-site"
                    [ngModel]="company().site"
                    (ngModelChange)="setCompany({ site: $event })"
                    [class]="control"
                  />
                </div>
                <div class="sm:col-span-2">
                  <label [class]="labelClass">{{ t('settings.company.tolerance') }}</label>
                  <input
                    name="co-tolerance"
                    type="number"
                    [ngModel]="company().tolerance"
                    (ngModelChange)="setCompany({ tolerance: +$event })"
                    [class]="control"
                  />
                  <p class="mt-1 text-xs text-muted">{{ t('settings.company.toleranceHint') }}</p>
                </div>
              </div>

              <button
                type="button"
                (click)="saveCompany()"
                class="focus-ring h-11 rounded-lg bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600"
              >
                {{ t('common.save') }}
              </button>
            </div>
          }

          <!-- ---- Licenças ---- -->
          @if (tab() === 2) {
            <div class="space-y-8">
              <p
                class="flex items-start gap-2 rounded-xl bg-warning-50 p-4 text-sm text-body dark:bg-warning-500/10"
              >
                <app-icon name="alert-triangle" [size]="16" class="mt-0.5 shrink-0 text-warning-500" />
                {{ t('settings.licenses.note') }}
              </p>

              <section>
                <h2 class="text-base font-semibold text-heading">{{ t('settings.licenses.destinations') }}</h2>
                <div class="mt-3 overflow-x-auto">
                  <table class="w-full min-w-[720px] text-sm">
                    <thead>
                      <tr class="border-b border-themed">
                        <th [class]="th">{{ t('settings.licenses.columns.name') }}</th>
                        <th [class]="th">{{ t('settings.licenses.columns.kind') }}</th>
                        <th [class]="th">{{ t('settings.licenses.columns.classes') }}</th>
                        <th [class]="th">{{ t('settings.licenses.columns.until') }}</th>
                        <th [class]="th">{{ t('settings.licenses.columns.status') }}</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-themed">
                      @for (row of destinationRows(); track row.destination.id) {
                        <tr [class]="row.alerting ? 'bg-warning-50/40 dark:bg-warning-500/5' : ''">
                          <td class="py-3 pr-4">
                            <p class="font-medium text-heading">{{ row.destination.name }}</p>
                            <p class="mt-0.5 text-xs text-muted">{{ row.destination.cnpj }}</p>
                          </td>
                          <td class="py-3 pr-4 text-muted">{{ t('destinationKind.' + row.destination.kind) }}</td>
                          <td class="py-3 pr-4">
                            <span class="flex flex-wrap gap-1">
                              @for (wasteClass of row.destination.licensedClasses; track wasteClass) {
                                <ws-class-badge [wasteClass]="wasteClass" size="sm" />
                              }
                            </span>
                          </td>
                          <td class="py-3 pr-4 tabular-nums text-body">{{ row.untilText }}</td>
                          <td class="py-3 pr-4">
                            <app-badge [color]="row.color" [dot]="true">
                              {{ t('settings.licenses.' + row.state) }}
                            </app-badge>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </section>

              <section>
                <h2 class="text-base font-semibold text-heading">{{ t('settings.licenses.transporters') }}</h2>
                <div class="mt-3 overflow-x-auto">
                  <table class="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr class="border-b border-themed">
                        <th [class]="th">{{ t('settings.licenses.columns.name') }}</th>
                        <th [class]="th">{{ t('settings.licenses.columns.number') }}</th>
                        <th [class]="th">{{ t('settings.licenses.columns.until') }}</th>
                        <th [class]="th">{{ t('settings.licenses.columns.status') }}</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-themed">
                      @for (row of transporterRows(); track row.transporter.id) {
                        <tr>
                          <td class="py-3 pr-4">
                            <p class="font-medium text-heading">{{ row.transporter.name }}</p>
                            <p class="mt-0.5 text-xs text-muted">{{ row.transporter.cnpj }}</p>
                          </td>
                          <td class="py-3 pr-4 text-body">{{ row.transporter.licenseNumber }}</td>
                          <td class="py-3 pr-4 tabular-nums text-body">{{ row.untilText }}</td>
                          <td class="py-3 pr-4">
                            <app-badge [color]="row.color" [dot]="true">
                              {{ t('settings.licenses.' + row.state) }}
                            </app-badge>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          }

          <!-- ---- Preferências ---- -->
          @if (tab() === 3) {
            <div class="max-w-2xl space-y-6">
              <div class="flex items-center justify-between gap-4 rounded-xl border border-themed p-4">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-heading">{{ t('settings.preferences.darkMode') }}</p>
                  <p class="mt-0.5 text-xs text-muted">{{ t('settings.preferences.darkModeHint') }}</p>
                </div>
                <app-switch-toggle [checked]="ui.darkMode()" (changed)="ui.setDarkMode($event)" />
              </div>

              <div class="flex items-center justify-between gap-4 rounded-xl border border-themed p-4">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-heading">{{ t('settings.preferences.emailAlerts') }}</p>
                </div>
                <app-switch-toggle [checked]="emailAlerts()" (changed)="emailAlerts.set($event)" />
              </div>

              <div>
                <label [class]="labelClass">{{ t('settings.preferences.language') }}</label>
                <div class="flex flex-wrap gap-2">
                  @for (language of languages; track language.code) {
                    <button
                      type="button"
                      (click)="changeLanguage(language.code)"
                      [class]="
                        'focus-ring flex h-11 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition ' +
                        (lang() === language.code
                          ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-400'
                          : 'border-themed text-body hover:border-brand-400')
                      "
                    >
                      <span aria-hidden="true">{{ language.flag }}</span>
                      {{ language.label }}
                    </button>
                  }
                </div>
              </div>

              <button
                type="button"
                (click)="ui.openCookieBanner()"
                class="focus-ring inline-flex h-11 items-center gap-2 rounded-lg border border-themed px-4 text-sm font-medium text-body transition hover:border-brand-400 hover:text-brand-600"
              >
                <app-icon name="cookie" [size]="16" />
                {{ t('settings.preferences.cookieBanner') }}
              </button>

              <div class="rounded-xl border border-dashed border-error-200 p-4 dark:border-error-500/30">
                <p class="flex items-center gap-2 text-sm font-semibold text-heading">
                  <app-icon name="refresh-cw" [size]="16" class="text-error-500" />
                  {{ t('settings.danger.title') }}
                </p>
                <p class="mt-1 text-xs text-muted">{{ t('settings.danger.text') }}</p>
                <button
                  type="button"
                  (click)="resetDemo()"
                  class="focus-ring mt-3 h-10 rounded-lg border border-error-200 px-4 text-sm font-medium text-error-600 transition hover:bg-error-50 dark:border-error-500/30 dark:text-error-500 dark:hover:bg-error-500/10"
                >
                  {{ t('settings.danger.button') }}
                </button>
              </div>
            </div>
          }
        </app-tabs>
      </div>
    </div>
  `,
})
export class SettingsPageComponent {
  private auth = inject(AuthService);
  protected ui = inject(UiService);
  private waste = inject(WasteService);
  private transloco = inject(TranslocoService);

  protected readonly lang = activeLang();
  protected readonly languages = LANGUAGES;

  protected readonly control =
    'h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body outline-none focus:border-brand-300 focus-ring';
  protected readonly labelClass = 'mb-1.5 block text-sm font-medium text-heading';
  protected readonly th = 'py-2 pr-4 text-left text-xs font-medium uppercase tracking-wide text-muted';

  protected readonly tab = signal(0);
  protected readonly emailAlerts = signal(true);

  protected readonly profile = signal({
    name: this.auth.user()?.name ?? '',
    email: this.auth.user()?.email ?? '',
    role: this.auth.user()?.role ?? '',
    registration: this.auth.user()?.registration ?? '',
    phone: this.auth.user()?.phone ?? '',
  });

  protected readonly company = signal({
    name: COMPANY.name,
    cnpj: COMPANY.cnpj,
    address: COMPANY.address,
    city: COMPANY.city,
    site: COMPANY.site,
    tolerance: COMPANY.tolerancePct,
  });

  protected readonly crumbs = computed<Crumb[]>(() => {
    this.lang();
    return [
      { label: this.transloco.translate('appNav.dashboard'), href: '/app' },
      { label: this.transloco.translate('settings.title') },
    ];
  });

  protected readonly tabs = computed<TabItem[]>(() => {
    this.lang();
    const t = (key: string) => this.transloco.translate(key);
    return [
      { label: t('settings.tabs.profile'), icon: 'user' },
      { label: t('settings.tabs.company'), icon: 'briefcase' },
      { label: t('settings.tabs.licenses'), icon: 'shield-check' },
      { label: t('settings.tabs.preferences'), icon: 'settings' },
    ];
  });

  // "Agora" da demonstração: uma única referência decide vencida × a vencer.
  private readonly dates = computed(() => {
    const seededAt = this.waste.seededAt();
    return {
      today: new Date(seededAt).toISOString().slice(0, 10),
      limit: new Date(seededAt + LICENSE_WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10),
    };
  });

  protected readonly destinationRows = computed<DestinationRow[]>(() => {
    const lang = this.lang();
    const { today, limit } = this.dates();
    /** Ids que a emissão do MTR já trava ou vai travar — mesma regra do manifesto. */
    const alerting = new Set(
      expiringLicenses(this.waste.destinations(), this.waste.seededAt(), LICENSE_WINDOW_DAYS).map((d) => d.id)
    );
    return this.waste.destinations().map((destination) => {
      const state = licenseState(destination.licenseUntil, today, limit);
      return {
        destination,
        state,
        color: LICENSE_COLOR[state],
        untilText: formatDate(destination.licenseUntil, lang),
        alerting: alerting.has(destination.id),
      };
    });
  });

  protected readonly transporterRows = computed<TransporterRow[]>(() => {
    const lang = this.lang();
    const { today, limit } = this.dates();
    return this.waste.transporters().map((transporter) => {
      const state = licenseState(transporter.licenseUntil, today, limit);
      return {
        transporter,
        state,
        color: LICENSE_COLOR[state],
        untilText: formatDate(transporter.licenseUntil, lang),
      };
    });
  });

  constructor() {
    usePageTitle('settings.title');
  }

  protected setProfile(patch: Partial<ReturnType<typeof this.profile>>) {
    this.profile.update((prev) => ({ ...prev, ...patch }));
  }

  protected setCompany(patch: Partial<ReturnType<typeof this.company>>) {
    this.company.update((prev) => ({ ...prev, ...patch }));
  }

  protected saveProfile() {
    this.auth.updateProfile(this.profile());
    this.ui.notifySuccess(this.transloco.translate('settings.saved'));
  }

  protected saveCompany() {
    this.ui.notifySuccess(this.transloco.translate('settings.saved'));
  }

  protected changeLanguage(code: string) {
    this.transloco.setActiveLang(code);
    try {
      localStorage.setItem('lang', code);
    } catch {}
  }

  protected resetDemo() {
    this.waste.reset();
    this.ui.notifySuccess(this.transloco.translate('settings.danger.done'));
  }
}
