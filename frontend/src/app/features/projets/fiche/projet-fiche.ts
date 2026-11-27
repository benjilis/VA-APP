import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute, RouterLink, RouterOutlet } from '@angular/router';
import { forkJoin, map, switchMap } from 'rxjs';
import { injecterDroits } from '../../../core/auth/injecter-droits';
import { Projet } from '../../../core/domain/projet.model';
import { JalonService } from '../../../core/services/jalon.service';
import { ModeleService } from '../../../core/services/modele.service';
import { PhaseService } from '../../../core/services/phase.service';
import { ProjetService } from '../../../core/services/projet.service';
import { TacheService } from '../../../core/services/tache.service';
import { formatFr } from '../../../core/utils/dates';
import { ouvrirModeleDialogue } from '../../modeles/modele-dialogue';
import { modeleDepuisProjet } from '../../modeles/modeles.regles';
import { Onglet, OngletsNav } from '../../../shared/ui/onglets-nav';
import { DonneesProjetFormulaire, ProjetFormulaire } from '../liste/projet-formulaire';
import { LIBELLES_STATUT } from '../projet.format';

const ONGLETS: Onglet[] = [
  { libelle: 'Plan', chemin: 'plan' },
  { libelle: 'Tâches', chemin: 'taches' },
  { libelle: 'Gantt', chemin: 'gantt' },
  { libelle: 'Budget', chemin: 'budget' },
  { libelle: 'Baseline', chemin: 'baseline' },
  { libelle: 'Rapport', chemin: 'rapport' },
];

/** Résultat de la recherche : `null` pendant le chargement, `'absent'` si inconnu ou archivé. */
type Recherche = Projet | 'absent' | null;

/** Fiche d'un projet : en-tête et onglets. L'onglet par défaut est « Plan ». */
@Component({
  selector: 'app-projet-fiche',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatProgressBarModule, RouterLink, RouterOutlet, OngletsNav],
  template: `
    @let p = projet();
    @if (p === null) {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement du projet" />
    } @else if (p === 'absent') {
      <h1 class="titre">Projet introuvable</h1>
      <p class="absent">
        Ce projet n'existe pas ou a été archivé. <a routerLink="/projets">Retour à la liste des projets</a>
      </p>
    } @else {
      <header class="entete">
        <span class="pastille" [style.background-color]="p.couleur" aria-hidden="true"></span>
        <div class="identite">
          <h1 class="titre">{{ p.nom }}</h1>
          <p class="meta">
            <span>{{ p.client || 'Sans client' }}</span>
            <span>{{ libellesStatut[p.statut] }}</span>
            <span>Du {{ formatFr(p.dateDebut) }} au {{ formatFr(p.dateFin) }}</span>
          </p>
        </div>
        @if (peutGererModeles()) {
          <button matButton="outlined" type="button" (click)="enregistrerCommeModele(p)">Enregistrer comme modèle</button>
        }
        @if (peutModifier(p)) {
          <button matButton="outlined" type="button" (click)="modifier(p)">Modifier</button>
        }
      </header>
      <app-onglets-nav [base]="base()" [onglets]="onglets" etiquette="Sections du projet" />
      <section class="onglet-contenu"><router-outlet /></section>
    }
  `,
  styles: `
    .entete { display: flex; align-items: center; gap: var(--pl-espace-3); margin-bottom: var(--pl-espace-3); }
    .pastille { flex: none; align-self: stretch; width: 6px; border-radius: var(--pl-rayon-s); }
    .identite { flex: 1; min-width: 0; }
    .titre { margin: 0 0 var(--pl-espace-1); font: var(--mat-sys-headline-small); }
    .meta { display: flex; flex-wrap: wrap; gap: var(--pl-espace-1) var(--pl-espace-4); margin: 0; color: var(--pl-encre-2); }
    .absent { max-width: 60ch; color: var(--pl-encre-2); }
    .absent a { color: var(--pl-accent); }
    .onglet-contenu { padding-top: 20px; }
  `,
})
export class ProjetFiche {
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly projets = inject(ProjetService);
  private readonly droits = injecterDroits();
  private readonly modeles = inject(ModeleService);
  private readonly phases = inject(PhaseService);
  private readonly jalons = inject(JalonService);
  private readonly taches = inject(TacheService);

  private readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), { initialValue: '' });

  protected readonly projet = toSignal<Recherche, Recherche>(
    this.route.paramMap.pipe(
      switchMap((params) =>
        this.projets.watchAll().pipe(
          map((liste): Recherche => {
            const trouve = liste.find((p) => p.id === params.get('id'));
            return trouve && trouve.statut !== 'archive' ? trouve : 'absent';
          }),
        ),
      ),
    ),
    { initialValue: null },
  );

  protected readonly onglets = ONGLETS;
  protected readonly libellesStatut = LIBELLES_STATUT;
  protected readonly formatFr = formatFr;
  protected readonly base = computed(() => `/projets/${this.id()}`);

  protected peutModifier(projet: Projet): boolean {
    return this.droits?.modifierProjet(projet) ?? true;
  }

  protected peutGererModeles(): boolean {
    return this.droits?.gererModeles() ?? true;
  }

  /** F29-C2 : enregistre la structure du projet (phases, jalons, tâches) comme modèle. */
  protected enregistrerCommeModele(projet: Projet): void {
    ouvrirModeleDialogue(this.dialog, {
      titre: 'Enregistrer comme modèle', nom: '', description: '', messageSucces: 'Modèle enregistré.',
      enregistrer: (nom, description) =>
        forkJoin([this.phases.list(), this.jalons.list(), this.taches.list()]).pipe(
          switchMap(([phases, jalons, taches]) =>
            this.modeles.create(modeleDepuisProjet(
              projet,
              phases.filter((x) => x.projetId === projet.id),
              jalons.filter((x) => x.projetId === projet.id),
              taches.filter((x) => x.projetId === projet.id),
              nom, description,
            )),
          ),
        ),
    });
  }

  protected modifier(projet: Projet): void {
    this.dialog.open<ProjetFormulaire, DonneesProjetFormulaire>(ProjetFormulaire, {
      data: { projet },
      width: '640px',
      maxWidth: '95vw',
    });
  }
}
