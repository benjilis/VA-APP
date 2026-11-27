import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, filter, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { injecterDroits } from '../../../../../core/auth/injecter-droits';
import { Id } from '../../../../../core/domain/commun.model';
import { StatutTache, Tache } from '../../../../../core/domain/projet.model';
import { NotificationService } from '../../../../../core/notifications/notification.service';
import { AffectationService } from '../../../../../core/services/affectation.service';
import { CongeService } from '../../../../../core/services/conge.service';
import { JourFerieService } from '../../../../../core/services/jour-ferie.service';
import { ParametresService } from '../../../../../core/services/parametres.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { formatFr } from '../../../../../core/utils/dates';
import { confirmer } from '../../../../../shared/ui/confirmation-dialog';
import { DonneesTacheFormulaire, TacheFormulaire } from './tache-formulaire';
import { LIBELLES_STATUT_TACHE } from './taches.format';
import {
  conflitsDeDependance, heuresPlanifieesTache, retirerDependances, trierParDateDebut,
} from './taches.regles';

interface LigneTache {
  tache: Tache;
  phase: string;
  personne: string;
  planifiees: number;
  conflits: string[];
}

const format = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

/** Onglet « Tâches » de la fiche projet : liste, dépendances et heures planifiées (F14). */
@Component({
  selector: 'app-projet-taches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatProgressBarModule],
  template: `
    <div class="entete">
      <h2 class="titre">Tâches</h2>
      @if (peutModifier()) {
        <button matButton="filled" type="button" (click)="ajouter()">Ajouter une tâche</button>
      }
    </div>

    @if (lignes(); as liste) {
      @if (liste.length > 0) {
        <table class="tableau">
          <thead>
            <tr>
              <th scope="col">Tâche</th>
              <th scope="col">Phase</th>
              <th scope="col">Personne</th>
              <th scope="col">Début</th>
              <th scope="col">Fin</th>
              <th scope="col" class="num">Heures planifiées / estimées</th>
              <th scope="col">Statut</th>
              @if (peutModifier()) {
                <th scope="col"><span class="visuellement-cache">Actions</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (l of liste; track l.tache.id) {
              <tr [attr.data-tache-id]="l.tache.id">
                <td data-col="nom">
                  <span class="nom">{{ l.tache.nom }}</span>
                  @for (c of l.conflits; track c) {
                    <span class="conflit">
                      <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">warning</mat-icon>
                      <span>Commence avant la fin de {{ c }}.</span>
                    </span>
                  }
                </td>
                <td data-col="phase">{{ l.phase }}</td>
                <td data-col="personne">{{ l.personne }}</td>
                <td data-col="debut">{{ formatFr(l.tache.dateDebut) }}</td>
                <td data-col="fin">{{ formatFr(l.tache.dateFin) }}</td>
                <td data-col="heures" class="num">{{ nombre(l.planifiees) }} / {{ nombre(l.tache.heuresEstimees) }}</td>
                <td data-col="statut">
                  <span class="statut" [attr.data-statut]="l.tache.statut">{{ libellesStatut[l.tache.statut] }}</span>
                </td>
                @if (peutModifier()) {
                <td class="actions">
                  <button matIconButton type="button" [attr.aria-label]="'Modifier ' + l.tache.nom" (click)="modifier(l.tache)">
                    <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">edit</mat-icon>
                  </button>
                  <button matIconButton type="button" [attr.aria-label]="'Supprimer ' + l.tache.nom" (click)="supprimer(l.tache)">
                    <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">delete</mat-icon>
                  </button>
                </td>
                }
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <p class="vide">{{ peutModifier() ? 'Aucune tâche dans ce projet. Ajoutez-en une pour planifier le travail.' : 'Aucune tâche dans ce projet.' }}</p>
      }
    } @else {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement des tâches" />
    }
  `,
  styles: `
    .entete { display: flex; align-items: center; gap: var(--pl-espace-4); margin-bottom: var(--pl-espace-4); }
    .titre { margin: 0; flex: 1; font: var(--mat-sys-title-large); }
    .tableau {
      width: 100%; border-collapse: separate; border-spacing: 0; background: var(--pl-surface);
      border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m);
    }
    th, td { padding: 8px 12px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--pl-bordure); }
    td[data-col='phase'], td[data-col='personne'], td[data-col='debut'], td[data-col='fin'],
    td[data-col='heures'], td[data-col='statut'] { white-space: nowrap; }
    th { font: var(--mat-sys-label-large); color: var(--pl-encre-2); background: var(--pl-papier); white-space: nowrap; }
    tbody tr:last-child td { border-bottom: 0; }
    tbody tr:hover td { background: var(--pl-papier); }
    .num { text-align: right; }
    .nom { display: block; font-weight: 500; }
    .conflit {
      display: flex; align-items: center; gap: var(--pl-espace-1); margin-top: 2px;
      font: var(--mat-sys-body-small); color: var(--pl-surcharge); font-weight: 500;
    }
    .conflit mat-icon { flex: none; width: 16px; height: 16px; font-size: 16px; }
    .statut {
      display: inline-flex; align-items: center; gap: 6px; padding: 1px 8px; border-radius: var(--pl-rayon-s);
      background: var(--pl-weekend); color: var(--pl-encre);
    }
    .statut::before {
      content: ''; width: 8px; height: 8px; border-radius: 50%; box-sizing: border-box;
      border: 2px solid var(--pl-encre-2);
    }
    .statut[data-statut='en_cours']::before { background: var(--pl-accent); border-color: var(--pl-accent); }
    .statut[data-statut='terminee'] { background: var(--pl-accent-clair); color: var(--pl-accent-fonce); }
    .statut[data-statut='terminee']::before { background: var(--pl-accent-fonce); border-color: var(--pl-accent-fonce); }
    .actions { white-space: nowrap; text-align: right; padding-block: 0; vertical-align: middle; }
    .visuellement-cache {
      position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
    }
    .vide { max-width: 60ch; color: var(--pl-encre-2); }
  `,
})
export class ProjetTaches {
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly tacheService = inject(TacheService);
  private readonly notifications = inject(NotificationService);
  private readonly droits = injecterDroits();
  private readonly projets = toSignal(inject(ProjetService).watchAll(), { initialValue: [] });

