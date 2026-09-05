import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { StatusPillComponent } from './status-pill.component';
import { formatKg } from '@app/lib/format';
import type { Generator, RouteLoad, Stop } from '@app/core/data/types';

interface StopRow {
  stop: Stop;
  generatorName: string;
  district: string;
  over: boolean;
  isOverflowStart: boolean;
  cumulativeKg: number;
  estimatedText: string;
  cumulativeText: string;
}

/**
 * Sequência de paradas, arrastável para reordenar.
 *
 * A coluna "acumulado" vem de `routeLoad`, então mover uma parada muda na hora
 * onde a carga passa do teto: as linhas depois do estouro ficam marcadas.
 */
@Component({
  selector: 'ws-route-stop-list',
  standalone: true,
  imports: [TranslocoModule, IconComponent, StatusPillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="flex flex-col gap-2" *transloco="let t">
      @for (row of rows(); track row.stop.id) {
        <li
          [attr.draggable]="editable()"
          (dragstart)="onDragStart($event, row.stop.id)"
          (dragover)="onDragOver($event, row.stop.id)"
          (drop)="onDrop($event, row.stop.id)"
          (dragend)="clearDrag()"
          [class]="
            'surface-card flex flex-col gap-3 rounded-xl border p-3.5 transition sm:flex-row sm:items-center ' +
            (overId() === row.stop.id ? 'ring-2 ring-brand-400 ' : '') +
            (dragId() === row.stop.id ? 'opacity-60 ' : '') +
            (row.over ? 'border-error-300 dark:border-error-500/40' : '')
          "
        >
          <div class="flex items-center gap-3">
            @if (editable()) {
              <span class="cursor-grab text-gray-400 active:cursor-grabbing" [title]="t('route.stops.subtitle')">
                <app-icon name="dots-vertical" [size]="16" />
              </span>
            }
            <span
              [class]="
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold ' +
                (row.over
                  ? 'bg-error-500 text-white'
                  : 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400')
              "
            >
              {{ row.stop.order }}
            </span>
          </div>

          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-semibold text-heading">{{ row.generatorName }}</p>
            <p class="mt-0.5 truncate text-xs text-muted">
              {{ row.district }} · {{ row.stop.windowFrom }}–{{ row.stop.windowTo }}
            </p>
            @if (row.stop.note) {
              <p class="mt-1 text-xs text-muted italic">{{ row.stop.note }}</p>
            }
            @if (row.isOverflowStart) {
              <p class="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-error-600 dark:text-error-500">
                <app-icon name="alert-triangle" [size]="13" [strokeWidth]="2.2" />
                {{ t('routes.overflowText', { kg: overflowText(), order: load().overflowFromOrder }) }}
              </p>
            }
          </div>

          <div class="flex shrink-0 items-center gap-4 sm:gap-6">
            <div class="text-right">
              <p class="text-sm font-medium text-heading">{{ row.estimatedText }}</p>
              <p [class]="'text-xs ' + (row.over ? 'font-semibold text-error-600 dark:text-error-500' : 'text-muted')">
                {{ t('route.stops.cumulative') }}: {{ row.cumulativeText }}
              </p>
            </div>
            <ws-status-pill kind="pickup" [status]="row.stop.status" size="sm" />
            @if (editable()) {
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  (click)="shift(row.stop.id, -1)"
                  [attr.aria-label]="t('route.stops.moveUp')"
                  class="flex h-8 w-8 items-center justify-center rounded-lg border border-themed text-muted transition hover:text-heading"
                >
                  <app-icon name="chevron-up" [size]="14" />
                </button>
                <button
                  type="button"
                  (click)="shift(row.stop.id, 1)"
                  [attr.aria-label]="t('route.stops.moveDown')"
                  class="flex h-8 w-8 items-center justify-center rounded-lg border border-themed text-muted transition hover:text-heading"
                >
                  <app-icon name="chevron-down" [size]="14" />
                </button>
                @if (removable()) {
                  <button
                    type="button"
                    (click)="remove.emit(row.stop.id)"
                    [attr.aria-label]="t('route.stops.remove')"
                    class="flex h-8 w-8 items-center justify-center rounded-lg border border-themed text-error-500 transition hover:bg-error-50 dark:hover:bg-error-500/10"
                  >
                    <app-icon name="trash" [size]="14" />
                  </button>
                }
              </div>
            }
          </div>
        </li>
      }
    </ul>
  `,
})
export class RouteStopListComponent {
  readonly stops = input<Stop[]>([]);
  readonly load = input.required<RouteLoad>();
  readonly generators = input<Generator[]>([]);
  readonly lang = input('pt-BR');
  readonly editable = input(false);
  readonly removable = input(false);

  readonly reorder = output<number[]>();
  readonly remove = output<number>();

  protected readonly dragId = signal<number | null>(null);
  protected readonly overId = signal<number | null>(null);

  private readonly ordered = computed(() => [...this.stops()].sort((a, b) => a.order - b.order));

  protected readonly overflowText = computed(() => formatKg(this.load().overflowKg, this.lang()));

  protected readonly rows = computed<StopRow[]>(() => {
    const load = this.load();
    const lang = this.lang();
    const generators = this.generators();
    const pointById = new Map(load.points.map((p) => [p.stopId, p]));
    return this.ordered().map((stop) => {
      const point = pointById.get(stop.id);
      const generator = generators.find((g) => g.id === stop.generatorId);
      return {
        stop,
        generatorName: generator?.name ?? '—',
        district: generator?.address.district ?? '',
        over: point?.over ?? false,
        isOverflowStart: load.overflowFromOrder === stop.order,
        cumulativeKg: point?.cumulativeKg ?? 0,
        estimatedText: formatKg(stop.estimatedKg, lang),
        cumulativeText: formatKg(point?.cumulativeKg ?? 0, lang),
      };
    });
  });

  private move(fromId: number, toId: number) {
    if (fromId === toId) return;
    const ids = this.ordered().map((s) => s.id);
    const from = ids.indexOf(fromId);
    const to = ids.indexOf(toId);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    this.reorder.emit(ids);
  }

  protected shift(stopId: number, delta: number) {
    const ids = this.ordered().map((s) => s.id);
    const from = ids.indexOf(stopId);
    const to = from + delta;
    if (to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    this.reorder.emit(ids);
  }

  protected onDragStart(event: DragEvent, id: number) {
    this.dragId.set(id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  protected onDragOver(event: DragEvent, id: number) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    this.overId.set(id);
  }

  protected onDrop(event: DragEvent, id: number) {
    event.preventDefault();
    const from = this.dragId();
    if (from !== null) this.move(from, id);
    this.clearDrag();
  }

  protected clearDrag() {
    this.dragId.set(null);
    this.overId.set(null);
  }
}
