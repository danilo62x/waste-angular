# Waste Collection & Recycling / Angular

[Leia em português](./README.pt-BR.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE) ![Free](https://img.shields.io/badge/price-free-brightgreen)

A waste collection company with both of its sides, built with Angular 19, TypeScript and Tailwind CSS v4: the public site where a building, a school or a factory finds out what we take and books a pickup, and the operations area where the route is planned, the truck is weighed and the manifest is issued. The five things that make this a waste system rather than a generic admin are all wired: a route that **refuses** the stop that would blow the vehicle's payload, saying by how many kilos and from which stop onwards; a weighbridge that deducts the tare and reconciles the per-material split against the net weight, showing the difference in kilos *and* in percent; a waste transport manifest that will not issue until the three links are filled and the waste class fits the receiving facility's permit — and that says exactly what is missing; a landfill diversion rate derived from the weighings rather than typed into a field; and a monthly settlement that can close **negative**, in the client's favour, because cardboard and aluminium pay more than the residual costs to dispose of. Twelve materials, thirty-eight clients, forty-five routes, sixty-three weighings and forty manifests ship as seed data, persisted to `localStorage`, so nothing needs a backend.

Live preview: https://template.dev.br/preview/waste-angular/

## Pages included

18 screens, covering the public site and the authenticated area:

- Home: proposition, impact figures derived from the weighings, how it works in four steps, the kinds of generator served and testimonials
- What we recycle: material search with accepted / not accepted, how to prepare it, final destination and the price per tonne
- Services: scheduled pickup, skip, event and hazardous disposal — each with what it includes
- Book a pickup: a three-step form (generator → materials and volume → service window) that files a request
- Transparency: public dashboard with tonnes diverted from landfill per month, composition by material and CO₂e avoided
- Login and Register: standalone auth screens
- Overview: KPIs (collected today, landfill diversion, routes running, manifests pending), a collection-per-day chart, composition by material and the alert list
- Routes: by day and by vehicle with a payload occupancy bar, flagging the ones over capacity
- Route: three tabs — stops (order, window, volume, status, drag to reorder), map (a schematic path drawn as a single SVG path) and run (the driver checklist)
- Pickups: requests and completed collections, filtered by status, client and material
- Weighbridge: vehicle in and out, tare, gross, and the per-material split with reconciliation
- Manifests: issuing and listing; an incomplete manifest is refused with the reason spelled out
- Clients: CRUD for generators with contract, frequency, materials and address, plus their diversion rate and monthly settlement
- Materials & pricing: CRUD with class, unit, price per tonne (positive or negative) and destination
- Reports: landfill diversion per client, revenue against cost per material, productivity per route
- Settings: profile, company, permits, theme and language
- Not found: 404 page

## The five mechanics

**Route payload.** `routeLoad(route, vehicles)` accumulates the estimated kilos in stop order and returns `overflowFromOrder` — the first stop where the running total passed the vehicle's usable capacity. Adding a stop goes through `addStop`, which returns `{ ok: false, overflowKg, fromOrder }` and does **not** add it, so the screen can explain the refusal instead of silently truncating the load.

**Weighing with tare.** `netKg = grossKg − tareKg`. `weighingCheck` compares that net against the sum of the operator's per-material split and returns `{ net, declared, diffKg, diffPct, ok }`, where `ok` means the difference is inside 1%. The seed data ships one ticket that is off by exactly −3.4%, so the reconciliation screen has a real bad case to show rather than a happy path.

**Manifest.** `mtrValidate` returns `{ ok, missing[] }` where every entry is an i18n key with its parameters resolved: missing generator, carrier or facility; a line with no material or zero kilos; a waste class outside the facility's licensed classes; a permit already expired on the issue date. Two of the forty manifests ship as drafts that cannot be issued — one missing links, one sending class I waste to a composting site licensed only for II-A.

**Landfill diversion.** `diversionRate` is `(recyclable + organic) ÷ total weighed`, computed from the weighing lines. Per client it apportions each weighing by that client's share of the route's estimated volume, so a truck load becomes a client figure without inventing data.

**Negative settlement.** `settlement` sums `kg / 1000 × pricePerTon` per material. Cardboard is priced at −380 and aluminium at −4200, so recyclables come in as credit while residual and hazardous come in as cost. The total is the algebraic sum and it can be negative — the screens present that as money owed to the client, not as an error.

## Tech stack

- Angular 19 with standalone components and signals
- Tailwind CSS v4 compiled by the Tailwind CLI into `src/styles.tw.css`
- `@angular/service-worker` for the installable PWA
- Angular Router with lazy `loadComponent` and a `CanActivateFn` guard
- Transloco 8 for translations (en, es, pt-BR)
- ApexCharts 5 via ng-apexcharts
- `@tanstack/angular-table` for the sortable, paginated manifest table
- Reactive Forms on the auth screens, signal-backed forms elsewhere
- RxJS 7.8

## Requirements

- Node.js 18 or newer
- npm

## Getting started

```bash
npm install
npm start
```

The `start` script builds the Tailwind stylesheet and then runs `ng serve`. Authentication is simulated in a signal-based service, so no backend is needed. Demo credentials:

- `operacao@ciclo.com.br` / `demo123`

Any non-empty email and password logs in; the pair above is the account suggested on the login screen and the one the seed data belongs to.

## Build for production

```bash
npm run build
```

Builds the stylesheet and then the Angular bundle into `dist/`. Preview it locally with `npm run preview`.

## Project structure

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

The data layer (`types.ts`, `mock.ts`, `query.ts`) is the same TypeScript as the React reference, byte for byte apart from the import paths — every business rule lives there and no screen recomputes one. The seed data is deterministic: a `mulberry32` generator drives every random choice and the "now" of the dataset is resolved once, so two runs on the same day produce byte-identical routes, weighings and manifests. Dates are relative to that single "now", which keeps today's route being today's route whenever the demo is opened.

## Theming and customization

Tailwind CSS v4 is configured in CSS, not in a JavaScript config file. `src/styles.css` is the input the Tailwind CLI compiles into `src/styles.tw.css` — it pins the source globs with `@source` because the PostCSS plugin does not scan Angular inline templates. The stylesheet imports Tailwind, declares the dark variant and defines the design tokens inside `@theme`: the Outfit font family, extra breakpoints, the brand green ramp (`--color-brand-25` through `--color-brand-950`) and an earth ramp for the organic and landfill side of the palette. Semantic surface tokens use the `--tx-` prefix. Dark mode is a class on the root element, toggled at runtime and persisted. Material colours, icons, CO₂ factors and prices are data, so adding a material is a data change rather than a template change.

## Internationalization

Three locales ship with the template: English, Spanish and Brazilian Portuguese, with identical key sets. The browser language is detected on first load and the header switcher persists the choice. Plurals use the CLDR rules of the active language, so counts read correctly in all three. Dates, weights, currency and percentages are formatted per locale — including the signed formats the split reconciliation and the settlement need.

## The same system in other stacks

The same system exists in five stacks, all sharing the screens and the visual identity, and all of them are free:

- React 19: https://github.com/danilo62x/waste-react
- Vue 3.5: https://github.com/danilo62x/waste-vue3
- Laravel 11 + Blade: https://github.com/danilo62x/waste-laravel
- Static HTML: https://github.com/danilo62x/waste-html

The full catalog of free and paid templates is at https://template.dev.br

## Support this project

This template is free and MIT licensed. If it saves you time, you can support the work with a donation at https://template.dev.br/doar?template=waste-angular

## License

[MIT](./LICENSE), copyright 2026 Danilo Quinelato.
