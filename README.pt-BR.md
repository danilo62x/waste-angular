# Coleta & Reciclagem / Angular

[Read in English](./README.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE) ![Grátis](https://img.shields.io/badge/pre%C3%A7o-gr%C3%A1tis-brightgreen)

Uma empresa de coleta seletiva com os dois lados, feita em Angular 19, TypeScript e Tailwind CSS v4: o site público, onde o condomínio, a escola ou a indústria descobre o que é aceito e agenda a coleta, e a área da operação, onde a rota é montada, o caminhão é pesado e o manifesto é emitido. As cinco coisas que fazem disto um sistema de resíduo, e não um admin genérico, estão todas ligadas: a rota **recusa** a parada que estouraria a capacidade do veículo, dizendo quantos quilos passaram e a partir de qual parada; a balança desconta a tara e confere o rateio por material contra o líquido, mostrando a diferença em quilos **e** em porcentagem; o MTR não sai enquanto os três elos não estiverem preenchidos e a classe couber na licença do destinador — e diz exatamente o que falta; a taxa de desvio de aterro é derivada das pesagens, nunca digitada; e o acerto do mês pode fechar **negativo**, a favor do cliente, porque papelão e alumínio pagam mais do que custa destinar o rejeito. Doze materiais, trinta e oito clientes, quarenta e cinco rotas, sessenta e três pesagens e quarenta manifestos vêm como dados de exemplo, persistidos em `localStorage`, sem backend nenhum.

Prévia ao vivo: https://template.dev.br/preview/waste-angular/

## Telas incluídas

18 telas, cobrindo o site público e a área autenticada:

- Início: proposta, números de impacto derivados das pesagens, como funciona em quatro passos, tipos de gerador atendidos e depoimentos
- O que reciclamos: busca por material com aceita / não aceita, como preparar, destino final e preço da tonelada
- Serviços: coleta programada, caçamba, evento e destinação de perigoso — cada um com o que inclui
- Agendar coleta: formulário em três etapas (gerador → materiais e volume → janela de atendimento) que gera uma solicitação
- Transparência: painel público com toneladas desviadas do aterro por mês, composição por material e CO₂e evitado
- Entrar e Cadastrar: telas de autenticação isoladas
- Visão geral: KPIs (coletado hoje, desvio de aterro, rotas em curso, MTRs pendentes), gráfico de coleta por dia, composição por material e a lista de alertas
- Rotas: por dia e por veículo com barra de ocupação da carga, marcando as que estouram a capacidade
- Rota: três abas — paradas (ordem, janela, volume, situação, arrastáveis para reordenar), mapa (traçado esquemático desenhado por um `<path>` único) e execução (checklist do motorista)
- Coletas: solicitações e coletas realizadas, com filtro por situação, cliente e material
- Balança: entrada e saída do veículo, tara, bruto e o rateio por material com conferência
- MTRs: emissão e listagem; manifesto incompleto é recusado com o motivo escrito
- Clientes: CRUD de geradores com contrato, frequência, materiais e endereço, mais o desvio de aterro e o acerto do mês de cada um
- Materiais & preços: CRUD com classe, unidade, preço por tonelada (positivo ou negativo) e destino
- Relatórios: desvio de aterro por cliente, receita × custo por material, produtividade por rota
- Configurações: perfil, empresa, licenças, tema e idioma
- Não encontrada: página 404

## As cinco mecânicas

**Capacidade da rota.** `routeLoad(route, vehicles)` acumula os quilos estimados na ordem das paradas e devolve `overflowFromOrder` — a primeira parada em que o acumulado passou da capacidade útil do veículo. Encaixar uma parada passa por `addStop`, que devolve `{ ok: false, overflowKg, fromOrder }` e **não** adiciona, para a tela poder explicar a recusa em vez de cortar a carga em silêncio.

**Pesagem com tara.** `líquido = bruto − tara`. `weighingCheck` compara esse líquido com a soma do rateio informado pelo operador e devolve `{ net, declared, diffKg, diffPct, ok }`, onde `ok` significa diferença dentro de 1%. Os dados trazem um bilhete errado em exatamente −3,4%, para a tela de conferência ter um caso ruim de verdade, e não só o caminho feliz.

**Manifesto.** `mtrValidate` devolve `{ ok, missing[] }`, e cada item é uma chave de i18n com os parâmetros já resolvidos: falta gerador, transportador ou destinador; linha sem material ou com zero quilo; classe fora das classes licenciadas do destinador; licença já vencida na data de emissão. Dois dos quarenta manifestos vêm como rascunhos que não podem ser emitidos — um sem os elos, outro mandando resíduo classe I para uma compostagem licenciada só em II-A.

**Desvio de aterro.** `diversionRate` é `(reciclável + orgânico) ÷ total pesado`, calculado a partir das linhas de pesagem. Por cliente, cada pesagem é rateada pela participação daquele gerador no volume estimado das paradas da rota — assim uma carga de caminhão vira número por cliente sem inventar dado.

**Acerto negativo.** `settlement` soma `kg / 1000 × pricePerTon` por material. Papelão custa −380 e alumínio −4200, então recicláveis entram como crédito e rejeito e perigoso entram como custo. O total é a soma algébrica e pode ser negativo — as telas apresentam isso como valor a pagar ao cliente, não como erro.

## Stack

- Angular 19 com componentes standalone e signals
- Tailwind CSS v4 compilado pela CLI do Tailwind em `src/styles.tw.css`
- `@angular/service-worker` para o PWA instalável
- Angular Router com `loadComponent` preguiçoso e um guard `CanActivateFn`
- Transloco 8 para as traduções (en, es, pt-BR)
- ApexCharts 5 via ng-apexcharts
- `@tanstack/angular-table` na tabela de manifestos (ordenação e paginação)
- Reactive Forms nas telas de autenticação, formulários por signal no resto
- RxJS 7.8

## Requisitos

- Node.js 18 ou mais novo
- npm

## Como rodar

```bash
npm install
npm start
```

O script `start` compila a folha do Tailwind e então roda o `ng serve`. A autenticação é simulada num serviço de signals, então não precisa de backend. Conta de demonstração:

- `operacao@ciclo.com.br` / `demo123`

Qualquer e-mail e senha não vazios entram; o par acima é a conta sugerida na tela de login e a dona dos dados de exemplo.

## Build de produção

```bash
npm run build
```

Compila a folha de estilo e então o pacote do Angular em `dist/`. Para ver localmente, `npm run preview`.

## Estrutura

```
src/
├── app/
│   ├── components/{app,layout,ws,ui}/
│   ├── core/data/         types.ts, mock.ts, query.ts
│   ├── core/services/     auth, ui, waste (signals + localStorage)
│   ├── core/guards/       auth.guard.ts
│   ├── lib/               format.ts, lang.ts, i18n.ts
│   ├── pages/{public,app}/
│   └── app.routes.ts
└── assets/i18n/           en.json, es.json, pt-BR.json
```

A camada de dados (`types.ts`, `mock.ts`, `query.ts`) é o mesmo TypeScript da referência React, igual byte a byte tirando os caminhos de import — toda regra de negócio mora ali e nenhuma tela refaz conta. Os dados de exemplo são determinísticos: um gerador `mulberry32` decide cada escolha aleatória e o "agora" do conjunto é resolvido uma única vez, então duas execuções no mesmo dia produzem rotas, pesagens e manifestos idênticos. As datas são relativas a esse "agora", o que mantém a rota de hoje sendo a rota de hoje sempre que a demonstração for aberta.

## Tema e personalização

O Tailwind CSS v4 é configurado em CSS, não em arquivo JavaScript. O `src/styles.css` é a entrada que a CLI do Tailwind compila em `src/styles.tw.css` — ele fixa os globs de origem com `@source` porque o plugin de PostCSS não varre os templates inline do Angular. A folha de estilo importa o Tailwind, declara a variante dark e define os tokens dentro de `@theme`: a família Outfit, breakpoints extras, a rampa verde da marca (`--color-brand-25` até `--color-brand-950`) e uma rampa terrosa para o lado orgânico e de aterro da paleta. Os tokens semânticos de superfície usam o prefixo `--tx-`. O modo escuro é uma classe na raiz, alternada em tempo de execução e persistida. Cor, ícone, fator de CO₂ e preço de cada material são dado, então acrescentar um material é mudança de dado, não de template.

## Internacionalização

Três idiomas acompanham o template: inglês, espanhol e português do Brasil, com conjuntos de chaves idênticos. O idioma do navegador é detectado na primeira visita e o seletor do cabeçalho guarda a escolha. Os plurais seguem as regras CLDR do idioma ativo, então as contagens ficam corretas nos três. Datas, pesos, moeda e porcentagem são formatados por idioma — inclusive os formatos com sinal de que a conferência do rateio e o acerto do mês precisam.

## O mesmo sistema em outras stacks

O mesmo sistema existe em cinco stacks, todas com as mesmas telas e a mesma identidade visual, e todas grátis:

- React 19: https://github.com/danilo62x/waste-react
- Vue 3.5: https://github.com/danilo62x/waste-vue3
- Laravel 11 + Blade: https://github.com/danilo62x/waste-laravel
- HTML estático: https://github.com/danilo62x/waste-html

O catálogo completo de templates grátis e pagos está em https://template.dev.br

## Apoie o projeto

Este template é grátis e licenciado MIT. Se ele economizou seu tempo, você pode apoiar com uma doação em https://template.dev.br/doar?template=waste-angular

## Licença

[MIT](./LICENSE), copyright 2026 Danilo Quinelato.
