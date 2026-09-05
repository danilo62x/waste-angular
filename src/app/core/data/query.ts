import type {
  DayTotal,
  Destination,
  DiversionResult,
  Generator,
  LoadPoint,
  Material,
  Mtr,
  MtrValidation,
  MtrIssue,
  Range,
  Route,
  RouteLoad,
  Settlement,
  SettlementLine,
  Stop,
  Stream,
  Transporter,
  Vehicle,
  Weighing,
  WeighingCheck,
} from './types'

// Regras de negócio do vertical. Nada aqui inventa número: toda tela lê
// destas funções, e nenhuma delas chama `Date.now()` — quando precisa de
// "agora", recebe pronto de quem chamou (uma leitura por render, não N).

// ---- Buscas simples -----------------------------------------------------

export const materialById = (materials: Material[], id: number | null | undefined) =>
  materials.find((m) => m.id === id)

export const materialBySlug = (materials: Material[], slug: string) => materials.find((m) => m.slug === slug)

export const generatorById = (generators: Generator[], id: number | null | undefined) =>
  generators.find((g) => g.id === id)

export const generatorBySlug = (generators: Generator[], slug: string) => generators.find((g) => g.slug === slug)

export const vehicleById = (vehicles: Vehicle[], id: number | null | undefined) => vehicles.find((v) => v.id === id)

export const routeById = (routes: Route[], id: number | null | undefined) => routes.find((r) => r.id === id)

export const destinationById = (destinations: Destination[], id: number | null | undefined) =>
  destinations.find((d) => d.id === id)

export const transporterById = (transporters: Transporter[], id: number | null | undefined) =>
  transporters.find((t) => t.id === id)

export const weighingByTicket = (weighings: Weighing[], ticket: string) => weighings.find((w) => w.ticket === ticket)

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

// =========================================================================
// 1) Rota com capacidade
// =========================================================================

/**
 * Acumula `estimatedKg` **na ordem das paradas** e devolve onde a carga passa
 * da capacidade útil do veículo. `overflowFromOrder` é a primeira parada em
 * que o acumulado ultrapassou o teto — é ela que a tela aponta ao recusar.
 */
export function routeLoad(route: Route, vehicles: Vehicle[]): RouteLoad {
  const vehicle = vehicleById(vehicles, route.vehicleId)
  const capacity = vehicle?.capacityKg ?? 0
  const ordered = [...route.stops].sort((a, b) => a.order - b.order)

  const points: LoadPoint[] = []
  let cumulative = 0
  let overflowFromOrder: number | null = null

  for (const stop of ordered) {
    cumulative += stop.estimatedKg
    const over = capacity > 0 && cumulative > capacity
    if (over && overflowFromOrder === null) overflowFromOrder = stop.order
    points.push({
      order: stop.order,
      stopId: stop.id,
      generatorId: stop.generatorId,
      kg: stop.estimatedKg,
      cumulativeKg: cumulative,
      over,
    })
  }

  return {
    total: cumulative,
    capacity,
    ratio: capacity > 0 ? cumulative / capacity : 0,
    overflowFromOrder,
    overflowKg: capacity > 0 ? Math.max(0, cumulative - capacity) : 0,
    points,
  }
}

/**
 * Testa uma parada nova **antes** de entrar na rota. Devolve se cabe e, quando
 * não cabe, quantos kg passariam do teto.
 */
export function canAddStop(
  route: Route,
  vehicles: Vehicle[],
  estimatedKg: number
): { ok: boolean; overflowKg: number; capacity: number; wouldBe: number } {
  const load = routeLoad(route, vehicles)
  const wouldBe = load.total + estimatedKg
  const overflowKg = Math.max(0, wouldBe - load.capacity)
  return { ok: overflowKg === 0, overflowKg, capacity: load.capacity, wouldBe }
}

/** Rotas que estouram a capacidade — o alerta da lista e do painel. */
export function overloadedRoutes(routes: Route[], vehicles: Vehicle[]): Route[] {
  return routes.filter((r) => routeLoad(r, vehicles).overflowFromOrder !== null)
}

