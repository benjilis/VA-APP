import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { authGuard, doitChangerGuard } from './core/auth/auth.guard';
import { parametresGuard } from './core/auth/droits.guard';
import { MODE_DONNEES_JETON } from './core/config/mode-donnees.jeton';

/** Les comptes n'existent qu'en mode api : en mode mocks, retour à la page des paramètres. */
const comptesGuard: CanActivateFn = () =>
  inject(MODE_DONNEES_JETON) === 'api' ? true : inject(Router).createUrlTree(['/parametres']);

/** Chaque page et chaque onglet est chargé à la demande depuis son propre fichier. */
export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/login/login').then((m) => m.Login) },
  { path: 'mot-de-passe', canActivate: [authGuard], loadComponent: () => import('./features/mot-de-passe/mot-de-passe').then((m) => m.MotDePasse) },
  {
    path: '',
    canActivate: [authGuard, doitChangerGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'planning' },
      { path: 'planning', loadComponent: () => import('./features/planning/planning').then((m) => m.PlanningPage) },
      {
        path: 'projets',
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/projets/liste/projets-liste').then((m) => m.ProjetsListe) },
          {
            path: ':id',
            loadComponent: () => import('./features/projets/fiche/projet-fiche').then((m) => m.ProjetFiche),
            children: [
              // Onglet par défaut : « Plan », affiché sans changer l'URL.
              { path: '', pathMatch: 'full', loadComponent: () => import('./features/projets/fiche/onglets/plan/projet-plan').then((m) => m.ProjetPlan) },
              { path: 'plan', loadComponent: () => import('./features/projets/fiche/onglets/plan/projet-plan').then((m) => m.ProjetPlan) },
              { path: 'taches', loadComponent: () => import('./features/projets/fiche/onglets/taches/projet-taches').then((m) => m.ProjetTaches) },
              { path: 'gantt', loadComponent: () => import('./features/projets/fiche/onglets/gantt/projet-gantt').then((m) => m.ProjetGantt) },
              { path: 'budget', loadComponent: () => import('./features/projets/fiche/onglets/budget/projet-budget').then((m) => m.ProjetBudget) },
              { path: 'baseline', loadComponent: () => import('./features/projets/fiche/onglets/baseline/projet-baseline').then((m) => m.ProjetBaseline) },
              { path: 'rapport', loadComponent: () => import('./features/projets/fiche/onglets/rapport/projet-rapport').then((m) => m.ProjetRapport) },
            ],
          },
        ],
      },
      { path: 'personnes', loadComponent: () => import('./features/personnes/personnes').then((m) => m.PersonnesPage) },
      { path: 'conges', loadComponent: () => import('./features/conges/conges').then((m) => m.CongesPage) },
      { path: 'temps', loadComponent: () => import('./features/temps/temps').then((m) => m.TempsPage) },
      { path: 'rapports', loadComponent: () => import('./features/rapports/rapports').then((m) => m.RapportsPage) },
      { path: 'modeles', loadComponent: () => import('./features/modeles/modeles').then((m) => m.ModelesPage) },
      {
        path: 'parametres',
        canActivate: [parametresGuard],
        loadComponent: () => import('./features/parametres/parametres').then((m) => m.ParametresPage),
        children: [
          // Onglet par défaut : « Général », affiché sans changer l'URL.
          { path: '', pathMatch: 'full', loadComponent: () => import('./features/parametres/general/parametres-general').then((m) => m.ParametresGeneral) },
          { path: 'general', loadComponent: () => import('./features/parametres/general/parametres-general').then((m) => m.ParametresGeneral) },
          { path: 'lieux', loadComponent: () => import('./features/parametres/lieux/parametres-lieux').then((m) => m.ParametresLieux) },
          { path: 'profils', loadComponent: () => import('./features/parametres/profils/parametres-profils').then((m) => m.ParametresProfils) },
          { path: 'comptes', canActivate: [comptesGuard], loadComponent: () => import('./features/parametres/comptes/parametres-comptes').then((m) => m.ParametresComptes) },
          { path: 'donnees', loadComponent: () => import('./features/parametres/donnees/parametres-donnees').then((m) => m.ParametresDonnees) },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '/planning' },
];
