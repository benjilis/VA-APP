import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { injecterDroits } from '../../../core/auth/injecter-droits';
import { pourcentageBudgetPlanifie } from '../../../core/capacity';
import { Projet, StatutProjet } from '../../../core/domain/projet.model';
import { AffectationService } from '../../../core/services/affectation.service';
import { CongeService } from '../../../core/services/conge.service';
import { JourFerieService } from '../../../core/services/jour-ferie.service';
import { ParametresService } from '../../../core/services/parametres.service';
import { PersonneService } from '../../../core/services/personne.service';
import { ProjetService } from '../../../core/services/projet.service';
import { formatFr } from '../../../core/utils/dates';
import { LIBELLES_STATUT, STATUTS, formaterBudget } from '../projet.format';
import { filtrerParStatut } from '../projet.regles';
import { DonneesProjetFormulaire, ProjetFormulaire } from './projet-formulaire';

/** Valeur du filtre : `defaut` = tous sauf les archivés, `tous` = y compris les archivés. */
type FiltreStatut = 'defaut' | 'tous' | StatutProjet;

interface LigneProjet {
  projet: Projet;
  chef: string;
  statut: string;
  debut: string;
  fin: string;
  budget: string;
  /** Pourcentage du budget planifié, `null` quand il n'y a pas de budget. */
  pourcentage: number | null;
  /** Largeur de la barre, plafonnée à 100 %. */
  remplissage: number;
}

/** Page « Projets » : liste dense avec filtre par statut et création (F05-C1 à C4, C6, C7). */
@Component({
  selector: 'app-projets-liste',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatFormFieldModule, MatProgressBarModule, MatSelectModule, RouterLink],
  template: `
    <div class="entete">
      <h1 class="titre">Projets</h1>
      <mat-form-field class="filtre" subscriptSizing="dynamic">
        <mat-label>Statut</mat-label>
        <mat-select aria-label="Statut" [value]="filtre()" (selectionChange)="filtre.set($event.value)">
          <mat-option value="defaut">Hors archivés</mat-option>
          <mat-option value="tous">Tous</mat-option>
          @for (s of statuts; track s) { <mat-option [value]="s">{{ libellesStatut[s] }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <a matButton="outlined" routerLink="/modeles">Modèles de projet</a>
      @if (peutCreer()) {
        <button matButton="filled" type="button" (click)="nouveau()">Nouveau projet</button>
      }
    </div>

    @if (lignes(); as liste) {
      @if (liste.length > 0) {
        <table class="tableau">
          <thead>
            <tr>
              <th scope="col">Projet</th>
              <th scope="col">Client</th>
              <th scope="col">Chef de projet</th>
              <th scope="col">Statut</th>
              <th scope="col">Début</th>
              <th scope="col">Fin</th>
              <th scope="col" class="num">Budget</th>
              <th scope="col">Budget planifié</th>
            </tr>
          </thead>
          <tbody>
            @for (l of liste; track l.projet.id) {
              <tr data-testid="projet">
                <td>
                  <span class="nom">
                    <span class="pastille" data-testid="pastille" [style.background-color]="l.projet.couleur"></span>
                    <a [routerLink]="['/projets', l.projet.id]">{{ l.projet.nom }}</a>
                  </span>
                </td>
                <td>{{ l.projet.client }}</td>
                <td>{{ l.chef }}</td>
                <td>{{ l.statut }}</td>
                <td>{{ l.debut }}</td>
                <td>{{ l.fin }}</td>
                <td class="num" data-testid="budget">{{ l.budget }}</td>
                <td>
                  <span class="planifie">
                    @if (l.pourcentage !== null) {
                      <span class="piste" aria-hidden="true">
                        <span
                          class="barre"
                          [class.depasse]="l.pourcentage > 100"
                          [style.width.%]="l.remplissage"
                          [style.background-color]="l.pourcentage > 100 ? null : l.projet.couleur"
                        ></span>
                      </span>
                    }
                    <span
                      class="pourcentage"
                      data-testid="pourcentage"
                      [class.depasse-texte]="(l.pourcentage ?? 0) > 100"
                      >{{ l.pourcentage === null ? '—' : l.pourcentage + ' %' }}</span
                    >
                  </span>
                </td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <p class="vide">Aucun projet ne correspond à ce filtre. Changez de statut ou créez un projet.</p>
      }
    } @else {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement des projets" />
    }
  `,
  styles: `
    .entete { display: flex; align-items: center; gap: var(--pl-espace-4); margin-bottom: var(--pl-espace-4); }
    .titre { margin: 0; flex: 1; font: var(--mat-sys-headline-small); }
    .filtre { width: 200px; }
    .tableau {
      width: 100%; border-collapse: separate; border-spacing: 0; background: var(--pl-surface);
      border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m);
    }
    th, td { padding: 8px 12px; text-align: left; border-bottom: 1px solid var(--pl-bordure); white-space: nowrap; }
    th { font: var(--mat-sys-label-large); color: var(--pl-encre-2); background: var(--pl-papier); }
    tbody tr:last-child td { border-bottom: 0; }
    tbody tr:hover td { background: var(--pl-papier); }
    .num { text-align: right; }
    .nom { display: flex; align-items: center; gap: var(--pl-espace-2); }
    .nom a { color: var(--pl-encre); font-weight: 500; text-decoration: none; }
    .nom a:hover { color: var(--pl-accent); text-decoration: underline; }
    .pastille { flex: none; width: 12px; height: 12px; border-radius: var(--pl-rayon-s); }
    .planifie { display: flex; align-items: center; gap: var(--pl-espace-2); }
    .piste { width: 72px; height: 8px; border-radius: var(--pl-rayon-s); background: var(--pl-weekend); overflow: hidden; }
    .barre { display: block; height: 100%; }
    .barre.depasse { background: var(--pl-surcharge); }
    .pourcentage { min-width: 4ch; }
    .depasse-texte { color: var(--pl-surcharge); font-weight: 600; }
    .vide { max-width: 60ch; color: var(--pl-encre-2); }
  `,
})
export class ProjetsListe {
  private readonly dialog = inject(MatDialog);
  private readonly droits = injecterDroits();
  protected readonly peutCreer = computed(() => this.droits?.creerProjet() ?? true);
  private readonly voirMontants = computed(() => this.droits?.voirMontants() ?? true);