// =========================================================================
// 2) Pesagem com tara e conferência do rateio
// =========================================================================

/** `líquido = bruto − tara`. */
export function netKg(weighing: Weighing): number {
  return weighing.grossKg - weighing.tareKg
}

/** Soma do rateio informado pelo operador. */
export function declaredKg(weighing: Weighing): number {
  return weighing.lines.reduce((acc, l) => acc + l.kg, 0)
}

/**
 * Confere se a soma dos materiais fecha com o líquido da balança. A tolerância
 * é de 1% — acima disso o bilhete fica pendente de correção, e a tela mostra a
 * diferença em kg **e** em %.
 */
export function weighingCheck(weighing: Weighing): WeighingCheck {
  const net = netKg(weighing)
  const declared = declaredKg(weighing)
  const diffKg = declared - net
  const diffPct = net === 0 ? 0 : (diffKg / net) * 100
  return { net, declared, diffKg, diffPct, ok: Math.abs(diffPct) <= 1 }
}

/** Bilhetes fora da tolerância — a fila de correção da balança. */
export function divergentWeighings(weighings: Weighing[]): Weighing[] {
  return weighings.filter((w) => !weighingCheck(w).ok)
}

// =========================================================================
// 3) MTR — Manifesto de Transporte de Resíduos
// =========================================================================

export interface MtrContext {
  generators: Generator[]
  transporters: Transporter[]
  destinations: Destination[]
  materials: Material[]
}

/**
 * Só emite com os três elos preenchidos, com linhas válidas e com a classe
 * compatível com a licença do destinador **na data de emissão**. Cada motivo
 * volta como chave de i18n com os parâmetros já resolvidos, para a tela dizer
 * exatamente o que falta em vez de um "formulário inválido".
 */
export function mtrValidate(mtr: Mtr, ctx: MtrContext): MtrValidation {
  const missing: MtrIssue[] = []

  const generator = generatorById(ctx.generators, mtr.generatorId)
  const transporter = transporterById(ctx.transporters, mtr.transporterId)
  const destination = destinationById(ctx.destinations, mtr.destinationId)

  if (!generator) missing.push({ key: 'mtr.issues.generator' })
  if (!transporter) missing.push({ key: 'mtr.issues.transporter' })
  if (!destination) missing.push({ key: 'mtr.issues.destination' })

  if (!mtr.lines.length) {
    missing.push({ key: 'mtr.issues.noLines' })
  } else {
    mtr.lines.forEach((line, i) => {
      const material = materialById(ctx.materials, line.materialId)
      if (!material) missing.push({ key: 'mtr.issues.lineMaterial', params: { line: i + 1 } })
      if (!line.kg || line.kg <= 0) {
        missing.push({ key: 'mtr.issues.lineKg', params: { line: i + 1, material: material?.name ?? '—' } })
      }
    })
  }

  if (destination) {
    // Licença vencida na data de emissão trava tudo — nem adianta olhar classe.
    const issuedDay = mtr.issuedAt.slice(0, 10)
    if (destination.licenseUntil < issuedDay) {
      missing.push({
        key: 'mtr.issues.licenseExpired',
        params: { destination: destination.name, until: destination.licenseUntil },
      })
    }
    const classes = [...new Set(mtr.lines.map((l) => l.wasteClass))]
    for (const cls of classes) {
      if (!destination.licensedClasses.includes(cls)) {
        missing.push({
          key: 'mtr.issues.classNotLicensed',
          params: {
            class: cls,
            destination: destination.name,
            licensed: destination.licensedClasses.join(', '),
          },
        })
      }
    }
  }

  return { ok: missing.length === 0, missing }
}

/** Peso total manifestado. */
export function mtrTotalKg(mtr: Mtr): number {
  return mtr.lines.reduce((acc, l) => acc + l.kg, 0)
}

/**
 * Destinadores com licença vencida ou a vencer dentro de `days` a partir de
 * `now` — o "agora" chega pronto, resolvido uma única vez pela tela.
 */
