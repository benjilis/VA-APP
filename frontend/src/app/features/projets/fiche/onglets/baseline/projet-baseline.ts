import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { injecterDroits } from '../../../../../core/auth/injecter-droits';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, concat, defer, filter, last, map, Observable, of, switchMap, toArray } from 'rxjs';
import { Baseline, Projet } from '../../../../../core/domain/projet.model';
import { NotificationService } from '../../../../../core/notifications/notification.service';
import { AffectationService } from '../../../../../core/services/affectation.service';
import { BaselineService } from '../../../../../core/services/baseline.service';
import { CongeService } from '../../../../../core/services/conge.service';
import { JourFerieService } from '../../../../../core/services/jour-ferie.service';
import { ParametresService } from '../../../../../core/services/parametres.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { formatFr, versIso } from '../../../../../core/utils/dates';
import { confirmer } from '../../../../../shared/ui/confirmation-dialog';
import { comparer, construireBaseline, LigneComparaison } from './baseline.regles';

const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const entier = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const VIDE = '—';

/** Onglet « Baseline » : figer l'état du projet et suivre les écarts (F16). */
@Component({
  selector: 'app-projet-baseline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatProgressBarModule],
  template: `
    <div class="entete">
      <div class="titre">
        <h2>Baseline</h2>
        @if (active(); as b) {
          <p class="meta">Figée le {{ formatFr(b.dateCreation) }}</p>
        }
      </div>
      @if (peutModifier()) {
        <button matButton="filled" type="button" (click)="figer()">Figer la baseline</button>
      }
    </div>

    @if (etat(); as e) {
      @if (e.lignes.length > 0) {
        <table class="tableau">
          <thead>
            <tr>
              <th scope="col"><span class="visuellement-cache">Alerte</span></th>
              <th scope="col">Élément</th>
              <th scope="col"><span class="visuellement-cache">État</span></th>
              <th scope="col" class="num">Heures baseline</th>
              <th scope="col" class="num">Heures planifiées</th>
              <th scope="col" class="num">Écart (h)</th>
              <th scope="col" class="num">Écart (%)</th>
              <th scope="col">Fin baseline</th>
              <th scope="col">Fin actuelle</th>
              <th scope="col" class="num">Écart (jours)</th>
            </tr>
          </thead>
          <tbody>
            @for (l of e.lignes; track l.type + l.cibleId) {
              <tr [attr.data-type]="l.type" [attr.data-alerte]="l.alerte" [attr.data-etat]="l.etat">
                <td class="signal" data-col="alerte">
                  @if (l.alerte) {
                    <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">warning</mat-icon>
                    <span class="visuellement-cache">Écart à surveiller</span>
                  }
                </td>
                <td data-col="nom"><span class="nom">{{ l.nom }}</span></td>
                <td data-col="etat">
                  @if (l.etat === 'ajoute') { <span class="badge">Ajouté</span> }
                  @if (l.etat === 'supprime') { <span class="badge">Supprimé</span> }
                </td>
                <td class="num" data-col="heures-baseline">{{ heures(l.heuresBaseline) }}</td>
                <td class="num" data-col="heures-planifiees">{{ heures(l.heuresPlanifiees) }}</td>
                <td class="num" data-col="ecart-heures">{{ signe(l.ecartHeures, 'h') }}</td>
                <td class="num" data-col="ecart-pourcent">{{ pourcent(l.ecartPourcent) }}</td>
                <td data-col="fin-baseline">{{ date(l.finBaseline) }}</td>
                <td data-col="fin-actuelle">{{ date(l.finActuelle) }}</td>
                <td class="num" data-col="ecart-jours">{{ signe(l.ecartJours, 'j') }}</td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <p class="vide">Aucune baseline. Figez-en une pour suivre les écarts.</p>
      }
    } @else {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement de la baseline" />
    }
  `,
  styles: `
    .entete { display: flex; align-items: center; gap: var(--pl-espace-4); margin-bottom: var(--pl-espace-4); }
    .titre { flex: 1; }
    .titre h2 { margin: 0; font: var(--mat-sys-title-large); }
    .meta { margin: 2px 0 0; color: var(--pl-encre-2); }
    .tableau {
      width: 100%; border-collapse: separate; border-spacing: 0; background: var(--pl-surface);
      border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m);
    }
    th, td { padding: 8px 12px; text-align: left; border-bottom: 1px solid var(--pl-bordure); white-space: nowrap; }
    th { font: var(--mat-sys-label-large); color: var(--pl-encre-2); background: var(--pl-papier); }
    tbody tr:last-child td { border-bottom: 0; }
    tbody tr:hover td { background: var(--pl-papier); }
    .num { text-align: right; }
    tr[data-type='projet'] td { font-weight: 600; }
    tr[data-type='tache'] .nom { padding-left: var(--pl-espace-4); }
    .signal { width: 28px; padding-right: 0; color: var(--pl-surcharge); }
    .signal mat-icon { width: 18px; height: 18px; font-size: 18px; vertical-align: middle; }
    tr[data-alerte='true'] td { background: var(--pl-alerte-fond); }
    tr[data-alerte='true'] td[data-col='nom'] { box-shadow: inset 3px 0 0 var(--pl-surcharge); }
    tr[data-alerte='true'] td[data-col='ecart-heures'], tr[data-alerte='true'] td[data-col='ecart-pourcent'],
    tr[data-alerte='true'] td[data-col='ecart-jours'] { color: var(--pl-alerte-texte); font-weight: 600; }
    tr[data-alerte='true']:hover td { background: var(--pl-alerte-fond); }
    tr[data-etat='supprime'] td[data-col='nom'] .nom { text-decoration: line-through; color: var(--pl-encre-2); }
    .badge {
      display: inline-block; padding: 1px 8px; border-radius: var(--pl-rayon-s);
      background: var(--pl-accent-clair); color: var(--pl-accent-fonce); font: var(--mat-sys-label-medium);
    }
    tr[data-etat='supprime'] .badge { background: var(--pl-weekend); color: var(--pl-encre-2); }
    .visuellement-cache {
      position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
    }
    .vide { max-width: 60ch; color: var(--pl-encre-2); }
  `,
})
export class ProjetBaseline {
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly baselineService = inject(BaselineService);
  private readonly notifications = inject(NotificationService);
  private readonly droits = injecterDroits();