  private readonly projetId = toSignal(
    (this.route.parent ?? this.route).paramMap.pipe(map((p) => p.get('id') ?? '')),
    { initialValue: '' },
  );

  private readonly donnees = toSignal(
    combineLatest({
      taches: this.tacheService.watchAll(),
      phases: inject(PhaseService).watchAll(),
      personnes: inject(PersonneService).watchAll(),
      affectations: inject(AffectationService).watchAll(),
      joursFeries: inject(JourFerieService).watchAll(),
      conges: inject(CongeService).watchAll(),
      parametres: inject(ParametresService).watch(),
    }),
  );

  /** `undefined` pendant le chargement. */
  protected readonly lignes = computed<LigneTache[] | undefined>(() => {
    const d = this.donnees();
    if (!d) return undefined;
    const ctx = {
      parametres: d.parametres, joursFeries: d.joursFeries, conges: d.conges, affectations: d.affectations,
    };
    const duProjet = d.taches.filter((t) => t.projetId === this.projetId());
    return trierParDateDebut(duProjet).map((tache) => ({
      tache,
      phase: d.phases.find((p) => p.id === tache.phaseId)?.nom ?? '—',
      personne: d.personnes.find((p) => p.id === tache.personneId)?.nom ?? '—',
      planifiees: heuresPlanifieesTache(tache, d.affectations, d.personnes, ctx),
      conflits: conflitsDeDependance(tache, d.taches).map((p) => p.nom),
    }));
  });

  /** F24-C3, C4 : droit de modifier les tâches de ce projet (sans authentification, rien n'est restreint). */
  protected readonly peutModifier = computed(() => {
    const droits = this.droits;
    if (!droits) return true;
    droits.role();
    droits.moi();
    return droits.modifierProjet(this.projets().find((p) => p.id === this.projetId()));
  });

  protected readonly libellesStatut: Record<StatutTache, string> = LIBELLES_STATUT_TACHE;
  protected readonly formatFr = formatFr;
  protected readonly nombre = (n: number): string => format.format(n);

  protected ajouter(): void {
    if (!this.peutModifier()) return;
    this.ouvrirFormulaire(null);
  }

  protected modifier(tache: Tache): void {
    if (!this.peutModifier()) return;
    this.ouvrirFormulaire(tache);
  }

  /** Confirme puis supprime ; les successeurs perdent leur dépendance vers la tâche supprimée. */
  protected supprimer(tache: Tache): void {
    const successeurs = retirerDependances(tache.id, this.donnees()?.taches ?? []);
    const message = successeurs.length === 0
      ? 'Supprimer cette tâche ?'
      : `Supprimer la tâche « ${tache.nom} » ? Les tâches qui en dépendent (${successeurs.map((s) => s.nom).join(', ')}) ne l'auront plus comme prédécesseur.`;
    confirmer(this.dialog, message)
      .pipe(
        filter(Boolean),
        switchMap(() => this.retirer(tache.id, successeurs)),
      )
      .subscribe({
        next: () => this.notifications.succes('Tâche supprimée.'),
        error: () => this.notifications.erreur(),
      });
  }

  private retirer(id: Id, successeurs: Tache[]): Observable<void> {
    const mises: Observable<unknown> = successeurs.length === 0
      ? of(null)
      : forkJoin(successeurs.map((s) => this.tacheService.update(s)));
    return mises.pipe(switchMap(() => this.tacheService.delete(id)));
  }

  private ouvrirFormulaire(tache: Tache | null): void {
    if (this.projetId() === '') return;
    this.dialog.open<TacheFormulaire, DonneesTacheFormulaire>(TacheFormulaire, {
      data: { tache, projetId: this.projetId() },
      width: '640px',
      maxWidth: '95vw',
    });
  }
}
