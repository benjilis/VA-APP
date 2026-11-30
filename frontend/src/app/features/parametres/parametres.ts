import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MODE_DONNEES_JETON } from '../../core/config/mode-donnees.jeton';
import { Onglet, OngletsNav } from '../../shared/ui/onglets-nav';

const ONGLETS: Onglet[] = [
  { libelle: 'Général', chemin: 'general' },
  { libelle: 'Lieux et jours fériés', chemin: 'lieux' },
  { libelle: 'Profils et compétences', chemin: 'profils' },
  { libelle: 'Données', chemin: 'donnees' },
];
const ONGLET_COMPTES: Onglet = { libelle: 'Comptes', chemin: 'comptes' };

@Component({
  selector: 'app-parametres',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, OngletsNav],
  template: `
    <h1 class="titre">Paramètres</h1>
    <app-onglets-nav base="/parametres" [onglets]="onglets" etiquette="Sections des paramètres" />
    <section class="onglet-contenu"><router-outlet /></section>
  `,
  styles: `
    .titre { margin: 0 0 12px; font: var(--mat-sys-headline-small); }
    .onglet-contenu { padding-top: 20px; }
  `,
})
export class ParametresPage {
  private readonly mode = inject(MODE_DONNEES_JETON);

  /** « Comptes » n'existe qu'en mode api (comptes de connexion gérés par le serveur). */
  protected readonly onglets = this.mode === 'api' ? [...ONGLETS, ONGLET_COMPTES] : ONGLETS;
}
