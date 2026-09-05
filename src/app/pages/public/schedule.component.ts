import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { usePageTitle } from '@app/core/page-title';
import { WasteService } from '@app/core/services/waste.service';
import { UiService } from '@app/core/services/ui.service';
import { wsImage } from '@app/core/data/mock';
import { materialById, materialBySlug, materialsSorted } from '@app/core/data/query';
import { formatDayLabel, formatKg } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { StreamPillComponent } from '@app/components/ws/stream-pill.component';
import type { GeneratorKind } from '@app/core/data/types';

const KINDS: GeneratorKind[] = ['condominio', 'escola', 'industria', 'comercio', 'evento'];
const STEP_KEYS = ['one', 'two', 'three'];

interface FormState {
  company: string;
  kind: GeneratorKind;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  uf: string;
  estimatedKg: string;
  preferredDate: string;
  windowFrom: string;
  windowTo: string;
  note: string;
}

@Component({
  selector: 'app-schedule-page',
  standalone: true,
  imports: [RouterLink, FormsModule, TranslocoModule, IconComponent, StreamPillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t">
      <!-- ---- Faixa de topo ---- -->
      <section class="relative isolate">
        <div class="absolute inset-0">
          <img [src]="heroImage" alt="" class="h-full w-full object-cover" loading="lazy" />
          <div class="absolute inset-0 bg-gray-900/70"></div>
        </div>
        <div class="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <h1 class="text-title-sm font-bold text-white">{{ t('schedule.title') }}</h1>
          <p class="mt-2 max-w-2xl text-base text-white/80">{{ t('schedule.subtitle') }}</p>
        </div>
      </section>

      <div class="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        @if (sentCode(); as code) {
          <!-- ---- Protocolo gerado ---- -->
          <div class="surface-card mx-auto max-w-xl rounded-2xl border p-8 text-center shadow-theme-sm">
            <span
              class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-50 text-success-600 dark:bg-success-500/15"
            >
              <app-icon name="check-circle" [size]="28" />
            </span>
            <h2 class="mt-4 text-xl font-bold text-heading">{{ t('schedule.success') }}</h2>
            <p class="mt-2 text-sm leading-relaxed text-muted">{{ t('schedule.successDesc', { code: code }) }}</p>
            <dl class="mt-6 divide-y divide-themed rounded-xl border border-themed px-4 text-left">
              <div class="flex items-start justify-between gap-3 py-2">
                <dt class="shrink-0 text-xs text-muted">{{ t('schedule.step1.company') }}</dt>
                <dd class="min-w-0 text-right text-sm font-medium text-heading">{{ form().company }}</dd>
              </div>
              <div class="flex items-start justify-between gap-3 py-2">
                <dt class="shrink-0 text-xs text-muted">
                  {{ t(pl('common.materialsCount', chosen().length), { count: chosen().length }) }}
                </dt>
                <dd class="min-w-0 text-right text-sm font-medium text-heading">{{ chosenNames() || '—' }}</dd>
              </div>
              <div class="flex items-start justify-between gap-3 py-2">
                <dt class="shrink-0 text-xs text-muted">{{ t('schedule.step3.date') }}</dt>
                <dd class="min-w-0 text-right text-sm font-medium text-heading">
                  {{ dateText() }} · {{ form().windowFrom }}–{{ form().windowTo }}
                </dd>
              </div>
              <div class="flex items-start justify-between gap-3 py-2">
                <dt class="shrink-0 text-xs text-muted">{{ t('schedule.step2.estimatedKg') }}</dt>
                <dd class="min-w-0 text-right text-sm font-medium text-heading">{{ estimatedText() }}</dd>
              </div>
            </dl>
            <div class="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                (click)="restart()"
                class="focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600"
              >
                <app-icon name="refresh-cw" [size]="16" />
                {{ t('schedule.newRequest') }}
              </button>
              <a
                routerLink="/materiais"
                class="focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-themed px-5 text-sm font-medium text-body transition hover:border-brand-300"
              >
                <app-icon name="list" [size]="16" />
                {{ t('schedule.seeMaterials') }}
              </a>
            </div>
          </div>
        } @else {
          <!-- ---- Barra de progresso ---- -->
          <div class="surface-card rounded-2xl border p-5 shadow-theme-sm">
            <ol class="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
              @for (key of stepKeys; track key; let i = $index) {
                <li class="flex min-w-0 flex-1 items-center gap-3">
                  <button
                    type="button"
                    (click)="goToStep(i)"
                    [disabled]="i >= step()"
                    [class]="
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition ' +
                      (i === step()
                        ? 'bg-brand-500 text-white'
                        : i < step()
                          ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400'
                          : 'border border-themed text-muted')
                    "
                  >
                    @if (i < step()) {
                      <app-icon name="check-circle" [size]="16" />
                    } @else {
                      {{ i + 1 }}
                    }
                  </button>
                  <span
                    [class]="
                      'min-w-0 truncate text-sm ' + (i === step() ? 'font-semibold text-heading' : 'text-muted')
                    "
                  >
                    {{ t('schedule.steps.' + key) }}
                  </span>
                </li>
              }
            </ol>
            <div class="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
              <div class="h-full rounded-full bg-brand-500 transition-all" [style.width.%]="progress()"></div>
            </div>
          </div>

          @if (error()) {
            <p
              class="mt-4 flex items-center gap-2 rounded-xl bg-error-50 px-4 py-3 text-sm text-error-600 dark:bg-error-500/15 dark:text-error-500"
            >
              <app-icon name="alert-triangle" [size]="16" />
              {{ error() }}
            </p>
          }

          <form class="mt-6 grid gap-6 lg:grid-cols-3" (ngSubmit)="onSubmit()">
            <div class="surface-card rounded-2xl border p-6 shadow-theme-sm lg:col-span-2">
              <!-- ---- Etapa 1: quem gera ---- -->
              @if (step() === 0) {
                <div>
                  <h2 class="text-lg font-semibold text-heading">{{ t('schedule.step1.title') }}</h2>
                  <div class="mt-5 grid gap-4 sm:grid-cols-2">
                    <div class="sm:col-span-2">
                      <label for="company" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('schedule.step1.company') }}
                      </label>
                      <input
                        id="company"
                        name="company"
                        [ngModel]="form().company"
                        (ngModelChange)="set('company', $event)"
                        [class]="control"
                      />
                    </div>
                    <div>
                      <label for="kind" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('schedule.step1.kind') }}
                      </label>
                      <select
                        id="kind"
                        name="kind"
                        [ngModel]="form().kind"
                        (ngModelChange)="set('kind', $event)"
                        [class]="control"
                      >
                        @for (k of kinds; track k) {
                          <option [value]="k">{{ t('kind.' + k) }}</option>
                        }
                      </select>
                    </div>
                    <div>
                      <label for="contact" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('schedule.step1.contact') }}
                      </label>
                      <input
                        id="contact"
                        name="contact"
                        [ngModel]="form().contactName"
                        (ngModelChange)="set('contactName', $event)"
                        [class]="control"
                      />
                    </div>
                    <div>
                      <label for="email" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('schedule.step1.email') }}
                      </label>
                      <input
                        id="email"
                        name="email"
                        type="email"
                        [ngModel]="form().email"
                        (ngModelChange)="set('email', $event)"
                        [class]="control"
                      />
                    </div>
                    <div>
                      <label for="phone" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('schedule.step1.phone') }}
                      </label>
                      <input
                        id="phone"
                        name="phone"
                        type="tel"
                        [ngModel]="form().phone"
                        (ngModelChange)="set('phone', $event)"
                        [class]="control"
                      />
                    </div>
                    <div>
                      <label for="city" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('schedule.step1.city') }}
                      </label>
                      <input
                        id="city"
                        name="city"
                        [ngModel]="form().city"
                        (ngModelChange)="set('city', $event)"
                        [class]="control"
                      />
                    </div>
                    <div>
                      <label for="uf" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('schedule.step1.uf') }}
                      </label>
                      <input
                        id="uf"
                        name="uf"
                        maxlength="2"
                        [ngModel]="form().uf"
                        (ngModelChange)="set('uf', $event.toUpperCase())"
                        [class]="control + ' uppercase'"
                      />
                    </div>
                  </div>
                </div>
              }

              <!-- ---- Etapa 2: o que sai ---- -->
              @if (step() === 1) {
                <div>
                  <h2 class="text-lg font-semibold text-heading">{{ t('schedule.step2.title') }}</h2>
                  <p class="mt-1 text-sm text-muted">{{ t('schedule.step2.materialsHint') }}</p>

                  <fieldset class="mt-5">
                    <legend class="mb-2 text-sm font-medium text-heading">{{ t('schedule.step2.materials') }}</legend>
                    <div class="grid gap-2 sm:grid-cols-2">
                      @for (material of accepted(); track material.id) {
                        <label
                          [class]="
                            'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ' +
                            (materialIds().includes(material.id)
                              ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10'
                              : 'border-themed hover:border-brand-300')
                          "
                        >
                          <input
                            type="checkbox"
                            [checked]="materialIds().includes(material.id)"
                            (change)="toggleMaterial(material.id)"
                            class="mt-0.5 h-4 w-4 rounded border-themed accent-brand-500"
                          />
                          <span class="min-w-0">
                            <span class="block truncate text-sm font-medium text-heading">{{ material.name }}</span>
                            <span class="mt-1.5 flex items-center gap-2">
                              <ws-stream-pill [stream]="material.stream" size="sm" />
                            </span>
                          </span>
                        </label>
                      }
                    </div>
                  </fieldset>

                  <div class="mt-5 max-w-xs">
                    <label for="estimatedKg" class="mb-1.5 block text-sm font-medium text-heading">
                      {{ t('schedule.step2.estimatedKg') }}
                    </label>
                    <input
                      id="estimatedKg"
                      name="estimatedKg"
                      type="number"
                      [min]="0"
                      [step]="10"
                      [ngModel]="form().estimatedKg"
                      (ngModelChange)="set('estimatedKg', $event)"
                      [class]="control"
                    />
                    <p class="mt-1.5 text-xs text-muted">{{ t('schedule.step2.estimatedHint') }}</p>
                  </div>
                </div>
              }

              <!-- ---- Etapa 3: janela de atendimento ---- -->
              @if (step() === 2) {
                <div>
                  <h2 class="text-lg font-semibold text-heading">{{ t('schedule.step3.title') }}</h2>
                  <div class="mt-5 grid gap-4 sm:grid-cols-3">
                    <div>
                      <label for="preferredDate" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('schedule.step3.date') }}
                      </label>
                      <input
                        id="preferredDate"
                        name="preferredDate"
                        type="date"
                        [min]="today"
                        [ngModel]="form().preferredDate"
                        (ngModelChange)="set('preferredDate', $event)"
                        [class]="control"
                      />
                    </div>
                    <div>
                      <label for="windowFrom" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('schedule.step3.from') }}
                      </label>
                      <input
                        id="windowFrom"
                        name="windowFrom"
                        type="time"
                        [ngModel]="form().windowFrom"
                        (ngModelChange)="set('windowFrom', $event)"
                        [class]="control"
                      />
                    </div>
                    <div>
                      <label for="windowTo" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('schedule.step3.to') }}
                      </label>
                      <input
                        id="windowTo"
                        name="windowTo"
                        type="time"
                        [ngModel]="form().windowTo"
                        (ngModelChange)="set('windowTo', $event)"
                        [class]="control"
                      />
                    </div>
                    <div class="sm:col-span-3">
                      <label for="note" class="mb-1.5 block text-sm font-medium text-heading">
                        {{ t('schedule.step3.note') }}
                      </label>
                      <textarea
                        id="note"
                        name="note"
                        [rows]="4"
                        [ngModel]="form().note"
                        (ngModelChange)="set('note', $event)"
                        [placeholder]="t('schedule.step3.notePlaceholder')"
                        [class]="area"
                      ></textarea>
                    </div>
                  </div>
                </div>
              }

              <!-- ---- Navegação ---- -->
              <div class="mt-6 flex items-center justify-between gap-3 border-t border-themed pt-5">
                <button
                  type="button"
                  (click)="back()"
                  [disabled]="step() === 0"
                  class="focus-ring inline-flex h-11 items-center gap-2 rounded-lg border border-themed px-5 text-sm font-medium text-body transition hover:border-brand-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {{ t('schedule.back') }}
                </button>
                <button
                  type="submit"
                  class="focus-ring inline-flex h-11 items-center gap-2 rounded-lg bg-brand-500 px-6 text-sm font-medium text-white transition hover:bg-brand-600"
                >
                  {{ step() === 2 ? t('schedule.submit') : t('schedule.next') }}
                  <app-icon name="arrow-right" [size]="16" />
                </button>
              </div>
            </div>

            <!-- ---- Resumo ---- -->
            <aside class="surface-card h-fit rounded-2xl border p-5 shadow-theme-sm">
              <h3 class="text-sm font-semibold text-heading">{{ t('schedule.summary') }}</h3>
              <dl class="mt-2 divide-y divide-themed border-themed">
                <div class="flex items-start justify-between gap-3 py-2">
                  <dt class="shrink-0 text-xs text-muted">{{ t('schedule.step1.company') }}</dt>
                  <dd class="min-w-0 text-right text-sm font-medium text-heading">{{ form().company || '—' }}</dd>
                </div>
                <div class="flex items-start justify-between gap-3 py-2">
                  <dt class="shrink-0 text-xs text-muted">{{ t('schedule.step1.kind') }}</dt>
                  <dd class="min-w-0 text-right text-sm font-medium text-heading">{{ t('kind.' + form().kind) }}</dd>
                </div>
                <div class="flex items-start justify-between gap-3 py-2">
                  <dt class="shrink-0 text-xs text-muted">{{ t('schedule.step1.contact') }}</dt>
                  <dd class="min-w-0 text-right text-sm font-medium text-heading">{{ form().contactName || '—' }}</dd>
                </div>
                <div class="flex items-start justify-between gap-3 py-2">
                  <dt class="shrink-0 text-xs text-muted">{{ t('schedule.step1.city') }}</dt>
                  <dd class="min-w-0 text-right text-sm font-medium text-heading">{{ cityText() }}</dd>
                </div>
                <div class="flex items-start justify-between gap-3 py-2">
                  <dt class="shrink-0 text-xs text-muted">{{ t('schedule.step2.estimatedKg') }}</dt>
                  <dd class="min-w-0 text-right text-sm font-medium text-heading">{{ estimatedText() }}</dd>
                </div>
              </dl>
              <div class="mt-3 border-t border-themed pt-3">
                <p class="text-xs text-muted">
                  {{ t(pl('common.materialsCount', chosen().length), { count: chosen().length }) }}
                </p>
                <div class="mt-2 flex flex-wrap gap-1.5">
                  @for (m of chosen(); track m.id) {
                    <span
                      class="inline-flex items-center gap-1.5 rounded-full border border-themed px-2 py-0.5 text-[11px] text-body"
                    >
                      <span class="h-2 w-2 rounded-full" [style.background-color]="m.color"></span>
                      {{ m.name }}
                    </span>
                  }
                  @if (chosen().length === 0) {
                    <span class="text-xs text-muted">{{ t('common.none') }}</span>
                  }
                </div>
              </div>
            </aside>
          </form>
        }
      </div>
    </div>
  `,
})
export class SchedulePageComponent {
  private waste = inject(WasteService);
  private ui = inject(UiService);
  private route = inject(ActivatedRoute);
  private transloco = inject(TranslocoService);

  protected readonly lang = activeLang();
  protected readonly pl = usePlural(this.lang);
  protected readonly kinds = KINDS;
  protected readonly stepKeys = STEP_KEYS;
  protected readonly heroImage = wsImage('agendar-coleta', 1600, 500);

  protected readonly control =
    'h-11 w-full rounded-lg border border-themed bg-transparent px-3 text-sm text-body outline-none focus:border-brand-300 focus-ring';
  protected readonly area =
    'w-full rounded-lg border border-themed bg-transparent p-3 text-sm leading-relaxed text-body outline-none focus:border-brand-300 focus-ring';

  // "Agora" resolvido UMA vez: a data mínima e a sugestão saem da mesma semente.
  protected readonly today = new Date(this.waste.seededAt()).toISOString().slice(0, 10);
  private readonly suggested = new Date(this.waste.seededAt() + 2 * 86_400_000).toISOString().slice(0, 10);

  private emptyForm(): FormState {
    return {
      company: '',
      kind: 'condominio',
      contactName: '',
      email: '',
      phone: '',
      city: '',
      uf: '',
      estimatedKg: '',
      preferredDate: this.suggested,
      windowFrom: '08:00',
      windowTo: '12:00',
      note: '',
    };
  }

  protected readonly step = signal(0);
  protected readonly form = signal<FormState>(this.emptyForm());
  protected readonly error = signal<string | null>(null);
  protected readonly sentCode = signal<string | null>(null);

  // `?material=papelao` chega do card do material e já entra marcado.
  protected readonly materialIds = signal<number[]>(
    (() => {
      const slug = this.route.snapshot.queryParamMap.get('material');
      const found = slug ? materialBySlug(this.waste.materials(), slug) : undefined;
      return found && found.accepted ? [found.id] : [];
    })()
  );

  // Só o que o caminhão leva entra na escolha — o não aceito nem aparece.
  protected readonly accepted = computed(() => materialsSorted(this.waste.materials()).filter((m) => m.accepted));

  protected readonly chosen = computed(() =>
    this.materialIds()
      .map((id) => materialById(this.waste.materials(), id))
      .filter((m) => m !== undefined)
  );

  protected readonly chosenNames = computed(() => this.chosen().map((m) => m.name).join(', '));

  protected readonly progress = computed(() => ((this.step() + 1) / STEP_KEYS.length) * 100);

  protected readonly cityText = computed(() => {
    const form = this.form();
    return form.city ? `${form.city}${form.uf ? ` / ${form.uf.toUpperCase()}` : ''}` : '—';
  });

  protected readonly estimatedText = computed(() => {
    const value = Number(this.form().estimatedKg);
    return value > 0 ? formatKg(value, this.lang()) : '—';
  });

  protected readonly dateText = computed(() => formatDayLabel(this.form().preferredDate, this.lang()));

  constructor() {
    usePageTitle('schedule.title');
  }

  protected set<K extends keyof FormState>(key: K, value: FormState[K]) {
    this.form.update((prev) => ({ ...prev, [key]: value }));
  }

  protected toggleMaterial(id: number) {
    this.materialIds.update((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]));
  }

  /** Validação por etapa: o passo só avança com o que ele mesmo pede. */
  private stepError(index: number): string | null {
    const form = this.form();
    const t = (key: string) => this.transloco.translate(key);
    if (index === 0) {
      const filled = [form.company, form.contactName, form.email, form.phone, form.city, form.uf];
      return filled.every((v) => v.trim().length > 0) ? null : t('schedule.required');
    }
    if (index === 1) {
      if (this.materialIds().length === 0) return t('schedule.pickOne');
      return Number(form.estimatedKg) > 0 ? null : t('schedule.required');
    }
    return form.preferredDate && form.windowFrom && form.windowTo ? null : t('schedule.required');
  }

  protected onSubmit() {
    if (this.step() === 2) this.submit();
    else this.next();
  }

  protected next() {
    const problem = this.stepError(this.step());
    this.error.set(problem);
    if (!problem) this.step.update((s) => Math.min(2, s + 1));
  }

  protected back() {
    this.error.set(null);
    this.step.update((s) => Math.max(0, s - 1));
  }

  /** Voltar é livre; avançar continua passando pela validação. */
  protected goToStep(index: number) {
    if (index < this.step()) this.step.set(index);
  }

  protected submit() {
    // Revalida os três passos: dá para chegar aqui e voltar a mexer nos anteriores.
    const problem = this.stepError(0) ?? this.stepError(1) ?? this.stepError(2);
    if (problem) {
      this.error.set(problem);
      return;
    }
    const form = this.form();
    const request = this.waste.createRequest({
      generatorId: null,
      company: form.company.trim(),
      contactName: form.contactName.trim(),
      kind: form.kind,
      email: form.email.trim(),
      phone: form.phone.trim(),
      city: form.city.trim(),
      uf: form.uf.trim().toUpperCase(),
      materialIds: this.materialIds(),
      estimatedKg: Number(form.estimatedKg) || 0,
      preferredDate: form.preferredDate,
      windowFrom: form.windowFrom,
      windowTo: form.windowTo,
      note: form.note.trim() || undefined,
      createdAt: new Date(this.waste.seededAt()).toISOString(),
    });
    this.error.set(null);
    this.sentCode.set(request.code);
    this.ui.notifySuccess(this.transloco.translate('schedule.success'));
  }

  protected restart() {
    this.form.set(this.emptyForm());
    this.materialIds.set([]);
    this.step.set(0);
    this.error.set(null);
    this.sentCode.set(null);
  }
}