export function expiringLicenses(destinations: Destination[], now: number, days = 60): Destination[] {
  const limit = new Date(now + days * 86_400_000).toISOString().slice(0, 10)
  return destinations.filter((d) => d.licenseUntil <= limit)
}

// =========================================================================
// 4) Taxa de desvio de aterro — derivada das pesagens, nunca digitada
// =========================================================================

export interface DiversionContext {
  weighings: Weighing[]
  routes: Route[]
  materials: Material[]
}

function inRange(date: string, range?: Range): boolean {
  if (!range) return true
  return date >= range.from && date <= range.to
}

/** Data (YYYY-MM-DD) da rota a que a pesagem pertence. */
function weighingDate(weighing: Weighing, routes: Route[]): string {
  const route = routeById(routes, weighing.routeId)
  return route?.date ?? weighing.inAt.slice(0, 10)
}

/**
 * Participação de cada gerador no líquido da rota, proporcional ao volume
 * estimado das paradas efetivamente coletadas. É assim que uma pesagem de
 * caminhão vira número por cliente sem inventar dado: rateio declarado.
 */
export function routeShares(route: Route): Map<number, number> {
  const collected = route.stops.filter((s) => s.status === 'coletada' || s.status === 'em-rota')
  const base = collected.length ? collected : route.stops
  const total = base.reduce((acc, s) => acc + s.estimatedKg, 0)
  const shares = new Map<number, number>()
  if (total <= 0) return shares
  for (const stop of base) {
    shares.set(stop.generatorId, (shares.get(stop.generatorId) ?? 0) + stop.estimatedKg / total)
  }
  return shares
}

/** kg por material no período, opcionalmente rateados para um gerador. */
export function kgByMaterial(
  ctx: DiversionContext,
  range?: Range,
  generatorId?: number | null
): Map<number, number> {
  const out = new Map<number, number>()
  for (const weighing of ctx.weighings) {
    const date = weighingDate(weighing, ctx.routes)
    if (!inRange(date, range)) continue

    let factor = 1
    if (generatorId != null) {
      const route = routeById(ctx.routes, weighing.routeId)
      if (!route) continue
      factor = routeShares(route).get(generatorId) ?? 0
      if (factor <= 0) continue
    }

    for (const line of weighing.lines) {
      out.set(line.materialId, (out.get(line.materialId) ?? 0) + line.kg * factor)
    }
  }
  return out
}

/** kg por fluxo (reciclável, orgânico, rejeito, perigoso) no período. */
export function kgByStream(ctx: DiversionContext, range?: Range, generatorId?: number | null): Record<Stream, number> {
  const byMaterial = kgByMaterial(ctx, range, generatorId)
  const out: Record<Stream, number> = { reciclavel: 0, organico: 0, rejeito: 0, perigoso: 0 }
  for (const [materialId, kg] of byMaterial) {
    const material = materialById(ctx.materials, materialId)
    if (!material) continue
    out[material.stream] += kg
  }
  return out
}

/**
 * `(reciclado + compostado) ÷ total coletado`. É o número que o cliente compra
 * e ele sai das pesagens — nunca de um campo preenchido à mão.
 */
export function diversionRate(ctx: DiversionContext, range?: Range, generatorId?: number | null): DiversionResult {
  const byStream = kgByStream(ctx, range, generatorId)
  const divertedKg = byStream.reciclavel + byStream.organico
  const totalKg = divertedKg + byStream.rejeito + byStream.perigoso
  return { divertedKg, totalKg, rate: totalKg > 0 ? divertedKg / totalKg : 0, byStream }
}

/**
 * CO₂ evitado, em kg de CO₂e: Σ `kg × fator do material`. O fator é fixo na
 * tabela de materiais e a tela sempre cita o número como estimativa.
 */