  protected readonly statuts = STATUTS;
  protected readonly libellesStatut = LIBELLES_STATUT;
  protected readonly filtre = signal<FiltreStatut>('defaut');

  private readonly donnees = toSignal(
    combineLatest({
      projets: inject(ProjetService).watchAll(),
      personnes: inject(PersonneService).watchAll(),
      parametres: inject(ParametresService).watch(),
      joursFeries: inject(JourFerieService).watchAll(),
      conges: inject(CongeService).watchAll(),
      affectations: inject(AffectationService).watchAll(),
    }),
  );

  /** `undefined` pendant le chargement. */
  protected readonly lignes = computed<LigneProjet[] | undefined>(() => {
    const d = this.donnees();
    if (!d) return undefined;
    const filtre = this.filtre();
    const montantsVisibles = this.voirMontants();
    const projets = filtre === 'tous' ? d.projets : filtrerParStatut(d.projets, filtre === 'defaut' ? null : filtre);
    const ctx = {
      parametres: d.parametres, joursFeries: d.joursFeries, conges: d.conges, affectations: d.affectations,
    };
    return projets.map((projet) => {
      const pourcentage = pourcentageBudgetPlanifie(projet, d.personnes, ctx);
      return {
        projet,
        chef: d.personnes.find((p) => p.id === projet.chefDeProjetId)?.nom ?? '—',
        statut: LIBELLES_STATUT[projet.statut],
        debut: formatFr(projet.dateDebut),
        fin: formatFr(projet.dateFin),
        budget: !montantsVisibles && projet.typeBudget === 'montant' ? '—' : formaterBudget(projet),
        pourcentage,
        remplissage: Math.min(Math.max(pourcentage ?? 0, 0), 100),
      };
    });
  });

  protected nouveau(): void {
    this.dialog.open<ProjetFormulaire, DonneesProjetFormulaire>(ProjetFormulaire, {
      data: { projet: null },
      width: '640px',
      maxWidth: '95vw',
    });
  }
}
