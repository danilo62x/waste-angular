import type {
  Destination,
  Generator,
  Material,
  Mtr,
  MtrLine,
  PickupRequest,
  PickupStatus,
  Route,
  RouteStatus,
  Stop,
  Transporter,
  Vehicle,
  Weighing,
  WeighingLine,
} from './types'

// ---- Imagens ------------------------------------------------------------
// Conjuntos Unsplash curados (IDs já verificados no monorepo). Nada de picsum:
// a semente decide a foto, então a mesma parada/material sempre traz a mesma.

const IMG: Record<string, string[]> = {
  work: [
    '1497366216548-37526070297c',
    '1497366811353-6870744d04b2',
    '1542744173-8e7e53415bb0',
    '1568992687947-868a62a9f521',
    '1521737711867-e3b97375f902',
    '1504384308090-c894fdcc538d',
    '1560264280-88b68371db39',
    '1486312338219-ce68d2c6f44d',
    '1521791136064-7986c2920216',
    '1560472354-b33ff0c44a43',
    '1516321318423-f06f85e504b3',
    '1600880292203-757bb62b4baf',
  ],
  city: ['1477959858617-67f85cf4f1df', '1496568816309-51d7c20e3b21', '1480714378408-67cf0d13bc1b'],
  people: [
    '1500648767791-00dcc994a43e',
    '1494790108377-be9c29b29330',
    '1507003211169-0a1dd7228f2d',
    '1438761681033-6461ffad8d80',
    '1633332755192-727a05c4013d',
    '1573496359142-b8d87734a5a2',
  ],
}

function imgHash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

function imgCategory(seed: string): string {
  const s = seed.toLowerCase()
  if (/avatar|contato|equipe|gerente|motorista|people|person|profile|user/.test(s)) return 'people'
  if (/bairro|cidade|city|condominio|escola|predio|rota|urban|vila/.test(s)) return 'city'
  return 'work'
}

function unsplash(id: string, w: number, h: number): string {
  return `https://images.unsplash.com/photo-${id}?w=${w}&h=${h}&fit=crop&q=70&auto=format`
}

/** URL determinística por semente — capas, materiais e avatares de contato. */
export function wsImage(seed: string, w = 960, h = 640): string {
  const ids = IMG[imgCategory(seed)]
  return unsplash(ids[imgHash('ws-' + seed) % ids.length], w, h)
}

const av = (seed: string) => unsplash(IMG.people[imgHash('ws-av-' + seed) % IMG.people.length], 120, 120)

// ---- Semente determinística --------------------------------------------