export function co2Avoided(ctx: DiversionContext, range?: Range, generatorId?: number | null): number {
  const byMaterial = kgByMaterial(ctx, range, generatorId)
  let total = 0
  for (const [materialId, kg] of byMaterial) {
    const material = materialById(ctx.materials, materialId)
    if (!material) continue
    total += kg * material.co2FactorPerKg
  }
  return total
}

/** Líquido pesado por dia, já ordenado — a série do gráfico do painel. */
export function collectedByDay(ctx: DiversionContext, range?: Range, generatorId?: number | null): DayTotal[] {
  const map = new Map<string, number>()
  for (const weighing of ctx.weighings) {
    const date = weighingDate(weighing, ctx.routes)
    if (!inRange(date, range)) continue

    let factor = 1
    if (generatorId != null) {
      const route = routeById(ctx.routes, weighing.routeId)
      if (!route) continue
      factor = routeShares(route).get(generatorId) ?? 0
      if (factor <= 0) continue
    }
    map.set(date, (map.get(date) ?? 0) + netKg(weighing) * factor)
  }
  return [...map.entries()].map(([date, kg]) => ({ date, kg })).sort((a, b) => a.date.localeCompare(b.date))
}

/** Total líquido pesado no período. */
export function collectedKg(ctx: DiversionContext, range?: Range, generatorId?: number | null): number {
  return collectedByDay(ctx, range, generatorId).reduce((acc, d) => acc + d.kg, 0)
}

/** Desvio de aterro mês a mês — a série do painel público de transparência. */
export function diversionByMonth(ctx: DiversionContext, months: string[], generatorId?: number | null) {
  return months.map((month) => {
    const range = monthRange(month)
    const result = diversionRate(ctx, range, generatorId)
    return { month, ...result }
  })
}

// =========================================================================
// 5) Acerto do mês — pode fechar NEGATIVO, a favor do cliente
// =========================================================================

