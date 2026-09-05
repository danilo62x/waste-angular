import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { StreamPillComponent } from './stream-pill.component';
import { netKg, weighingCheck } from '@app/core/data/query';
import { formatDateTime, formatKg, formatPct, formatSignedKg, formatSignedPct } from '@app/lib/format';
import { activeLang } from '@app/lib/lang';
import type { Material, Route, Vehicle, Weighing } from '@app/core/data/types';

interface LineRow {
  materialId: number;
  kg: number;
  name: string;
  material?: Material;
  shareText: string;
  kgText: string;
}

/**
 * O bilhete da balança.
 *
 * Duas contas ficam explícitas: `líquido = bruto − tara` e a conferência do
 * rateio contra esse líquido. Quando a soma dos materiais não fecha, a tela
 * mostra a diferença **em kg e em %** e oferece jogar o resto num material —
 * ela não esconde o erro nem trava a página.
 */
@Component({
  selector: 'ws-scale-ticket',
  standalone: true,
  imports: [FormsModule, TranslocoModule, IconComponent, StreamPillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="surface-card rounded-2xl border shadow-theme-sm" *transloco="let t">
      <!-- ---- Cabeçalho do bilhete ---- -->
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-themed p-5">
        <div>
          <p class="text-xs uppercase tracking-wider text-muted">{{ t('scale.ticket') }}</p>
          <p class="text-lg font-bold text-heading">{{ weighing().ticket }}</p>
          <p class="mt-1 text-xs text-muted">{{ vehicleLine() }}</p>
        </div>
        <div class="text-right text-xs text-muted">
          <p>{{ t('scale.in') }}: <span class="text-body">{{ inText() }}</span></p>
          <p class="mt-0.5">{{ t('scale.out') }}: <span class="text-body">{{ outText() }}</span></p>
          <p class="mt-0.5">{{ t('scale.operator') }}: <span class="text-body">{{ weighing().operator }}</span></p>
        </div>
      </div>

      <!-- ---- Bruto − tara = líquido ---- -->
      <div class="grid grid-cols-3 divide-x divide-themed border-b border-themed">
        <div class="p-5 text-center">
          <p class="text-xs text-muted">{{ t('scale.gross') }}</p>
          <p class="mt-1 text-lg font-semibold text-heading">{{ grossText() }}</p>
        </div>
        <div class="p-5 text-center">
          <p class="text-xs text-muted">{{ t('scale.tare') }}</p>
          <p class="mt-1 text-lg font-semibold text-heading">− {{ tareText() }}</p>
        </div>
        <div class="bg-brand-50/60 p-5 text-center dark:bg-brand-500/10">
          <p class="text-xs text-muted">{{ t('scale.net') }}</p>
          <p class="mt-1 text-lg font-bold text-brand-700 dark:text-brand-400">{{ netText() }}</p>
        </div>
      </div>
      <p class="border-b border-themed px-5 py-2 text-center font-mono text-[11px] text-muted">
        {{ t('scale.formula') }}
      </p>

      <!-- ---- Rateio por material ---- -->
      <div class="p-5">
        <div class="flex items-center justify-between">
          <h4 class="text-sm font-semibold text-heading">{{ t('scale.lines') }}</h4>
          <span class="text-xs text-muted">
            {{ t('scale.declared') }}: <span class="font-medium text-body">{{ declaredText() }}</span>
          </span>
        </div>

        <ul class="mt-3 divide-y divide-themed">
          @for (line of lineRows(); track line.materialId) {
            <li class="flex flex-wrap items-center gap-3 py-2.5">
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm text-body">{{ line.name }}</span>
                @if (line.material) {
                  <span class="mt-1 inline-flex">
                    <ws-stream-pill [stream]="line.material!.stream" size="sm" />
                  </span>
                }
              </span>
              <span class="w-14 text-right text-xs text-muted">{{ line.shareText }}</span>
              @if (editable()) {
                <input
                  type="number"
                  [min]="0"
                  [step]="5"
                  [ngModel]="line.kg"
                  (ngModelChange)="changeLine.emit({ materialId: line.materialId, kg: +$event || 0 })"
                  class="focus-ring w-28 rounded-lg border border-themed bg-transparent px-3 py-1.5 text-right text-sm text-body"
                />
                <button
                  type="button"
                  (click)="removeLine.emit(line.materialId)"
                  [attr.aria-label]="t('common.remove')"
                  class="text-gray-400 transition hover:text-error-500"
                >
                  <app-icon name="x" [size]="16" />
                </button>
              } @else {
                <span class="w-28 text-right text-sm font-medium text-heading">{{ line.kgText }}</span>
              }
            </li>
          }
        </ul>

        @if (editable() && available().length > 0) {
          <div class="mt-3 flex items-center gap-2">
            <select
              [ngModel]="''"
              (ngModelChange)="onAddLine($event)"
              class="focus-ring w-full rounded-lg border border-themed bg-transparent px-3 py-2 text-sm text-body"
            >
              <option value="">{{ t('scale.addMaterial') }}</option>
              @for (m of available(); track m.id) {
                <option [value]="m.id">{{ m.name }}</option>
              }
            </select>
          </div>
        }
      </div>

      <!-- ---- A conferência: é aqui que a divergência aparece ---- -->
      <div
        [class]="
          'border-t p-5 ' +
          (check().ok
            ? 'border-themed bg-success-50/60 dark:bg-success-500/10'
            : 'border-error-200 bg-error-50/70 dark:border-error-500/30 dark:bg-error-500/10')
        "
      >
        <div class="flex items-start gap-3">
          <span
            [class]="
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' +
              (check().ok ? 'bg-success-500 text-white' : 'bg-error-500 text-white')
            "
          >
            <app-icon [name]="check().ok ? 'check' : 'alert-triangle'" [size]="20" [strokeWidth]="2.2" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold text-heading">
              {{ check().ok ? t('scale.check.ok') : t('scale.check.bad') }}
            </p>
            <p class="mt-1 text-sm text-body">
              {{
                check().ok
                  ? t('scale.check.okDesc', { kg: diffKgSigned(), pct: diffPctSigned() })
                  : t('scale.check.badDesc', { diff: diffPhrase(), pct: diffPctSigned() })
              }}
            </p>

            <dl class="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-4">
              <div>
                <dt class="text-muted">{{ t('scale.net') }}</dt>
                <dd class="font-medium text-heading">{{ checkNetText() }}</dd>
              </div>
              <div>
                <dt class="text-muted">{{ t('scale.declared') }}</dt>
                <dd class="font-medium text-heading">{{ declaredText() }}</dd>
              </div>
              <div>
                <dt class="text-muted">{{ t('common.total') }}</dt>
                <dd
                  [class]="
                    'font-semibold ' +
                    (check().ok ? 'text-success-700 dark:text-success-500' : 'text-error-600 dark:text-error-500')
                  "
                >
                  {{ diffKgSigned() }}
                </dd>
              </div>
              <div>
                <dt class="text-muted">{{ t('scale.check.tolerance') }}</dt>
                <dd
                  [class]="
                    'font-semibold ' +
                    (check().ok ? 'text-success-700 dark:text-success-500' : 'text-error-600 dark:text-error-500')
                  "
                >
                  {{ diffPctSigned() }}
                </dd>
              </div>
            </dl>

            @if (!check().ok && editable() && weighing().lines.length > 0) {
              <div class="mt-4 flex flex-wrap items-center gap-2">
                <span class="text-xs text-muted">{{ t('scale.check.fix') }}</span>
                <select
                  [ngModel]="fixMaterial()"
                  (ngModelChange)="fixMaterial.set(+$event)"
                  class="focus-ring rounded-lg border border-themed bg-transparent px-3 py-1.5 text-sm text-body"
                >
                  @for (line of lineRows(); track line.materialId) {
                    <option [value]="line.materialId">{{ line.name }}</option>
                  }
                </select>
                <button
                  type="button"
                  (click)="balance.emit(fixMaterial())"
                  class="focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg bg-error-500 px-3 text-sm font-medium text-white transition hover:bg-error-600"
                >
                  <app-icon name="calculator" [size]="15" />
                  {{ t('scale.check.fixCta') }}
                </button>
              </div>
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ScaleTicketComponent {
  private transloco = inject(TranslocoService);
  private activeLangSignal = activeLang();

  readonly weighing = input.required<Weighing>();
  readonly materials = input<Material[]>([]);
  readonly vehicle = input<Vehicle | undefined>(undefined);
  readonly route = input<Route | undefined>(undefined);
  readonly lang = input('pt-BR');
  readonly editable = input(false);

  readonly changeLine = output<{ materialId: number; kg: number }>();
  readonly removeLine = output<number>();
  readonly addLine = output<number>();
  readonly balance = output<number>();

  protected readonly fixMaterial = signal(0);

  protected readonly check = computed(() => weighingCheck(this.weighing()));
  protected readonly net = computed(() => netKg(this.weighing()));

  protected readonly available = computed(() => {
    const used = new Set(this.weighing().lines.map((l) => l.materialId));
    return this.materials().filter((m) => m.accepted && !used.has(m.id));
  });

  protected readonly lineRows = computed<LineRow[]>(() => {
    const net = this.net();
    const lang = this.lang();
    const materials = this.materials();
    return this.weighing().lines.map((line) => {
      const material = materials.find((m) => m.id === line.materialId);
      const share = net > 0 ? (line.kg / net) * 100 : 0;
      return {
        materialId: line.materialId,
        kg: line.kg,
        name: material?.name ?? '—',
        material,
        shareText: formatPct(share, lang, 0),
        kgText: formatKg(line.kg, lang),
      };
    });
  });

  protected readonly vehicleLine = computed(() => {
    const vehicle = this.vehicle();
    const route = this.route();
    return `${vehicle ? `${vehicle.plate} · ${vehicle.model}` : '—'}${route ? ` · ${route.code}` : ''}`;
  });

  protected readonly inText = computed(() => formatDateTime(this.weighing().inAt, this.lang()));
  protected readonly outText = computed(() => formatDateTime(this.weighing().outAt, this.lang()));
  protected readonly grossText = computed(() => formatKg(this.weighing().grossKg, this.lang()));
  protected readonly tareText = computed(() => formatKg(this.weighing().tareKg, this.lang()));
  protected readonly netText = computed(() => formatKg(this.net(), this.lang()));
  protected readonly checkNetText = computed(() => formatKg(this.check().net, this.lang()));
  protected readonly declaredText = computed(() => formatKg(this.check().declared, this.lang()));
  protected readonly diffKgSigned = computed(() => formatSignedKg(this.check().diffKg, this.lang()));
  protected readonly diffPctSigned = computed(() => formatSignedPct(this.check().diffPct, this.lang()));

  /** "faltam 170 kg" / "sobram 170 kg" — a frase que entra no `badDesc`. */
  protected readonly diffPhrase = computed(() => {
    this.activeLangSignal();
    const check = this.check();
    const kg = formatKg(Math.abs(check.diffKg), this.lang());
    return this.transloco.translate(check.diffKg < 0 ? 'scale.check.missing' : 'scale.check.extra', { kg });
  });

  constructor() {
    // O material escolhido para o acerto segue a primeira linha do bilhete.
    effect(() => {
      const first = this.weighing().lines[0]?.materialId ?? this.materials()[0]?.id ?? 0;
      if (!this.weighing().lines.some((l) => l.materialId === this.fixMaterial())) {
        this.fixMaterial.set(first);
      }
    });
  }

  protected onAddLine(value: string) {
    const id = Number(value);
    if (id) this.addLine.emit(id);
  }

}
