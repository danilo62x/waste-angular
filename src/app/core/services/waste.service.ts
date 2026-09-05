import { Injectable, computed, effect, signal } from '@angular/core';
import { seedData } from '../data/mock';
import { canAddStop, mtrValidate, slugify } from '../data/query';
import type {
  Destination,
  Generator,
  Material,
  Mtr,
  MtrValidation,
  PickupRequest,
  PickupStatus,
  Route,
  RouteStatus,
  Stop,
  Transporter,
  Vehicle,
  Weighing,
} from '../data/types';

const STORAGE_KEY = 'ws-data';

/**
 * A semente nasce com datas relativas a "agora". Guardada por muito tempo no
 * navegador, as rotas de hoje virariam passado — por isso a base é refeita
 * depois de algumas horas.
 */
const SEED_TTL_MS = 6 * 3_600_000;

const nextId = (list: { id: number }[]) => (list.length ? Math.max(...list.map((i) => i.id)) + 1 : 1);

/** O que a operação recebe ao tentar encaixar uma parada numa rota. */
export interface AddStopResult {
  ok: boolean;
  /** kg que passariam da capacidade útil (0 quando cabe). */
  overflowKg: number;
  capacity: number;
  wouldBe: number;
  /** Ordem da parada a partir da qual a carga estoura. */
  fromOrder: number | null;
}

export interface NewStopInput {
  generatorId: number;
  estimatedKg: number;
  windowFrom: string;
  windowTo: string;
  note?: string;
}

interface Persisted {
  materials: Material[];
  generators: Generator[];
  vehicles: Vehicle[];
  routes: Route[];
  weighings: Weighing[];
  mtrs: Mtr[];
  destinations: Destination[];
  transporters: Transporter[];
  requests: PickupRequest[];
  seededAt: number;
}

function load(): Persisted {
  const fresh = seedData();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { state?: Partial<Persisted> } & Partial<Persisted>;
      const s = (parsed.state ?? parsed) as Partial<Persisted>;
      // Semente velha = as rotas "de hoje" já viraram passado: melhor recomeçar.
      if (s.seededAt && Date.now() - s.seededAt <= SEED_TTL_MS) {
        return { ...fresh, ...s } as Persisted;
      }
    }
  } catch {}
  return fresh;
}

/**
 * Base de dados da demonstração, em sinais. Equivale ao store zustand da
 * referência React: as telas leem os sinais e chamam estes métodos, e nenhuma
 * regra de negócio mora aqui — tudo vem de `query.ts`.
 */
@Injectable({ providedIn: 'root' })
export class WasteService {
  private initial = load();

  readonly materials = signal<Material[]>(this.initial.materials);
  readonly generators = signal<Generator[]>(this.initial.generators);
  readonly vehicles = signal<Vehicle[]>(this.initial.vehicles);
  readonly routes = signal<Route[]>(this.initial.routes);
  readonly weighings = signal<Weighing[]>(this.initial.weighings);
  readonly mtrs = signal<Mtr[]>(this.initial.mtrs);
  readonly destinations = signal<Destination[]>(this.initial.destinations);
  readonly transporters = signal<Transporter[]>(this.initial.transporters);
  readonly requests = signal<PickupRequest[]>(this.initial.requests);
  readonly seededAt = signal(this.initial.seededAt);

