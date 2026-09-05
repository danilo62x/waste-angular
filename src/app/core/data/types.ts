// Domínio de coleta seletiva e destinação de resíduos.
//
// Os cinco pontos que dão identidade ao vertical estão aqui e em `query.ts`:
// capacidade da rota, pesagem com tara, MTR, desvio de aterro e preço por
// material que pode ser negativo (a empresa paga ao gerador).

/** Classe do resíduo pela NBR 10004. */
export type WasteClass = 'I' | 'II-A' | 'II-B'

/** Fluxo de destinação do material. */
export type Stream = 'reciclavel' | 'organico' | 'rejeito' | 'perigoso'

export type PickupStatus = 'solicitada' | 'agendada' | 'em-rota' | 'coletada' | 'cancelada'
export type RouteStatus = 'planejada' | 'em-curso' | 'concluida'
export type MtrStatus = 'rascunho' | 'emitido' | 'recebido' | 'cancelado'
export type GeneratorKind = 'condominio' | 'escola' | 'industria' | 'comercio' | 'evento'
export type Frequency = 'semanal' | 'quinzenal' | 'mensal' | 'sob-demanda'
export type DestinationKind = 'aterro' | 'triagem' | 'compostagem' | 'coprocessamento'

export interface Material {
  id: number
  slug: string
  name: string
  stream: Stream
  wasteClass: WasteClass
  /**
   * R$ por tonelada. **NEGATIVO = a empresa paga ao gerador** (crédito no
   * acerto do mês); positivo = o gerador paga pela destinação (débito).
   */
  pricePerTon: number
  accepted: boolean
  /** Por que o material não é aceito — só quando `accepted` é falso. */
  refusalReason?: string
  howToPrepare: string
  destination: string
  icon: string
  color: string
  /**
   * kg de CO₂e evitado por kg desviado do aterro. Fator fixo de tabela,
   * sempre citado na tela como estimativa.
   */
  co2FactorPerKg: number
  imageSeed: string
}

export interface Address {
  street: string
  district: string
  city: string
  uf: string
  zip: string
}

export interface Generator {
  id: number
  slug: string
  name: string
  kind: GeneratorKind
  cnpj: string
  contact: string
  email: string
  phone: string
  address: Address
  lat: number
  lng: number
  frequency: Frequency
  materialIds: number[]
  contractSince: string
  active: boolean
  avatarSeed: string
}

export interface Vehicle {
  id: number
  plate: string
  model: string
  /** Peso do veículo vazio, em kg — descontado do bruto na balança. */
  tareKg: number
  /** Capacidade útil de carga, em kg — o teto que a rota não pode estourar. */
  capacityKg: number
  driver: string
  active: boolean
}

export interface Stop {
  id: number
  generatorId: number
  order: number
  /** Janela de atendimento no dia da rota, "HH:mm". */
  windowFrom: string
  windowTo: string
  estimatedKg: number
  status: PickupStatus
  note?: string
}

export interface Route {
  id: number
  code: string
  /** Data da rota, "YYYY-MM-DD". */
  date: string
  vehicleId: number
  driver: string
  status: RouteStatus
  stops: Stop[]
}

export interface WeighingLine {
  materialId: number
  kg: number
}

export interface Weighing {
  id: number
  ticket: string
  routeId: number
  vehicleId: number
  inAt: string
  outAt: string
  grossKg: number
  tareKg: number
  /** Rateio informado pelo operador — pode **não** fechar com o líquido. */
  lines: WeighingLine[]
  operator: string
}

export interface MtrLine {
  materialId: number
  kg: number
  wasteClass: WasteClass
}

export interface Mtr {
  id: number
  number: string
  status: MtrStatus
  issuedAt: string
  generatorId: number | null
  transporterId: number | null
  destinationId: number | null
  lines: MtrLine[]
}

export interface Transporter {
  id: number
  name: string
  cnpj: string
  licenseNumber: string
  licenseUntil: string
}

export interface Destination {
  id: number
  name: string
  cnpj: string
  kind: DestinationKind
  /** Classes que a licença ambiental do destinador autoriza receber. */
  licensedClasses: WasteClass[]
  licenseUntil: string
  city: string
  uf: string
}

/** Solicitação vinda do site público (`/agendar`) ou aberta na operação. */
export interface PickupRequest {
  id: number
  code: string
  /** Cliente já cadastrado, ou `null` quando é um pedido novo do site. */
  generatorId: number | null
  contactName: string
  company: string
  kind: GeneratorKind
  email: string
  phone: string
  city: string
  uf: string
  materialIds: number[]
  estimatedKg: number
  /** Data desejada, "YYYY-MM-DD". */
  preferredDate: string
  windowFrom: string
  windowTo: string
  status: PickupStatus
  note?: string
  createdAt: string
}

// ---- Resultados derivados (`query.ts`) ----------------------------------

export interface LoadPoint {
  order: number
  stopId: number
  generatorId: number
  kg: number
  /** Acumulado até esta parada, inclusive. */
  cumulativeKg: number
  /** Verdadeiro a partir da parada em que o acumulado passou da capacidade. */
  over: boolean
}

export interface RouteLoad {
  total: number
  capacity: number
  /** Ocupação 0..n — passa de 1 quando estoura. */
  ratio: number
  /** Ordem da primeira parada que passou da capacidade, ou `null`. */
  overflowFromOrder: number | null
  /** Quantos kg passaram da capacidade (0 quando cabe). */
  overflowKg: number
  points: LoadPoint[]
}

export interface WeighingCheck {
  /** `grossKg − tareKg`. */
  net: number
  /** Soma do rateio informado pelo operador. */
  declared: number
  /** `declared − net`: positivo = sobra no rateio, negativo = falta. */
  diffKg: number
  /** A mesma diferença em % do líquido. */
  diffPct: number
  /** Verdadeiro quando `|diffPct| <= 1`. */
  ok: boolean
}

/** Um motivo pelo qual o MTR não pode ser emitido, já pronto para o i18n. */
export interface MtrIssue {
  key: string
  params?: Record<string, string | number>
}

export interface MtrValidation {
  ok: boolean
  missing: MtrIssue[]
}

export interface DiversionResult {
  /** kg reciclável + orgânico. */
  divertedKg: number
  /** kg total pesado no período. */
  totalKg: number
  /** `divertedKg / totalKg`, 0 quando não houve pesagem. */
  rate: number
  byStream: Record<Stream, number>
}

export interface SettlementLine {
  materialId: number
  kg: number
  /** `kg / 1000 × pricePerTon`. Negativo = crédito ao gerador. */
  value: number
}

export interface Settlement {
  /** Soma, em módulo, das linhas negativas — o que a empresa paga. */
  credits: number
  /** Soma das linhas positivas — o que o gerador paga. */
  debits: number
  /** `debits − credits`. **Pode ser negativo**, a favor do cliente. */
  total: number
  lines: SettlementLine[]
}

export interface DayTotal {
  date: string
  kg: number
}

export interface Range {
  /** "YYYY-MM-DD" inclusive. */
  from: string
  /** "YYYY-MM-DD" inclusive. */
  to: string
}
