import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import type { Generator, RouteLoad } from '@app/core/data/types';

const W = 800;
const H = 420;
const PAD = 56;

interface Marker {
  x: number;
  y: number;
  order: number;
  over: boolean;
  name: string;
  leftPct: number;
  topPct: number;
}

/** Um círculo escrito como comando de path — sem `<circle>`, sem laço no SVG. */
function circlePath(cx: number, cy: number, r: number): string {
  return `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0 `;
}

/**
 * Traçado esquemático da rota.
 *
 * O desenho inteiro sai de **strings de `d`** montadas em TypeScript: uma para
 * a linha, uma para as paradas dentro da capacidade e uma para as que vêm
 * depois do estouro. Nada de `@for` gerando elementos dentro do `<svg>` — o
 * compilador de template do Angular quebraria o namespace SVG ali dentro. Os
 * números das paradas são HTML posicionado por cima.
 */
@Component({
  selector: 'ws-route-map-svg',
  standalone: true,
  imports: [TranslocoModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative w-full" *transloco="let t">
      <svg
        [attr.viewBox]="viewBox"
        class="w-full"
        [style.height.px]="height()"
        role="img"
        [attr.aria-label]="t('route.map.title')"
      >
        <path
          [attr.d]="model().line"
          fill="none"
          stroke="var(--color-brand-500)"
          stroke-width="3"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-dasharray="10 7"
          opacity="0.75"
        />
        <path [attr.d]="model().okDots" fill="var(--color-brand-500)" />
        <path [attr.d]="model().overDots" fill="var(--color-error-500)" />
        <path
          [attr.d]="model().depot"
          fill="none"
          stroke="var(--tx-text-muted)"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>

      <!-- Rótulos em HTML, por cima do SVG — nada de laço dentro do elemento svg. -->
      <div class="pointer-events-none absolute inset-0">
        @for (m of model().markers; track m.order) {
          <span
            class="absolute -translate-x-1/2 -translate-y-1/2 text-[11px] font-bold text-white"
            [style.left.%]="m.leftPct"
            [style.top.%]="m.topPct"
            [title]="m.name"
          >
            {{ m.order }}
          </span>
        }
        <span
          class="absolute -translate-x-1/2 translate-y-3 whitespace-nowrap text-[11px] font-medium text-muted"
          [style.left.%]="model().depotLeftPct"
          [style.top.%]="model().depotTopPct"
        >
          {{ t('route.map.depot') }}
        </span>
      </div>

      <div class="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted">
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-full bg-brand-500"></span>
          {{ t('route.map.legendStop') }}
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-full bg-error-500"></span>
          {{ t('route.map.legendOver') }}
        </span>
      </div>
    </div>
  `,
})
export class RouteMapSvgComponent {
  readonly load = input.required<RouteLoad>();
  readonly generators = input.required<Generator[]>();
  readonly height = input(340);

  protected readonly viewBox = `0 0 ${W} ${H}`;

  protected readonly model = computed(() => {
    const generators = this.generators();
    const points = this.load()
      .points.map((p) => {
        const generator = generators.find((g) => g.id === p.generatorId);
        return generator ? { ...p, lat: generator.lat, lng: generator.lng, name: generator.name } : null;
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    const depotXY = { x: PAD * 0.6, y: H / 2 };
    const depotLeftPct = (depotXY.x / W) * 100;
    const depotTopPct = (depotXY.y / H) * 100;

    if (!points.length) {
      return {
        line: '',
        okDots: '',
        overDots: '',
        depot: '',
        depotLeftPct,
        depotTopPct,
        markers: [] as Marker[],
      };
    }

    const lats = points.map((p) => p.lat);
    const lngs = points.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const spanLat = maxLat - minLat || 1;
    const spanLng = maxLng - minLng || 1;

    const project = (lat: number, lng: number) => ({
      // Longitude cresce para leste (direita); latitude cresce para norte (cima).
      x: PAD + ((lng - minLng) / spanLng) * (W - PAD * 2),
      y: H - PAD - ((lat - minLat) / spanLat) * (H - PAD * 2),
    });

    const markers: Marker[] = points.map((p) => {
      const xy = project(p.lat, p.lng);
      return {
        x: xy.x,
        y: xy.y,
        order: p.order,
        over: p.over,
        name: p.name,
        leftPct: (xy.x / W) * 100,
        topPct: (xy.y / H) * 100,
      };
    });

    // ---- Linha: uma única string de `d` -----------------------------------
    let line = `M ${depotXY.x.toFixed(1)} ${depotXY.y.toFixed(1)} `;
    for (const m of markers) line += `L ${m.x.toFixed(1)} ${m.y.toFixed(1)} `;
    line += `L ${depotXY.x.toFixed(1)} ${depotXY.y.toFixed(1)}`;

    let okDots = '';
    let overDots = '';
    for (const m of markers) {
      if (m.over) overDots += circlePath(m.x, m.y, 13);
      else okDots += circlePath(m.x, m.y, 13);
    }

    const depot =
      `M ${depotXY.x - 11} ${depotXY.y - 9} h 22 v 18 h -22 z ` +
      `M ${depotXY.x - 11} ${depotXY.y - 9} l 11 -9 l 11 9`;

    return { line, okDots, overDots, depot, markers, depotLeftPct, depotTopPct };
  });
}
