import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Onglet, OngletsNav } from '../../shared/ui/onglets-nav';

const ONGLETS: Onglet[] = [
  { libelle: 'Général', chemin: 'general' },
  { libelle: 'Lieux et jours fériés', chemin: 'lieux' },
  { libelle: 'Profils et compétences', chemin: 'profils' },
  { libelle: 'Données', chemin: 'donnees' },
];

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
  protected readonly onglets = ONGLETS;
}
