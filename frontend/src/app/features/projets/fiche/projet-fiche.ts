import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';
import { Onglet, OngletsNav } from '../../../shared/ui/onglets-nav';

const ONGLETS: Onglet[] = [
  { libelle: 'Plan', chemin: 'plan' },
  { libelle: 'Tâches', chemin: 'taches' },
  { libelle: 'Budget', chemin: 'budget' },
  { libelle: 'Baseline', chemin: 'baseline' },
  { libelle: 'Rapport', chemin: 'rapport' },
];

/** Fiche d'un projet : en-tête et onglets. L'onglet par défaut est « Plan ». */
@Component({
  selector: 'app-projet-fiche',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, OngletsNav],
  template: `
    <h1 class="titre">Projet</h1>
    <app-onglets-nav [base]="base()" [onglets]="onglets" etiquette="Sections du projet" />
    <section class="onglet-contenu"><router-outlet /></section>
  `,
  styles: `
    .titre { margin: 0 0 12px; font: var(--mat-sys-headline-small); }
    .onglet-contenu { padding-top: 20px; }
  `,
})
export class ProjetFiche {
  private readonly route = inject(ActivatedRoute);
  private readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), { initialValue: '' });

  protected readonly onglets = ONGLETS;
  protected readonly base = computed(() => `/projets/${this.id()}`);
}