  private readonly projetId = toSignal(
    (this.route.parent ?? this.route).paramMap.pipe(map((p) => p.get('id') ?? '')),
    { initialValue: '' },
  );

  private readonly donnees = toSignal(
    combineLatest({
      projets: inject(ProjetService).watchAll(),
      phases: inject(PhaseService).watchAll(),
      taches: inject(TacheService).watchAll(),
      affectations: inject(AffectationService).watchAll(),
      personnes: inject(PersonneService).watchAll(),
      joursFeries: inject(JourFerieService).watchAll(),
      conges: inject(CongeService).watchAll(),
      parametres: inject(ParametresService).watch(),
      baselines: this.baselineService.watchAll(),
    }),
  );

  /** F24-C3, C4 : droit de figer la baseline de ce projet (sans authentification, rien n'est restreint). */
  protected readonly peutModifier = computed(() => {
    const droits = this.droits;
    if (!droits) return true;
    droits.role();
    droits.moi();
    return droits.modifierProjet(this.donnees()?.projets.find((p) => p.id === this.projetId()));
  });

  /** Baseline active du projet : la plus récente (il n'y en a qu'une en fonctionnement normal). */
  protected readonly active = computed<Baseline | undefined>(() =>
    (this.donnees()?.baselines ?? [])
      .filter((b) => b.projetId === this.projetId())
      .sort((a, b) => b.dateCreation.localeCompare(a.dateCreation))[0],
  );

  /** `undefined` pendant le chargement ; sinon les lignes de comparaison (vide sans baseline). */
  protected readonly etat = computed<{ lignes: LigneComparaison[] } | undefined>(() => {
    const d = this.donnees();
    const projet = d?.projets.find((p) => p.id === this.projetId());
    if (!d) return undefined;
    const baseline = this.active();
    if (!baseline || !projet) return { lignes: [] };
    return { lignes: comparer(baseline, this.etatActuel(projet)) };
  });

  protected readonly formatFr = formatFr;

  protected heures(valeur: number | null): string {
    return valeur === null ? VIDE : nombre.format(valeur);
  }

  protected signe(valeur: number | null, unite: string): string {
    if (valeur === null) return VIDE;
    return `${valeur > 0 ? '+' : ''}${nombre.format(valeur)} ${unite}`;
  }

  protected pourcent(valeur: number | null): string {
    if (valeur === null) return VIDE;
    const arrondi = Math.round(valeur);
    return `${arrondi > 0 ? '+' : ''}${entier.format(arrondi)} %`;
  }

  protected date(valeur: string | null): string {
    return valeur === null ? VIDE : formatFr(valeur);
  }

  /** Fige l'état actuel ; une baseline existante n'est remplacée qu'après confirmation (F16-C1). */
  protected figer(): void {
    if (!this.peutModifier()) return;
    const donnees = this.donnees();
    const projet = donnees?.projets.find((p) => p.id === this.projetId());
    if (!donnees || !projet) return;
    const existantes = donnees.baselines.filter((b) => b.projetId === projet.id);
    const ancienne = this.active();
    const confirmation: Observable<boolean> = ancienne
      ? confirmer(this.dialog, `Remplacer la baseline du ${formatFr(ancienne.dateCreation)} ?`)
      : of(true);
    confirmation
      .pipe(
        filter(Boolean),
        switchMap(() =>
          concat(
            ...existantes.map((b) => defer(() => this.baselineService.delete(b.id))),
            defer(() => this.baselineService.create(this.etatActuel(projet))),
          ).pipe(toArray(), last()),
        ),
      )
      .subscribe({
        next: () => this.notifications.succes('Baseline figée.'),
        error: () => this.notifications.erreur(),
      });
  }

  private etatActuel(projet: Projet): Omit<Baseline, 'id'> {
    const d = this.donnees()!;
    const ctx = {
      parametres: d.parametres, joursFeries: d.joursFeries, conges: d.conges, affectations: d.affectations,
    };
    return construireBaseline(projet, d.phases, d.taches, d.affectations, d.personnes, ctx, versIso(new Date()));
  }
}
