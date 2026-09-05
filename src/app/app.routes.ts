import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  // Autenticação (layout em branco) — casada antes dos shells de layout
  {
    path: 'login',
    loadComponent: () => import('./pages/public/login.component').then((m) => m.LoginPageComponent),
  },
  {
    path: 'registro',
    loadComponent: () => import('./pages/public/register.component').then((m) => m.RegisterPageComponent),
  },

  // Área da operação (guardada, layout com sidebar)
  {
    path: 'app',
    canActivate: [authGuard],
    loadComponent: () => import('./components/layout/app-layout.component').then((m) => m.AppLayoutComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./pages/app/dashboard.component').then((m) => m.DashboardPageComponent),
      },
      {
        path: 'rotas',
        loadComponent: () => import('./pages/app/routes.component').then((m) => m.RoutesPageComponent),
      },
      {
        path: 'rota/:id',
        loadComponent: () => import('./pages/app/route-detail.component').then((m) => m.RouteDetailPageComponent),
      },
      {
        path: 'coletas',
        loadComponent: () => import('./pages/app/pickups.component').then((m) => m.PickupsPageComponent),
      },
      {
        path: 'balanca',
        loadComponent: () => import('./pages/app/scale.component').then((m) => m.ScalePageComponent),
      },
      {
        path: 'mtr',
        loadComponent: () => import('./pages/app/mtr.component').then((m) => m.MtrPageComponent),
      },
      {
        path: 'clientes',
        loadComponent: () => import('./pages/app/clients.component').then((m) => m.ClientsPageComponent),
      },
      {
        path: 'materiais',
        loadComponent: () =>
          import('./pages/app/materials-admin.component').then((m) => m.MaterialsAdminPageComponent),
      },
      {
        path: 'relatorios',
        loadComponent: () => import('./pages/app/reports.component').then((m) => m.ReportsPageComponent),
      },
      {
        path: 'configuracoes',
        loadComponent: () => import('./pages/app/settings.component').then((m) => m.SettingsPageComponent),
      },
    ],
  },

  // Site público
  {
    path: '',
    loadComponent: () => import('./components/layout/public-layout.component').then((m) => m.PublicLayoutComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./pages/public/home.component').then((m) => m.HomePageComponent),
      },
      {
        path: 'materiais',
        loadComponent: () => import('./pages/public/materials.component').then((m) => m.MaterialsPageComponent),
      },
      {
        path: 'servicos',
        loadComponent: () => import('./pages/public/services.component').then((m) => m.ServicesPageComponent),
      },
      {
        path: 'agendar',
        loadComponent: () => import('./pages/public/schedule.component').then((m) => m.SchedulePageComponent),
      },
      {
        path: 'transparencia',
        loadComponent: () =>
          import('./pages/public/transparency.component').then((m) => m.TransparencyPageComponent),
      },
    ],
  },

  // 404
  {
    path: '**',
    loadComponent: () => import('./pages/app/not-found.component').then((m) => m.NotFoundPageComponent),
  },
];