  /** Contexto pronto para as funções derivadas de `query.ts`. */
  readonly ctx = computed(() => ({
    weighings: this.weighings(),
    routes: this.routes(),
    materials: this.materials(),
  }));

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            materials: this.materials(),
            generators: this.generators(),
            vehicles: this.vehicles(),
            routes: this.routes(),
            weighings: this.weighings(),
            mtrs: this.mtrs(),
            destinations: this.destinations(),
            transporters: this.transporters(),
            requests: this.requests(),
            seededAt: this.seededAt(),
          })
        );
      } catch {}
    });
  }

  // ---- materiais e clientes ------------------------------------------
  saveMaterial(patch: Partial<Material> & { id?: number }): Material {
    const list = this.materials();
    if (patch.id) {
      const updated = list.map((m) => (m.id === patch.id ? { ...m, ...patch } : m));
      this.materials.set(updated);
      return updated.find((m) => m.id === patch.id)!;
    }
    const material: Material = {
      id: nextId(list),
      slug: slugify(patch.name ?? 'material'),
      name: patch.name ?? 'Material',
      stream: patch.stream ?? 'reciclavel',
      wasteClass: patch.wasteClass ?? 'II-B',
      pricePerTon: patch.pricePerTon ?? 0,
      accepted: patch.accepted ?? true,
      refusalReason: patch.refusalReason,
      howToPrepare: patch.howToPrepare ?? '',
      destination: patch.destination ?? '',
      icon: patch.icon ?? 'package',
      color: patch.color ?? '#1f9d55',
      co2FactorPerKg: patch.co2FactorPerKg ?? 0,
      imageSeed: patch.imageSeed ?? `material-${slugify(patch.name ?? 'novo')}`,
    };
    this.materials.set([...list, material]);
    return material;
  }

  removeMaterial(id: number) {
    this.materials.set(this.materials().filter((m) => m.id !== id));
  }

  saveGenerator(patch: Partial<Generator> & { id?: number }): Generator {
    const list = this.generators();
    if (patch.id) {
      const updated = list.map((g) => (g.id === patch.id ? { ...g, ...patch } : g));
      this.generators.set(updated);
      return updated.find((g) => g.id === patch.id)!;
    }
    const generator: Generator = {
      id: nextId(list),
      slug: slugify(patch.name ?? 'cliente'),
      name: patch.name ?? 'Cliente',
      kind: patch.kind ?? 'comercio',
      cnpj: patch.cnpj ?? '',
      contact: patch.contact ?? '',
      email: patch.email ?? '',
      phone: patch.phone ?? '',
      address: patch.address ?? { street: '', district: '', city: '', uf: 'SP', zip: '' },
      lat: patch.lat ?? -23.55,
      lng: patch.lng ?? -46.63,
      frequency: patch.frequency ?? 'semanal',
      materialIds: patch.materialIds ?? [],
      contractSince: patch.contractSince ?? new Date(this.seededAt()).toISOString().slice(0, 10),
      active: patch.active ?? true,
      avatarSeed: patch.avatarSeed ?? `contato-${slugify(patch.contact ?? 'novo')}`,
    };
    this.generators.set([...list, generator]);
    return generator;
  }

  removeGenerator(id: number) {
    this.generators.set(this.generators().filter((g) => g.id !== id));
  }

  toggleGeneratorActive(id: number) {
    this.generators.set(this.generators().map((g) => (g.id === id ? { ...g, active: !g.active } : g)));
  }

  // ---- rotas ----------------------------------------------------------
  saveRoute(patch: Partial<Route> & { id?: number }): Route {
    const list = this.routes();
    if (patch.id) {
      const updated = list.map((r) => (r.id === patch.id ? { ...r, ...patch } : r));
      this.routes.set(updated);
      return updated.find((r) => r.id === patch.id)!;
    }
    const id = nextId(list);
    const route: Route = {
      id,
      code: patch.code ?? `RT-${String(id).padStart(4, '0')}`,
      date: patch.date ?? new Date(this.seededAt()).toISOString().slice(0, 10),
      vehicleId: patch.vehicleId ?? this.vehicles()[0]?.id ?? 1,
      driver: patch.driver ?? this.vehicles()[0]?.driver ?? '',
      status: patch.status ?? 'planejada',
      stops: patch.stops ?? [],
    };
    this.routes.set([...list, route]);
    return route;
  }

  removeRoute(id: number) {
    this.routes.set(this.routes().filter((r) => r.id !== id));
  }

  /** Recusa a parada que estoura a capacidade, dizendo quanto passou e onde. */
  addStop(routeId: number, input: NewStopInput): AddStopResult {
    const route = this.routes().find((r) => r.id === routeId);
    if (!route) return { ok: false, overflowKg: 0, capacity: 0, wouldBe: 0, fromOrder: null };

    const check = canAddStop(route, this.vehicles(), input.estimatedKg);
    if (!check.ok) {
      // A parada NÃO entra: a rota estouraria a capacidade útil do veículo.
      // Devolvemos de qual parada em diante a carga passa do teto.
      let cumulative = 0;
      let fromOrder: number | null = null;
      const ordered = [...route.stops].sort((a, b) => a.order - b.order);
      for (const stop of ordered) {
        cumulative += stop.estimatedKg;
        if (cumulative > check.capacity) {
          fromOrder = stop.order;
          break;
        }
      }
      if (fromOrder === null) fromOrder = ordered.length + 1;
      return { ...check, fromOrder };
    }

    const allStops = this.routes().flatMap((r) => r.stops);
    const stop: Stop = {
      id: nextId(allStops),
      generatorId: input.generatorId,
      order: route.stops.length + 1,
      windowFrom: input.windowFrom,
      windowTo: input.windowTo,
      estimatedKg: input.estimatedKg,
      status: 'agendada',
      note: input.note,
    };
    this.routes.set(this.routes().map((r) => (r.id === routeId ? { ...r, stops: [...r.stops, stop] } : r)));
    return { ...check, fromOrder: null };
  }

  removeStop(routeId: number, stopId: number) {
    this.routes.set(
      this.routes().map((r) =>
        r.id === routeId
          ? { ...r, stops: r.stops.filter((s) => s.id !== stopId).map((s, i) => ({ ...s, order: i + 1 })) }
          : r
      )
    );
  }

  reorderStops(routeId: number, orderedStopIds: number[]) {
    this.routes.set(
      this.routes().map((r) => {
        if (r.id !== routeId) return r;
        const byId = new Map(r.stops.map((s) => [s.id, s]));
        const stops: Stop[] = [];
        orderedStopIds.forEach((id, i) => {
          const stop = byId.get(id);
          if (stop) {
            stops.push({ ...stop, order: i + 1 });
            byId.delete(id);
          }
        });
        // Qualquer parada que tenha ficado de fora entra no fim, em ordem.
        for (const rest of byId.values()) stops.push({ ...rest, order: stops.length + 1 });
        return { ...r, stops };
      })
    );
  }

  setStopStatus(routeId: number, stopId: number, status: PickupStatus) {
    this.routes.set(
      this.routes().map((r) =>
        r.id === routeId ? { ...r, stops: r.stops.map((s) => (s.id === stopId ? { ...s, status } : s)) } : r
      )
    );
  }

  setRouteStatus(routeId: number, status: RouteStatus) {
    this.routes.set(this.routes().map((r) => (r.id === routeId ? { ...r, status } : r)));
  }

  // ---- balança ---------------------------------------------------------
  saveWeighing(patch: Partial<Weighing> & { id?: number }): Weighing {
    const list = this.weighings();
    if (patch.id) {
      const updated = list.map((w) => (w.id === patch.id ? { ...w, ...patch } : w));
      this.weighings.set(updated);
      return updated.find((w) => w.id === patch.id)!;
    }
    const id = nextId(list);
    const vehicleId = patch.vehicleId ?? this.vehicles()[0]?.id ?? 1;
    const vehicle = this.vehicles().find((v) => v.id === vehicleId);
    const weighing: Weighing = {
      id,
      ticket: patch.ticket ?? `BL-${String(2400 + id).padStart(4, '0')}`,
      routeId: patch.routeId ?? 0,
      vehicleId,
      inAt: patch.inAt ?? new Date(this.seededAt()).toISOString(),
      outAt: patch.outAt ?? new Date(this.seededAt()).toISOString(),
      grossKg: patch.grossKg ?? 0,
      // A tara padrão vem do cadastro do veículo; a balança pode sobrescrever.
      tareKg: patch.tareKg ?? vehicle?.tareKg ?? 0,
      lines: patch.lines ?? [],
      operator: patch.operator ?? 'Operação',
    };
    this.weighings.set([...list, weighing]);
    return weighing;
  }

  setWeighingLine(weighingId: number, materialId: number, kg: number) {
    this.weighings.set(
      this.weighings().map((w) => {
        if (w.id !== weighingId) return w;
        const exists = w.lines.some((l) => l.materialId === materialId);
        const lines = exists
          ? w.lines.map((l) => (l.materialId === materialId ? { ...l, kg } : l))
          : [...w.lines, { materialId, kg }];
        return { ...w, lines };
      })
    );
  }

  removeWeighingLine(weighingId: number, materialId: number) {
    this.weighings.set(
      this.weighings().map((w) =>
        w.id === weighingId ? { ...w, lines: w.lines.filter((l) => l.materialId !== materialId) } : w
      )
    );
  }

  /** Joga a diferença do rateio na linha escolhida — a correção da conferência. */
  balanceWeighing(weighingId: number, materialId: number) {
    this.weighings.set(
      this.weighings().map((w) => {
        if (w.id !== weighingId) return w;
        const net = w.grossKg - w.tareKg;
        const declared = w.lines.reduce((acc, l) => acc + l.kg, 0);
        const diff = net - declared;
        const exists = w.lines.some((l) => l.materialId === materialId);
        const lines = exists
          ? w.lines.map((l) => (l.materialId === materialId ? { ...l, kg: Math.max(0, l.kg + diff) } : l))
          : [...w.lines, { materialId, kg: Math.max(0, diff) }];
        return { ...w, lines };
      })
    );
  }

  // ---- MTR --------------------------------------------------------------
  saveMtr(patch: Partial<Mtr> & { id?: number }): Mtr {
    const list = this.mtrs();
    if (patch.id) {
      const updated = list.map((m) => (m.id === patch.id ? { ...m, ...patch } : m));
      this.mtrs.set(updated);
      return updated.find((m) => m.id === patch.id)!;
    }
    const id = nextId(list);
    const mtr: Mtr = {
      id,
      number: patch.number ?? `MTR-2026${String(100 + id).padStart(4, '0')}`,
      status: patch.status ?? 'rascunho',
      issuedAt: patch.issuedAt ?? new Date(this.seededAt()).toISOString(),
      generatorId: patch.generatorId ?? null,
      transporterId: patch.transporterId ?? null,
      destinationId: patch.destinationId ?? null,
      lines: patch.lines ?? [],
    };
    this.mtrs.set([...list, mtr]);
    return mtr;
  }

  removeMtr(id: number) {
    this.mtrs.set(this.mtrs().filter((m) => m.id !== id));
  }

  /** Só emite se `mtrValidate` passar; senão devolve o que falta. */
  issueMtr(id: number): MtrValidation {
    const mtr = this.mtrs().find((m) => m.id === id);
    if (!mtr) return { ok: false, missing: [{ key: 'mtr.issues.notFound' }] };

    const validation = mtrValidate(mtr, {
      generators: this.generators(),
      transporters: this.transporters(),
      destinations: this.destinations(),
      materials: this.materials(),
    });
    // Recusa explícita: o manifesto continua rascunho e a tela lista o motivo.
    if (!validation.ok) return validation;

    this.mtrs.set(this.mtrs().map((m) => (m.id === id ? { ...m, status: 'emitido' } : m)));
    return validation;
  }

  setMtrStatus(id: number, status: Mtr['status']) {
    this.mtrs.set(this.mtrs().map((m) => (m.id === id ? { ...m, status } : m)));
  }

  // ---- solicitações ------------------------------------------------------
  createRequest(
    input: Omit<PickupRequest, 'id' | 'code' | 'status' | 'createdAt'> & { createdAt: string }
  ): PickupRequest {
    const list = this.requests();
    const id = nextId(list);
    const request: PickupRequest = {
      ...input,
      id,
      code: `SC-${String(3100 + id).padStart(4, '0')}`,
      status: 'solicitada',
    };
    this.requests.set([request, ...list]);
    return request;
  }

  setRequestStatus(id: number, status: PickupStatus) {
    this.requests.set(this.requests().map((r) => (r.id === id ? { ...r, status } : r)));
  }

  reset() {
    const fresh = seedData();
    this.materials.set(fresh.materials);
    this.generators.set(fresh.generators);
    this.vehicles.set(fresh.vehicles);
    this.routes.set(fresh.routes);
    this.weighings.set(fresh.weighings);
    this.mtrs.set(fresh.mtrs);
    this.destinations.set(fresh.destinations);
    this.transporters.set(fresh.transporters);
    this.requests.set(fresh.requests);
    this.seededAt.set(fresh.seededAt);
  }
}