/** Gerador pseudoaleatório determinístico — a mesma semente, os mesmos dados. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function () {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---- Datas --------------------------------------------------------------
// `BASE` é resolvido UMA vez: nenhuma derivação chama `Date.now()` de novo, e
// as datas do dataset continuam coerentes em qualquer dia da demonstração.

export const BASE = Date.now()

const DAY_MS = 86_400_000

function startOfDay(ms: number): number {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export const TODAY_MS = startOfDay(BASE)

/** "YYYY-MM-DD" deslocado em dias a partir de hoje. */
export function ymd(offsetDays: number): string {
  const d = new Date(TODAY_MS + offsetDays * DAY_MS)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** ISO completo no dia deslocado, na hora e minuto pedidos. */
function iso(offsetDays: number, hour = 9, minute = 0): string {
  const d = new Date(TODAY_MS + offsetDays * DAY_MS)
  d.setHours(hour, minute, 0, 0)
  return d.toISOString()
}

const hhmm = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`

// ---- Materiais ----------------------------------------------------------
// Preço NEGATIVO = a empresa paga ao gerador. Dois materiais nesse caso
// (papelão e alumínio) e um recusado (isopor).

export const MATERIALS: Material[] = [
  {
    id: 1,
    slug: 'papelao',
    name: 'Papelão ondulado',
    stream: 'reciclavel',
    wasteClass: 'II-B',
    pricePerTon: -380,
    accepted: true,
    howToPrepare: 'Desmontar as caixas, tirar fitas e etiquetas plásticas e manter seco, longe da área de orgânico.',
    destination: 'Central de Triagem Vila Sul — prensa e venda para papeleira',
    icon: 'box',
    color: '#a1702f',
    co2FactorPerKg: 1.1,
    imageSeed: 'material-papelao',
  },
  {
    id: 2,
    slug: 'aluminio',
    name: 'Latas de alumínio',
    stream: 'reciclavel',
    wasteClass: 'II-B',
    pricePerTon: -4200,
    accepted: true,
    howToPrepare: 'Esvaziar, amassar e juntar em bag separado. Não misturar com lata de aço (imã gruda no aço).',
    destination: 'Central de Triagem Vila Sul — enfardamento e venda direta à fundição',
    icon: 'layers',
    color: '#98a2b3',
    co2FactorPerKg: 8.9,
    imageSeed: 'material-aluminio',
  },
  {
    id: 3,
    slug: 'pet',
    name: 'PET transparente',
    stream: 'reciclavel',
    wasteClass: 'II-B',
    pricePerTon: 60,
    accepted: true,
    howToPrepare: 'Enxaguar, escorrer e amassar no sentido do comprimento. Tampa e rótulo podem ir junto.',
    destination: 'Central de Triagem Vila Sul — moagem e flake',
    icon: 'package',
    color: '#0ba5ec',
    co2FactorPerKg: 2.2,
    imageSeed: 'material-pet',
  },
  {
    id: 4,
    slug: 'plastico-misto',
    name: 'Plástico misto (PEAD/PP)',
    stream: 'reciclavel',
    wasteClass: 'II-B',
    pricePerTon: 120,
    accepted: true,
    howToPrepare: 'Sem resto de comida e sem óleo. Baldes e potes empilhados ocupam menos caçamba.',
    destination: 'Central de Triagem Vila Sul — separação por resina',
    icon: 'package',
    color: '#7a5af8',
    co2FactorPerKg: 1.6,
    imageSeed: 'material-plastico',
  },
  {
    id: 5,
    slug: 'vidro',
    name: 'Vidro de embalagem',
    stream: 'reciclavel',
    wasteClass: 'II-B',
    pricePerTon: 210,
    accepted: true,
    howToPrepare: 'Inteiro sempre que possível, em caixa rígida. Vidro plano e espelho vão em coleta à parte.',
    destination: 'Central de Triagem Vila Sul — caco limpo para vidraria',
    icon: 'gem',
    color: '#12b76a',
    co2FactorPerKg: 0.6,
    imageSeed: 'material-vidro',
  },
  {
    id: 6,
    slug: 'sucata-ferrosa',
    name: 'Sucata ferrosa',
    stream: 'reciclavel',
    wasteClass: 'II-B',
    pricePerTon: 90,
    accepted: true,
    howToPrepare: 'Peças limpas, sem óleo e sem resíduo químico agarrado. Cilindro pressurizado não entra.',
    destination: 'Central de Triagem Vila Sul — corte e venda para siderúrgica',
    icon: 'wrench',
    color: '#667085',
    co2FactorPerKg: 1.8,
    imageSeed: 'material-sucata',
  },
  {
    id: 7,
    slug: 'organico',
    name: 'Orgânico de cozinha',
    stream: 'organico',
    wasteClass: 'II-A',
    pricePerTon: 240,
    accepted: true,
    howToPrepare: 'Em bombona com tampa, sem líquido livre e sem embalagem. Guardanapo sujo pode ir junto.',
    destination: 'Compostagem Terra Boa — leira estática aerada, 90 dias',
    icon: 'sparkles',
    color: '#38b872',
    co2FactorPerKg: 0.5,
    imageSeed: 'material-organico',
  },
  {
    id: 8,
    slug: 'poda',
    name: 'Poda e resíduo verde',
    stream: 'organico',
    wasteClass: 'II-A',
    pricePerTon: 160,
    accepted: true,
    howToPrepare: 'Galho cortado em até 1,2 m e amarrado. Terra e pedra junto reprovam a carga.',
    destination: 'Compostagem Terra Boa — triturador e estruturante de leira',
    icon: 'brush',
    color: '#14663a',
    co2FactorPerKg: 0.4,
    imageSeed: 'material-poda',
  },
  {
    id: 9,
    slug: 'rejeito',
    name: 'Rejeito',
    stream: 'rejeito',
    wasteClass: 'II-A',
    pricePerTon: 420,
    accepted: true,
    howToPrepare: 'Só o que não tem reciclagem nem compostagem: papel higiênico, fralda, esponja, adesivo.',
    destination: 'Aterro Sanitário Serra Azul — célula licenciada',
    icon: 'trash',
    color: '#667085',
    co2FactorPerKg: 0,
    imageSeed: 'material-rejeito',
  },
  {
    id: 10,
    slug: 'eletronico',
    name: 'Eletroeletrônico (REEE)',
    stream: 'perigoso',
    wasteClass: 'I',
    pricePerTon: 1450,
    accepted: true,
    howToPrepare: 'Sem bateria solta e sem cartucho de tinta furado. Monitor de tubo é agendado à parte.',
    destination: 'Recicla Perigosos Ambiental — desmanche com controle de placa',
    icon: 'cpu',
    color: '#f79009',
    co2FactorPerKg: 0.9,
    imageSeed: 'material-eletronico',
  },
  {
    id: 11,
    slug: 'lampada',
    name: 'Lâmpada fluorescente',
    stream: 'perigoso',
    wasteClass: 'I',
    pricePerTon: 2100,
    accepted: true,
    howToPrepare: 'Inteira, na caixa de origem ou em tubo de papelão. Quebrada vira resíduo com mercúrio livre.',
    destination: 'Recicla Perigosos Ambiental — descontaminação e recuperação de mercúrio',
    icon: 'zap',
    color: '#f04438',
    co2FactorPerKg: 0.3,
    imageSeed: 'material-lampada',
  },
  {
    id: 12,
    slug: 'isopor',
    name: 'Isopor (EPS) sujo',
    stream: 'rejeito',
    wasteClass: 'II-A',
    pricePerTon: 0,
    accepted: false,
    refusalReason:
      'Nenhum destinador da região recebe EPS com resto de alimento ou gordura: o custo de lavagem passa do valor do material. Isopor limpo e seco é aceito em ponto de entrega voluntária.',
    howToPrepare: 'Se estiver limpo e seco, leve ao PEV do bairro. Sujo, vai no rejeito comum.',
    destination: 'Não coletamos — orientamos o descarte',
    icon: 'ban',
    color: '#d0d5dd',
    co2FactorPerKg: 0,
    imageSeed: 'material-isopor',
  },
]

// ---- Veículos -----------------------------------------------------------

export const VEHICLES: Vehicle[] = [
  {
    id: 1,
    plate: 'ATC-4H21',
    model: 'Compactador 15 m³',
    tareKg: 9800,
    capacityKg: 7200,
    driver: 'Wagner Peçanha',
    active: true,
  },
  {
    id: 2,
    plate: 'BRM-2C09',
    model: 'Baú seco 8 t',
    tareKg: 6400,
    capacityKg: 8000,
    driver: 'Cleber Antunes',
    active: true,
  },
  {
    id: 3,
    plate: 'CTP-7J55',
    model: 'Poliguindaste caçamba',
    tareKg: 8900,
    capacityKg: 6000,
    driver: 'Marcos Tenório',
    active: true,
  },
  {
    id: 4,
    plate: 'DVL-1A70',
    model: 'VUC 3/4 baú',
    tareKg: 3200,
    capacityKg: 3500,
    driver: 'Íris Camargo',
    active: true,
  },
  {
    id: 5,
    plate: 'EQN-9F32',
    model: 'Roll-on 20 m³',
    tareKg: 10200,
    capacityKg: 9000,
    driver: 'Sebastião Rocha',
    active: true,
  },
  {
    id: 6,
    plate: 'FKS-5D18',
    model: 'Furgão perigosos',
    tareKg: 2600,
    capacityKg: 2000,
    driver: 'Nádia Bezerra',
    active: false,
  },
]

// ---- Destinadores e transportadores ------------------------------------

export const DESTINATIONS: Destination[] = [
  {
    id: 1,
    name: 'Central de Triagem Vila Sul',
    cnpj: '11.482.905/0001-30',
    kind: 'triagem',
    licensedClasses: ['II-A', 'II-B'],
    licenseUntil: ymd(243),
    city: 'São Paulo',
    uf: 'SP',
  },
  {
    id: 2,
    name: 'Compostagem Terra Boa',
    cnpj: '19.774.318/0001-05',
    kind: 'compostagem',
    licensedClasses: ['II-A'],
    licenseUntil: ymd(311),
    city: 'Mairiporã',
    uf: 'SP',
  },
  {
    id: 3,
    name: 'Aterro Sanitário Serra Azul',
    cnpj: '05.263.740/0001-88',
    kind: 'aterro',
    licensedClasses: ['II-A', 'II-B'],
    licenseUntil: ymd(522),
    city: 'Caieiras',
    uf: 'SP',
  },
  {
    id: 4,
    name: 'Recicla Perigosos Ambiental',
    cnpj: '27.019.556/0001-41',
    kind: 'coprocessamento',
    licensedClasses: ['I', 'II-A'],
    // Licença vencendo: o painel avisa antes de a emissão travar.
    licenseUntil: ymd(26),
    city: 'Guarulhos',
    uf: 'SP',
  },
  {
    id: 5,
    name: 'Coprocessamento Cimento Norte',
    cnpj: '33.640.127/0001-19',
    kind: 'coprocessamento',
    licensedClasses: ['I', 'II-A', 'II-B'],
    // Já vencida: qualquer MTR novo para cá é recusado com o motivo na tela.
    licenseUntil: ymd(-9),
    city: 'Cajamar',
    uf: 'SP',
  },
]

export const TRANSPORTERS: Transporter[] = [
  {
    id: 1,
    name: 'Ciclo Ambiental Ltda.',
    cnpj: '42.117.803/0001-62',
    licenseNumber: 'CADRI 118.4402',
    licenseUntil: ymd(398),
  },
  {
    id: 2,
    name: 'Translix Transportes',
    cnpj: '16.905.442/0001-77',
    licenseNumber: 'CADRI 097.2210',
    licenseUntil: ymd(154),
  },
  {
    id: 3,
    name: 'Rodoverde Coletas',
    cnpj: '24.338.019/0001-04',
    licenseNumber: 'CADRI 132.7781',
    licenseUntil: ymd(61),
  },
]

/**
 * A própria empresa do template — é o transportador de id 1, repetido aqui com
 * o resto do cadastro que a tela de Configurações edita. A tolerância é a mesma
 * regra de `weighingCheck`: acima dela o bilhete fica pendente de conferência.
 */
export const COMPANY = {
  name: TRANSPORTERS[0].name,
  cnpj: TRANSPORTERS[0].cnpj,
  address: 'Av. Marginal Tietê, 2.480 — Vila Leopoldina',
  city: 'São Paulo / SP',
  site: 'https://ciclo.com.br',
  /** Tolerância do rateio da balança, em pontos percentuais. */
  tolerancePct: 1,
}

// ---- Geradores ----------------------------------------------------------

interface GenSeed {
  name: string
  kind: Generator['kind']
  district: string
  street: string
  city: string
  contact: string
  freq: Generator['frequency']
  materials: number[]
  since: number
  active?: boolean
}

const GEN_SEEDS: GenSeed[] = [
  {
    name: 'Condomínio Jardim Aurora',
    kind: 'condominio',
    district: 'Vila Mariana',
    street: 'Rua Domingos de Morais, 1420',
    city: 'São Paulo',
    contact: 'Sandra Vilela',
    freq: 'semanal',
    materials: [1, 3, 5, 7, 9],
    since: -980,
  },
  {
    name: 'Residencial Parque das Cerejeiras',
    kind: 'condominio',
    district: 'Santana',
    street: 'Av. Braz Leme, 780',
    city: 'São Paulo',
    contact: 'Otávio Bandeira',
    freq: 'semanal',
    materials: [1, 2, 3, 7, 9],
    since: -860,
  },
  {
    name: 'Edifício Solar do Ipê',
    kind: 'condominio',
    district: 'Perdizes',
    street: 'Rua Cardoso de Almeida, 512',
    city: 'São Paulo',
    contact: 'Lúcia Prado',
    freq: 'quinzenal',
    materials: [1, 3, 4, 9],
    since: -742,
  },
  {
    name: 'Condomínio Vila Verde',
    kind: 'condominio',
    district: 'Butantã',
    street: 'Rua Alvarenga, 2210',
    city: 'São Paulo',
    contact: 'Rogério Maués',
    freq: 'semanal',
    materials: [1, 3, 5, 7, 8, 9],
    since: -690,
  },
  {
    name: 'Residencial Alto da Boa Vista',
    kind: 'condominio',
    district: 'Santo Amaro',
    street: 'Rua Nova York, 305',
    city: 'São Paulo',
    contact: 'Beatriz Nogueira',
    freq: 'quinzenal',
    materials: [1, 3, 9],
    since: -655,
  },
  {
    name: 'Condomínio Portal do Sol',
    kind: 'condominio',
    district: 'Tatuapé',
    street: 'Rua Serra de Bragança, 1180',
    city: 'São Paulo',
    contact: 'Hélio Barreto',
    freq: 'semanal',
    materials: [1, 2, 3, 5, 9],
    since: -604,
  },
  {
    name: 'Edifício Mirante Norte',
    kind: 'condominio',
    district: 'Tucuruvi',
    street: 'Av. Tucuruvi, 640',
    city: 'São Paulo',
    contact: 'Cássia Belmiro',
    freq: 'quinzenal',
    materials: [1, 3, 7, 9],
    since: -560,
  },
  {
    name: 'Condomínio Recanto dos Pinheiros',
    kind: 'condominio',
    district: 'Pinheiros',
    street: 'Rua Teodoro Sampaio, 2350',
    city: 'São Paulo',
    contact: 'Vinícius Barroso',
    freq: 'semanal',
    materials: [1, 2, 3, 4, 9],
    since: -498,
  },
  {
    name: 'EMEF Professor Anísio Teixeira',
    kind: 'escola',
    district: 'Ipiranga',
    street: 'Rua Bom Pastor, 1015',
    city: 'São Paulo',
    contact: 'Marta Siqueira',
    freq: 'semanal',
    materials: [1, 3, 7, 9],
    since: -1120,
  },
  {
    name: 'Colégio Sagrado Coração',
    kind: 'escola',
    district: 'Higienópolis',
    street: 'Rua Maranhão, 88',
    city: 'São Paulo',
    contact: 'Padre Eugênio Rossi',
    freq: 'semanal',
    materials: [1, 3, 5, 7, 9, 10],
    since: -1005,
  },
  {
    name: 'Escola Técnica Norte',
    kind: 'escola',
    district: 'Casa Verde',
    street: 'Av. Ordem e Progresso, 430',
    city: 'São Paulo',
    contact: 'Ademir Fontes',
    freq: 'quinzenal',
    materials: [1, 3, 6, 9, 10],
    since: -880,
  },
  {
    name: 'Creche Municipal Girassol',
    kind: 'escola',
    district: 'Cidade Ademar',
    street: 'Rua Amador Bueno, 76',
    city: 'São Paulo',
    contact: 'Regina Amorim',
    freq: 'semanal',
    materials: [1, 3, 7, 9],
    since: -770,
  },
  {
    name: 'Instituto Educacional Aurora',
    kind: 'escola',
    district: 'Moema',
    street: 'Al. dos Anapurus, 1290',
    city: 'São Paulo',
    contact: 'Carolina Leitão',
    freq: 'semanal',
    materials: [1, 2, 3, 7, 9, 11],
    since: -612,
  },
  {
    name: 'Faculdade Integrada Leste',
    kind: 'escola',
    district: 'Penha',
    street: 'Rua Cel. Rodovalho, 205',
    city: 'São Paulo',
    contact: 'Prof. Jonas Ferrari',
    freq: 'semanal',
    materials: [1, 3, 4, 9, 10],
    since: -540,
  },
  {
    name: 'Colégio Vila do Saber',
    kind: 'escola',
    district: 'Lapa',
    street: 'Rua Guaicurus, 1470',
    city: 'São Paulo',
    contact: 'Denise Falcão',
    freq: 'quinzenal',
    materials: [1, 3, 5, 9],
    since: -430,
  },
  {
    name: 'Metalúrgica Prisma S.A.',
    kind: 'industria',
    district: 'Distrito Industrial',
    street: 'Av. das Indústrias, 4200',
    city: 'Guarulhos',
    contact: 'Eng. Paulo Verissimo',
    freq: 'semanal',
    materials: [1, 6, 9, 10, 11],
    since: -1280,
  },
  {
    name: 'Plásticos Aurora Indústria',
    kind: 'industria',
    district: 'Jardim Arujá',
    street: 'Rod. Presidente Dutra, km 218',
    city: 'Arujá',
    contact: 'Cristina Delgado',
    freq: 'semanal',
    materials: [1, 3, 4, 9],
    since: -1140,
  },
  {
    name: 'Gráfica Nova Impressão',
    kind: 'industria',
    district: 'Barra Funda',
    street: 'Rua Vitorino Carmilo, 620',
    city: 'São Paulo',
    contact: 'Anderson Kruger',
    freq: 'semanal',
    materials: [1, 4, 9, 10],
    since: -1020,
  },
  {
    name: 'Laticínios Serra Branca',
    kind: 'industria',
    district: 'Zona Rural',
    street: 'Estrada do Pinhal, km 6',
    city: 'Mairiporã',
    contact: 'Ivo Tramontina',
    freq: 'semanal',
    materials: [1, 3, 7, 9],
    since: -940,
  },
  {
    name: 'Química Bandeirante Ltda.',
    kind: 'industria',
    district: 'Cumbica',
    street: 'Av. Papa João XXIII, 1580',
    city: 'Guarulhos',
    contact: 'Dra. Renata Sayão',
    freq: 'quinzenal',
    materials: [6, 9, 10, 11],
    since: -880,
  },
  {
    name: 'Móveis Carvalho Indústria',
    kind: 'industria',
    district: 'Vila Guilherme',
    street: 'Rua Cel. Marques Ribeiro, 300',
    city: 'São Paulo',
    contact: 'Sérgio Carvalho',
    freq: 'quinzenal',
    materials: [1, 6, 8, 9],
    since: -815,
  },
  {
    name: 'Têxtil Rio Claro',
    kind: 'industria',
    district: 'Vila Leopoldina',
    street: 'Rua Carlos Weber, 1140',
    city: 'São Paulo',
    contact: 'Priscila Matos',
    freq: 'semanal',
    materials: [1, 4, 9],
    since: -700,
  },
  {
    name: 'Frigorífico Vale do Sol',
    kind: 'industria',
    district: 'Jardim Presidente',
    street: 'Av. Marginal, 90',
    city: 'Cajamar',
    contact: 'Wanderley Pontes',
    freq: 'semanal',
    materials: [1, 7, 9],
    since: -620,
  },
  {
    name: 'Eletrônica Delta Fabril',
    kind: 'industria',
    district: 'Bonsucesso',
    street: 'Rua das Prensas, 55',
    city: 'Guarulhos',
    contact: 'Tiago Mendonça',
    freq: 'quinzenal',
    materials: [1, 6, 9, 10, 11],
    since: -505,
  },
  {
    name: 'Supermercado Bom Preço Centro',
    kind: 'comercio',
    district: 'Sé',
    street: 'Rua Direita, 210',
    city: 'São Paulo',
    contact: 'Elaine Torquato',
    freq: 'semanal',
    materials: [1, 2, 3, 5, 7, 9],
    since: -1180,
  },
  {
    name: 'Restaurante Casa do Alecrim',
    kind: 'comercio',
    district: 'Itaim Bibi',
    street: 'Rua Jerônimo da Veiga, 402',
    city: 'São Paulo',
    contact: 'Chef Bruno Sartori',
    freq: 'semanal',
    materials: [1, 5, 7, 9],
    since: -1050,
  },
  {
    name: 'Padaria Estrela do Norte',
    kind: 'comercio',
    district: 'Vila Guilherme',
    street: 'Av. Guilherme Cotching, 900',
    city: 'São Paulo',
    contact: 'Nilton Ferraz',
    freq: 'semanal',
    materials: [1, 3, 7, 9],
    since: -960,
  },
  {
    name: 'Hortifruti Vila Rica',
    kind: 'comercio',
    district: 'Vila Rica',
    street: 'Rua João Boemer, 118',
    city: 'São Paulo',
    contact: 'Josefa Andrade',
    freq: 'semanal',
    materials: [1, 7, 8, 9],
    since: -845,
  },
  {
    name: 'Shopping Praça Central',
    kind: 'comercio',
    district: 'Centro',
    street: 'Av. Paulista, 2100',
    city: 'São Paulo',
    contact: 'Gerência de Facilities',
    freq: 'semanal',
    materials: [1, 2, 3, 4, 5, 7, 9, 10],
    since: -790,
  },
  {
    name: 'Farmácia Rede Cuidar',
    kind: 'comercio',
    district: 'Bela Vista',
    street: 'Rua Treze de Maio, 1502',
    city: 'São Paulo',
    contact: 'Farm. Alice Bragança',
    freq: 'quinzenal',
    materials: [1, 3, 9, 11],
    since: -690,
  },
  {
    name: 'Auto Center Roda Livre',
    kind: 'comercio',
    district: 'Jabaquara',
    street: 'Av. Engenheiro Armando, 355',
    city: 'São Paulo',
    contact: 'Gilmar Peixoto',
    freq: 'quinzenal',
    materials: [6, 9, 10],
    since: -580,
  },
  {
    name: 'Hotel Serra Palace',
    kind: 'comercio',
    district: 'Jardins',
    street: 'Al. Santos, 1440',
    city: 'São Paulo',
    contact: 'Governança — Alba Ruiz',
    freq: 'semanal',
    materials: [1, 3, 5, 7, 9, 11],
    since: -470,
  },
  {
    name: 'Livraria e Café Página Viva',
    kind: 'comercio',
    district: 'Vila Madalena',
    street: 'Rua Harmonia, 610',
    city: 'São Paulo',
    contact: 'Marcelo Tinoco',
    freq: 'quinzenal',
    materials: [1, 3, 7, 9],
    since: -360,
    active: false,
  },
  {
    name: 'Festival Cidade Limpa',
    kind: 'evento',
    district: 'Parque do Ibirapuera',
    street: 'Portão 3 — Av. Pedro Álvares Cabral',
    city: 'São Paulo',
    contact: 'Produção — Kelly Damasceno',
    freq: 'sob-demanda',
    materials: [1, 2, 3, 5, 7, 9],
    since: -300,
  },
  {
    name: 'Feira Agro Norte',
    kind: 'evento',
    district: 'Anhembi',
    street: 'Av. Olavo Fontoura, 1209',
    city: 'São Paulo',
    contact: 'Ricardo Amantéa',
    freq: 'sob-demanda',
    materials: [1, 3, 7, 8, 9],
    since: -240,
  },
  {
    name: 'Congresso de Engenharia Ambiental',
    kind: 'evento',
    district: 'Vila Olímpia',
    street: 'Rua Fidêncio Ramos, 302',
    city: 'São Paulo',
    contact: 'Secretaria — Yara Lobo',
    freq: 'sob-demanda',
    materials: [1, 3, 9],
    since: -180,
  },
  {
    name: 'Corrida Solidária Zona Leste',
    kind: 'evento',
    district: 'Itaquera',
    street: 'Av. Radial Leste, s/n',
    city: 'São Paulo',
    contact: 'Coord. Emerson Vidal',
    freq: 'sob-demanda',
    materials: [3, 9],
    since: -120,
  },
  {
    name: 'Réveillon Praça da Bandeira',
    kind: 'evento',
    district: 'Centro',
    street: 'Praça da Bandeira, s/n',
    city: 'São Paulo',
    contact: 'Prefeitura — Núcleo de Eventos',
    freq: 'sob-demanda',
    materials: [1, 3, 5, 9],
    since: -60,
    active: false,
  },
]

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

const genRng = mulberry32(0x1c10)

export const GENERATORS: Generator[] = GEN_SEEDS.map((s, i) => {
  const n = i + 1
  const digits = (len: number, salt: number) =>
    String(Math.floor(genRng() * Math.pow(10, len)) + salt)
      .padStart(len, '0')
      .slice(0, len)
  return {
    id: n,
    slug: slugify(s.name),
    name: s.name,
    kind: s.kind,
    cnpj: `${digits(2, 10)}.${digits(3, 100)}.${digits(3, 100)}/0001-${digits(2, 10)}`,
    contact: s.contact,
    email: `${slugify(s.contact).split('-')[0]}@${slugify(s.name).split('-').slice(0, 2).join('')}.com.br`,
    phone: `(11) ${3000 + Math.floor(genRng() * 6999)}-${1000 + Math.floor(genRng() * 8999)}`,
    address: {
      street: s.street,
      district: s.district,
      city: s.city,
      uf: 'SP',
      zip: `0${1000 + Math.floor(genRng() * 8999)}-${100 + Math.floor(genRng() * 899)}`,
    },
    // Coordenadas esquemáticas em torno da capital — usadas só pelo mapa em SVG.
    lat: Number((-23.55 + (genRng() - 0.5) * 0.34).toFixed(5)),
    lng: Number((-46.63 + (genRng() - 0.5) * 0.42).toFixed(5)),
    frequency: s.freq,
    materialIds: s.materials,
    contractSince: ymd(s.since),
    active: s.active ?? true,
    avatarSeed: `contato-${slugify(s.contact)}`,
  }
})

// ---- Rotas --------------------------------------------------------------
// 45 rotas cobrindo 60 dias. A rota do dia seguinte com o VUC (capacidade
// 3 500 kg) estoura de propósito a partir da 5ª parada.

const OVERFLOW_ROUTE_INDEX = 41

function routeStatusFor(offsetDays: number): RouteStatus {
  if (offsetDays < 0) return 'concluida'
  if (offsetDays === 0) return 'em-curso'
  return 'planejada'
}

function stopStatusFor(routeStatus: RouteStatus, idx: number, r: number): PickupStatus {
  if (routeStatus === 'concluida') return r < 0.05 ? 'cancelada' : 'coletada'
  if (routeStatus === 'em-curso') {
    if (idx < 2) return 'coletada'
    if (idx === 2) return 'em-rota'
    return 'agendada'
  }
  return 'agendada'
}

const routeRng = mulberry32(0x5eed)

export const ROUTES: Route[] = (() => {
  const list: Route[] = []
  let stopId = 1
  // 45 rotas entre D-55 e D+4, mais ou menos uma a cada 1,3 dia.
  for (let i = 0; i < 45; i++) {
    const offset = -55 + Math.round((i * 59) / 44)
    const vehicle = VEHICLES[i % 5]
    const status = routeStatusFor(offset)
    const isOverflow = i === OVERFLOW_ROUTE_INDEX
    const stopCount = isOverflow ? 6 : 4 + Math.floor(routeRng() * 5)
    const stops: Stop[] = []
    const used = new Set<number>()

    // Pesos fixos da rota que estoura — o caso ruim precisa ser reprodutível.
    const overflowKgs = [700, 820, 640, 910, 780, 520]

    for (let s = 0; s < stopCount; s++) {
      let gi = Math.floor(routeRng() * GENERATORS.length)
      let guard = 0
      while ((used.has(gi) || !GENERATORS[gi].active) && guard < 60) {
        gi = (gi + 1) % GENERATORS.length
        guard++
      }
      used.add(gi)
      const startHour = 7 + Math.floor(s * 1.5)
      const startMin = s % 2 === 0 ? 0 : 30
      const kg = isOverflow
        ? overflowKgs[s]
        : Math.round((160 + routeRng() * (vehicle.capacityKg / stopCount) * 1.12) / 10) * 10
      stops.push({
        id: stopId++,
        generatorId: GENERATORS[gi].id,
        order: s + 1,
        windowFrom: hhmm(startHour, startMin),
        windowTo: hhmm(startHour + 1, startMin + 30 > 59 ? 0 : startMin + 30),
        estimatedKg: kg,
        status: stopStatusFor(status, s, routeRng()),
        note: routeRng() < 0.18 ? 'Portaria só libera o caminhão pela rampa dos fundos.' : undefined,
      })
    }

    list.push({
      id: i + 1,
      code: `RT-${String(i + 1).padStart(4, '0')}`,
      date: ymd(offset),
      vehicleId: vehicle.id,
      driver: vehicle.driver,
      status,
      stops,
    })
  }
  // A rota que estoura sai com o VUC, o veículo de menor capacidade.
  const over = list[OVERFLOW_ROUTE_INDEX]
  over.vehicleId = 4
  over.driver = VEHICLES[3].driver
  return list
})()

// ---- Pesagens -----------------------------------------------------------
// Uma pesagem por rota concluída ou em curso. A do bilhete marcado tem
// divergência de exatamente −3,4% entre o rateio e o líquido da balança.

const DIVERGENT_TICKET = 'BL-2418'

const weighRng = mulberry32(0xba1a)

export const WEIGHINGS: Weighing[] = (() => {
  const list: Weighing[] = []
  let id = 1
  for (const route of ROUTES) {
    if (route.status === 'planejada') continue
    const vehicle = VEHICLES.find((v) => v.id === route.vehicleId)!
    const collected = route.stops.filter((s) => s.status === 'coletada')
    if (!collected.length) continue

    // Rota cheia costuma render duas viagens à balança no mesmo dia: a
    // primeira leva o grosso, a segunda o que sobrou depois da descarga.
    const trips = route.stops.length >= 6 && route.status === 'concluida' ? 2 : 1

    for (let trip = 0; trip < trips; trip++) {
      // O líquido real fica perto do estimado, com a variação normal de balança.
      const estimated = collected.reduce((acc, s) => acc + s.estimatedKg, 0)
      const share = trips === 1 ? 1 : trip === 0 ? 0.68 : 0.32
      const net = Math.max(120, Math.round((estimated * share * (0.9 + weighRng() * 0.2)) / 10) * 10)

      // Materiais possíveis: os contratados pelos geradores atendidos.
      const materialIds = new Set<number>()
      for (const stop of collected) {
        const gen = GENERATORS.find((g) => g.id === stop.generatorId)
        gen?.materialIds.forEach((m) => materialIds.add(m))
      }
      const ids = [...materialIds].filter((m) => MATERIALS.find((x) => x.id === m)?.accepted)
      const chosen = ids.length ? ids : [1, 3, 9]

      const weights = chosen.map(() => 0.15 + weighRng())
      const sum = weights.reduce((a, b) => a + b, 0)
      let lines: WeighingLine[] = chosen.map((materialId, i) => ({
        materialId,
        kg: Math.round((net * weights[i]) / sum / 5) * 5,
      }))
      // Ajuste no maior item para o rateio fechar exatamente com o líquido.
      const declared = lines.reduce((a, l) => a + l.kg, 0)
      const biggest = lines.reduce((a, b) => (b.kg > a.kg ? b : a), lines[0])
      biggest.kg += net - declared
      lines = lines.filter((l) => l.kg > 0)
      if (!lines.length) lines = [{ materialId: chosen[0], kg: net }]

      const ticket = `BL-${String(2400 + id).padStart(4, '0')}`
      const inHour = 7 + trip * 5 + Math.floor(weighRng() * 3)
      const dayOffset = Math.round((new Date(`${route.date}T12:00:00`).getTime() - TODAY_MS) / DAY_MS)

      list.push({
        id,
        ticket,
        routeId: route.id,
        vehicleId: vehicle.id,
        inAt: iso(dayOffset, inHour, 10),
        outAt: iso(dayOffset, inHour + (trips === 1 ? 6 : 3), 40),
        grossKg: net + vehicle.tareKg,
        tareKg: vehicle.tareKg,
        lines,
        operator: id % 2 === 0 ? 'Denise Aparecida' : 'Jefferson Melo',
      })
      id++
    }
  }

  // ---- O caso ruim da tela de conferência -------------------------------
  // Bruto 14 800 − tara 9 800 = 5 000 kg de líquido; o operador rateou
  // 4 830 kg. Faltam 170 kg, exatamente −3,4% — acima da tolerância de 1%.
  const bad = list.find((w) => w.ticket === DIVERGENT_TICKET) ?? list[Math.min(6, list.length - 1)]
  bad.vehicleId = 1
  bad.tareKg = 9800
  bad.grossKg = 14800
  bad.lines = [
    { materialId: 1, kg: 1620 },
    { materialId: 3, kg: 860 },
    { materialId: 5, kg: 540 },
    { materialId: 7, kg: 1180 },
    { materialId: 9, kg: 630 },
  ]
  return list
})()

/** Bilhete que sai fora da tolerância — a tela de conferência abre nele. */
export const DIVERGENT_WEIGHING_TICKET = (() => {
  const bad = WEIGHINGS.find((w) => w.grossKg === 14800 && w.tareKg === 9800)
  return bad ? bad.ticket : (WEIGHINGS[0]?.ticket ?? '')
})()

// ---- MTRs ---------------------------------------------------------------
// 40 manifestos em todos os status, com 2 rascunhos que NÃO podem ser
// emitidos: um sem destinador e sem kg, outro com classe fora da licença.

const mtrRng = mulberry32(0x117a)

function destinationFor(materialId: number): number {
  const material = MATERIALS.find((m) => m.id === materialId)!
  if (material.stream === 'perigoso') return 4
  if (material.stream === 'organico') return 2
  if (material.stream === 'rejeito') return 3
  return 1
}

export const MTRS: Mtr[] = (() => {
  const list: Mtr[] = []
  const done = WEIGHINGS.filter((w) => {
    const route = ROUTES.find((r) => r.id === w.routeId)
    return route?.status === 'concluida'
  })

  for (let i = 0; i < 38; i++) {
    // Espalha os manifestos por todo o período, e não só pelas rotas mais antigas:
    // é isso que faz aparecer manifesto emitido, recebido e cancelado ao mesmo tempo.
    const weighing = done[Math.min(done.length - 1, Math.floor((i / 38) * done.length))]
    const route = ROUTES.find((r) => r.id === weighing.routeId)!
    const stop = route.stops.find((s) => s.status === 'coletada') ?? route.stops[0]
    const dayOffset = Math.round((new Date(`${route.date}T12:00:00`).getTime() - TODAY_MS) / DAY_MS)

    const picked = weighing.lines.slice(0, 1 + Math.floor(mtrRng() * 2))
    const lines: MtrLine[] = picked.map((l) => {
      const material = MATERIALS.find((m) => m.id === l.materialId)!
      return {
        materialId: l.materialId,
        kg: Math.max(20, Math.round(l.kg / 2)),
        wasteClass: material.wasteClass,
      }
    })

    const r = mtrRng()
    const status: Mtr['status'] =
      r < 0.09 ? 'cancelado' : dayOffset < -14 ? 'recebido' : r < 0.45 ? 'recebido' : 'emitido'

    list.push({
      id: i + 1,
      number: `MTR-${2026}${String(100 + i).padStart(4, '0')}`,
      status,
      issuedAt: iso(dayOffset, 17, 20),
      generatorId: stop.generatorId,
      transporterId: 1,
      destinationId: destinationFor(lines[0].materialId),
      lines,
    })
  }

  // Rascunho 1 — três elos incompletos e uma linha sem kg.
  list.push({
    id: 39,
    number: 'MTR-20260139',
    status: 'rascunho',
    issuedAt: iso(0, 10, 0),
    generatorId: GENERATORS[3].id,
    transporterId: null,
    destinationId: null,
    lines: [
      { materialId: 1, kg: 340, wasteClass: 'II-B' },
      { materialId: 9, kg: 0, wasteClass: 'II-A' },
    ],
  })

  // Rascunho 2 — elos preenchidos, mas classe I para um destinador
  // licenciado só em II-A: a emissão é recusada com o motivo na tela.
  list.push({
    id: 40,
    number: 'MTR-20260140',
    status: 'rascunho',
    issuedAt: iso(0, 11, 30),
    generatorId: GENERATORS[19].id,
    transporterId: 2,
    destinationId: 2,
    lines: [
      { materialId: 11, kg: 60, wasteClass: 'I' },
      { materialId: 7, kg: 480, wasteClass: 'II-A' },
    ],
  })

  return list
})()

// ---- Solicitações de coleta --------------------------------------------

const reqRng = mulberry32(0x4e7)

export const PICKUP_REQUESTS: PickupRequest[] = (() => {
  const list: PickupRequest[] = []
  const statuses: PickupStatus[] = ['solicitada', 'agendada', 'em-rota', 'coletada', 'cancelada']
  for (let i = 0; i < 18; i++) {
    const gen = GENERATORS[Math.floor(reqRng() * GENERATORS.length)]
    const fromSite = i % 4 === 0
    const offset = -20 + i * 2
    const status =
      offset < -4
        ? statuses[3 + (i % 2 === 0 ? 0 : 1)]
        : offset < 0
          ? statuses[2]
          : i % 3 === 0
            ? statuses[0]
            : statuses[1]
    const startHour = 8 + (i % 5)
    list.push({
      id: i + 1,
      code: `SC-${String(3100 + i).padStart(4, '0')}`,
      generatorId: fromSite ? null : gen.id,
      contactName: gen.contact,
      company: gen.name,
      kind: gen.kind,
      email: gen.email,
      phone: gen.phone,
      city: gen.address.city,
      uf: gen.address.uf,
      materialIds: gen.materialIds.slice(0, 1 + Math.floor(reqRng() * 3)),
      estimatedKg: Math.round((120 + reqRng() * 1600) / 10) * 10,
      preferredDate: ymd(offset),
      windowFrom: hhmm(startHour, 0),
      windowTo: hhmm(startHour + 2, 0),
      status,
      note: fromSite ? 'Pedido aberto pelo site — precisa de visita técnica antes do contrato.' : undefined,
      createdAt: iso(offset - 3, 14, 12),
    })
  }
  return list
})()

// ---- Depoimentos e conteúdo do site público ----------------------------

export interface Testimonial {
  id: number
  name: string
  role: string
  quote: string
  avatarSeed: string
}

export const TESTIMONIALS: Testimonial[] = [
  {
    id: 1,
    name: 'Sandra Vilela',
    role: 'Síndica — Condomínio Jardim Aurora',
    quote:
      'O que mudou o jogo foi o relatório de desvio de aterro. Levo o número para a assembleia e ninguém mais discute o custo da coleta.',
    avatarSeed: 'contato-sandra-vilela',
  },
  {
    id: 2,
    name: 'Eng. Paulo Verissimo',
    role: 'Meio ambiente — Metalúrgica Prisma',
    quote:
      'O MTR sai com a classe conferida contra a licença do destinador. Parou de voltar manifesto errado do órgão ambiental.',
    avatarSeed: 'contato-paulo-verissimo',
  },
  {
    id: 3,
    name: 'Elaine Torquato',
    role: 'Operações — Supermercado Bom Preço',
    quote:
      'Papelão e alumínio viram crédito. Teve mês que a fatura fechou negativa e a Ciclo depositou a diferença pra gente.',
    avatarSeed: 'contato-elaine-torquato',
  },
]

export interface ServiceItem {
  id: number
  slug: string
  icon: string
  imageSeed: string
  includes: string[]
}

export const SERVICES: ServiceItem[] = [
  {
    id: 1,
    slug: 'programada',
    icon: 'refresh-cw',
    imageSeed: 'servico-coleta-programada',
    includes: ['bins', 'route', 'report', 'mtr'],
  },
  {
    id: 2,
    slug: 'cacamba',
    icon: 'truck',
    imageSeed: 'servico-cacamba',
    includes: ['drop', 'swap', 'weight', 'mtr'],
  },
  {
    id: 3,
    slug: 'evento',
    icon: 'users',
    imageSeed: 'servico-evento',
    includes: ['plan', 'staff', 'bins', 'report'],
  },
  {
    id: 4,
    slug: 'perigoso',
    icon: 'shield-check',
    imageSeed: 'servico-perigoso',
    includes: ['classify', 'pack', 'licensed', 'mtr'],
  },
]

/** Semente completa consumida pela store do vertical. */
export function seedData() {
  return {
    materials: MATERIALS.map((m) => ({ ...m })),
    generators: GENERATORS.map((g) => ({
      ...g,
      address: { ...g.address },
      materialIds: [...g.materialIds],
    })),
    vehicles: VEHICLES.map((v) => ({ ...v })),
    routes: ROUTES.map((r) => ({
      ...r,
      stops: r.stops.map((s) => ({ ...s })),
    })),
    weighings: WEIGHINGS.map((w) => ({
      ...w,
      lines: w.lines.map((l) => ({ ...l })),
    })),
    mtrs: MTRS.map((m) => ({ ...m, lines: m.lines.map((l) => ({ ...l })) })),
    destinations: DESTINATIONS.map((d) => ({
      ...d,
      licensedClasses: [...d.licensedClasses],
    })),
    transporters: TRANSPORTERS.map((t) => ({ ...t })),
    requests: PICKUP_REQUESTS.map((r) => ({
      ...r,
      materialIds: [...r.materialIds],
    })),
    seededAt: BASE,
  }
}