/** Intervalo do mês "YYYY-MM". */
export function monthRange(month: string): Range {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` }
}

/** Os `count` últimos meses, do mais antigo ao mais recente, a partir de `now`. */
export function lastMonths(now: number, count: number): string[] {
  const ref = new Date(now)
  const out: string[] = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(ref.getFullYear(), ref.getMonth() - i, 1)
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

export interface SettlementContext extends DiversionContext {}

/**
 * Σ `kg / 1000 × pricePerTon` por material no mês. Recicláveis de preço
 * negativo entram como **crédito** ao gerador; rejeito e perigoso, como
 * débito. O total é a soma algébrica e **pode ser negativo** — quando é, a
 * empresa é que paga, e a tela precisa dizer isso sem parecer erro.
 */
export function settlement(ctx: SettlementContext, generatorId: number, month: string): Settlement {
  const byMaterial = kgByMaterial(ctx, monthRange(month), generatorId)
  const lines: SettlementLine[] = []
  let credits = 0
  let debits = 0

  for (const [materialId, kg] of byMaterial) {
    const material = materialById(ctx.materials, materialId)
    if (!material) continue
    const value = (kg / 1000) * material.pricePerTon
    if (value < 0) credits += -value
    else debits += value
    lines.push({ materialId, kg, value })
  }

  lines.sort((a, b) => a.value - b.value)
  return { credits, debits, total: debits - credits, lines }
}

/** O mesmo acerto para toda a carteira — a lista do relatório financeiro. */
export function settlementByGenerator(ctx: SettlementContext, generators: Generator[], month: string) {
  return generators
    .map((generator) => ({ generator, settlement: settlement(ctx, generator.id, month) }))
    .filter((row) => row.settlement.lines.length > 0)
    .sort((a, b) => a.settlement.total - b.settlement.total)
}

// =========================================================================
// Agregados de operação
// =========================================================================

/** Rotas de um dia, ordenadas por veículo. */
export function routesOfDay(routes: Route[], date: string): Route[] {
  return routes.filter((r) => r.date === date).sort((a, b) => a.vehicleId - b.vehicleId)
}

export function routesInRange(routes: Route[], range: Range): Route[] {
  return routes.filter((r) => inRange(r.date, range)).sort((a, b) => b.date.localeCompare(a.date))
}

/** Paradas de todas as rotas achatadas em uma lista de coletas. */
export interface PickupRow {
  routeId: number
  routeCode: string
  date: string
  stopId: number
  order: number
  generatorId: number
  estimatedKg: number
  status: Stop['status']
  windowFrom: string
  windowTo: string
}

export function pickupRows(routes: Route[], range?: Range): PickupRow[] {
  const out: PickupRow[] = []
  for (const route of routes) {
    if (!inRange(route.date, range)) continue
    for (const stop of route.stops) {
      out.push({
        routeId: route.id,
        routeCode: route.code,
        date: route.date,
        stopId: stop.id,
        order: stop.order,
        generatorId: stop.generatorId,
        estimatedKg: stop.estimatedKg,
        status: stop.status,
        windowFrom: stop.windowFrom,
        windowTo: stop.windowTo,
      })
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.order - b.order)
}

/** Produtividade por rota: kg por parada e kg por hora de janela. */
export function routeProductivity(route: Route, weighings: Weighing[]) {
  const weighing = weighings.find((w) => w.routeId === route.id)
  const net = weighing ? netKg(weighing) : 0
  const done = route.stops.filter((s) => s.status === 'coletada').length
  const first = route.stops[0]
  const last = route.stops[route.stops.length - 1]
  const hours = first && last ? Math.max(1, toMinutes(last.windowTo) - toMinutes(first.windowFrom)) / 60 : 1
  return {
    netKg: net,
    stops: route.stops.length,
    doneStops: done,
    kgPerStop: done > 0 ? net / done : 0,
    kgPerHour: net / hours,
    hours,
  }
}

function toMinutes(hhmmValue: string): number {
  const [h, m] = hhmmValue.split(':').map(Number)
  return h * 60 + (m || 0)
}

/** MTRs pendentes de emissão (rascunhos) — o alerta do painel. */
export function draftMtrs(mtrs: Mtr[]): Mtr[] {
  return mtrs.filter((m) => m.status === 'rascunho')
}

export function mtrsOfGenerator(mtrs: Mtr[], generatorId: number): Mtr[] {
  return mtrs.filter((m) => m.generatorId === generatorId).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
}

/** Materiais aceitos, na ordem de fluxo usada no site público. */
const STREAM_ORDER: Stream[] = ['reciclavel', 'organico', 'rejeito', 'perigoso']

export function materialsSorted(materials: Material[]): Material[] {
  return [...materials].sort(
    (a, b) => STREAM_ORDER.indexOf(a.stream) - STREAM_ORDER.indexOf(b.stream) || a.name.localeCompare(b.name)
  )
}

/** Busca livre de material por nome, fluxo ou destino. */
export function searchMaterials(materials: Material[], term: string): Material[] {
  const q = slugify(term)
  if (!q) return materialsSorted(materials)
  return materialsSorted(materials).filter((m) =>
    [m.name, m.stream, m.destination, m.howToPrepare].some((field) => slugify(field).includes(q))
  )
}

/** Geradores por tipo, para o site público e para os filtros da operação. */
export function generatorsByKind(generators: Generator[]) {
  const out = new Map<Generator['kind'], Generator[]>()
  for (const g of generators) {
    const list = out.get(g.kind) ?? []
    list.push(g)
    out.set(g.kind, list)
  }
  return out
}

/** Números de impacto da home — todos derivados, nenhum digitado. */
export function impactStats(ctx: DiversionContext, generators: Generator[], now: number) {
  const range: Range = {
    from: new Date(now - 365 * 86_400_000).toISOString().slice(0, 10),
    to: new Date(now).toISOString().slice(0, 10),
  }
  const diversion = diversionRate(ctx, range)
  return {
    totalKg: diversion.totalKg,
    divertedKg: diversion.divertedKg,
    rate: diversion.rate,
    co2Kg: co2Avoided(ctx, range),
    clients: generators.filter((g) => g.active).length,
  }
}
