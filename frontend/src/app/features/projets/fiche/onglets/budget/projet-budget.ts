import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, map, switchMap } from 'rxjs';
import { injecterDroits } from '../../../../../core/auth/injecter-droits';
import { ContexteCapacite } from '../../../../../core/capacity';
import { DEVISE } from '../../../../../core/domain/constantes';
import { IsoDate } from '../../../../../core/domain/commun.model';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation, SaisieTemps } from '../../../../../core/domain/planning.model';
import { Phase, Projet } from '../../../../../core/domain/projet.model';
import { AffectationService } from '../../../../../core/services/affectation.service';
import { CongeService } from '../../../../../core/services/conge.service';
import { JourFerieService } from '../../../../../core/services/jour-ferie.service';
import { ParametresService } from '../../../../../core/services/parametres.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { SaisieTempsService } from '../../../../../core/services/saisie-temps.service';
import { lundiDe, versIso } from '../../../../../core/utils/dates';
import {
  LigneBudget, PointCumule, SyntheseBudget, detailParPersonne, detailParPhase, seriesCumulees, syntheseBudget,
} from './budget-projet.regles';
import { GraphiqueBudget } from './graphique-budget';

interface VueBudget {
  projet: Projet;
  semaineCourante: IsoDate;
  synthese: SyntheseBudget;
  parPhase: LigneBudget[];
  parPersonne: LigneBudget[];
  serie: PointCumule[];
}
/** `null` pendant le chargement, `'absent'` si le projet n'existe pas. */
type Etat = VueBudget | 'absent' | null;

const nombreFr = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const montantFr = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: DEVISE });
const NON_APPLICABLE = '—';

/** Nombre signé : le signe moins est explicite (le reste négatif ne repose pas sur la couleur seule). */
function signe(n: number, format: (v: number) => string): string {
  return n < 0 ? `-${format(-n)}` : format(n);
}

/** Onglet « Budget » de la fiche projet : indicateurs, graphique cumulatif et détail par phase et par personne (F21). */
@Component({
  selector: 'app-projet-budget',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, MatIconModule, MatProgressBarModule, GraphiqueBudget],
  template: `
    @let v = etat();
    @if (v === null) {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement du budget" />
    } @else if (v === 'absent') {
      <p class="vide">Projet introuvable.</p>
    } @else {
      @let s = v.synthese;
      @if (s.aucunBudget) {
        <p class="aucun-budget" data-testid="aucun-budget">Aucun budget défini.</p>
      }
      <section class="indicateurs" aria-label="Indicateurs du budget">
        @if (!s.aucunBudget) {
          <div class="indicateur" data-testid="indicateur-budget">
            <h2>Budget</h2>
            <p class="heures">{{ heures(s.budgetHeures) }}</p>
            @if (montants()) {
              <p class="montant">{{ montant(s.budgetMontant) }}</p>
            }
          </div>
        }
        <div class="indicateur" data-testid="indicateur-planifie">
          <h2>Planifié</h2>
          <p class="heures">{{ heures(s.planifieHeures) }}</p>
          @if (montants()) {
            <p class="montant">{{ montant(s.planifieMontant) }}</p>
          }
        </div>
        <div class="indicateur" data-testid="indicateur-realise">
          <h2>Réalisé à date</h2>
          <p class="heures">{{ heures(s.realiseHeures) }}</p>
          @if (montants()) {
            <p class="montant">{{ montant(s.realiseMontant) }}</p>
          }
        </div>
        @if (!s.aucunBudget) {
          <div class="indicateur" data-testid="indicateur-reste" [class.alerte]="s.depasse" [attr.data-alerte]="s.depasse ? 'true' : null">
            <h2>
              Reste à planifier
              @if (s.depasse) {
                <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">warning</mat-icon>
                <span class="sr-seulement">Budget dépassé</span>
              }
            </h2>
            <p class="heures">{{ heures(s.resteHeures) }}</p>
            @if (montants()) {
              <p class="montant">{{ montant(s.resteMontant) }}</p>
            }
          </div>
        }
      </section>
      @if (s.tauxManquant && montants()) {
        <p class="taux-manquant" data-testid="taux-manquant">
          <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">info</mat-icon>
          Montants incomplets : taux manquant pour au moins une personne (comptée à 0 {{ devise }}).
        </p>
      }
      <app-graphique-budget [points]="v.serie" [unite]="v.projet.typeBudget === 'montant' && montants() ? 'montant' : 'heures'" [semaineCourante]="v.semaineCourante" />
      <div class="detail">
        <section aria-labelledby="titre-phase">
          <h2 id="titre-phase">Détail par phase</h2>
          <ng-container *ngTemplateOutlet="tableau; context: { lignes: v.parPhase, testid: 'detail-phase', premiere: 'Phase', avecBudget: true }" />
        </section>
        <section aria-labelledby="titre-personne">
          <h2 id="titre-personne">Détail par personne</h2>
          <ng-container *ngTemplateOutlet="tableau; context: { lignes: v.parPersonne, testid: 'detail-personne', premiere: 'Personne', avecBudget: false }" />
        </section>
      </div>
    }

    <ng-template #tableau let-lignes="lignes" let-testid="testid" let-premiere="premiere" let-avecBudget="avecBudget">
      @if (lignes.length === 0) {
        <p class="vide">Aucune activité sur ce projet.</p>
      } @else {
        <div class="defilement">
          <table [attr.data-testid]="testid">
            <thead>
              <tr>
                <th scope="col">{{ premiere }}</th>
                @if (avecBudget) { <th scope="col" class="num">Budget (h)</th> }
                <th scope="col" class="num">Planifié (h)</th>
                @if (montants()) { <th scope="col" class="num">Planifié ({{ devise }})</th> }
                <th scope="col" class="num">Réalisé (h)</th>
                @if (montants()) { <th scope="col" class="num">Réalisé ({{ devise }})</th> }
                @if (avecBudget) { <th scope="col" class="num">Reste (h)</th> }
              </tr>
            </thead>
            <tbody>
              @for (l of lignes; track l.cle) {
                <tr>
                  <th scope="row">
                    {{ l.libelle }}
                    @if (l.tauxManquant && montants()) { <span class="puce-taux">taux manquant</span> }
                  </th>
                  @if (avecBudget) { <td class="num" data-col="budget-heures">{{ heures(l.budgetHeures) }}</td> }
                  <td class="num" data-col="planifie-heures">{{ nombre(l.planifieHeures) }}</td>
                  @if (montants()) { <td class="num" data-col="planifie-montant">{{ montant(l.planifieMontant) }}</td> }
                  <td class="num" data-col="realise-heures">{{ nombre(l.realiseHeures) }}</td>
                  @if (montants()) { <td class="num" data-col="realise-montant">{{ montant(l.realiseMontant) }}</td> }
                  @if (avecBudget) {
                    <td class="num" data-col="reste-heures" [class.alerte]="l.resteHeures !== null && l.resteHeures < 0">
                      {{ heures(l.resteHeures) }}
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </ng-template>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--pl-espace-4); }
    h2 { margin: 0; font: var(--mat-sys-title-medium); }
    .indicateurs { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    .indicateur { padding: var(--pl-espace-3) var(--pl-espace-4); border-left: 1px solid var(--pl-bordure); }
    .indicateur:first-child { border-left: 0; }
    .indicateur h2 { display: flex; align-items: center; gap: 4px; color: var(--pl-encre-2); font: var(--mat-sys-label-large); }
    .indicateur p { margin: 0; }
    .indicateur .heures { font: 600 28px/1.2 var(--mat-sys-brand-font, inherit); letter-spacing: -0.01em; }
    .indicateur .montant { color: var(--pl-encre-2); }
    .indicateur.alerte { background: var(--pl-alerte-fond); box-shadow: inset 4px 0 0 var(--pl-surcharge); }
    .indicateur.alerte h2, .indicateur.alerte .montant { color: var(--pl-alerte-texte); }
    .indicateur.alerte .heures { color: var(--pl-surcharge); }
    .indicateur mat-icon { width: 18px; height: 18px; font-size: 18px; color: var(--pl-surcharge); }
    .aucun-budget { margin: 0; padding: var(--pl-espace-2) var(--pl-espace-3); border: 1px dashed var(--pl-bordure); border-radius: var(--pl-rayon-m); color: var(--pl-encre-2); }
    .taux-manquant { display: flex; align-items: center; gap: var(--pl-espace-2); margin: 0; padding: var(--pl-espace-2) var(--pl-espace-3); background: var(--pl-sous-utilisation-fond); color: var(--pl-sous-utilisation); border-radius: var(--pl-rayon-m); }
    .taux-manquant mat-icon { width: 20px; height: 20px; font-size: 20px; }
    .detail { display: grid; grid-template-columns: repeat(auto-fit, minmax(480px, 1fr)); gap: var(--pl-espace-4); align-items: start; }
    .detail section { display: flex; flex-direction: column; gap: var(--pl-espace-2); min-width: 0; }
    .defilement { overflow-x: auto; background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 6px var(--pl-espace-3); border-top: 1px solid var(--pl-bordure); text-align: left; white-space: nowrap; }
    thead th { border-top: 0; background: var(--pl-weekend); color: var(--pl-encre-2); font: var(--mat-sys-label-large); }
    tbody th { font-weight: 500; }
    .num { text-align: right; }
    td.alerte { color: var(--pl-surcharge); font-weight: 600; }
    .puce-taux { margin-left: var(--pl-espace-2); padding: 1px 6px; border-radius: var(--pl-rayon-s); background: var(--pl-sous-utilisation-fond); color: var(--pl-sous-utilisation); font-size: 12px; font-weight: 500; }
    .vide { margin: 0; color: var(--pl-encre-2); }
    .sr-seulement { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  `,
})
export class ProjetBudget {
  private readonly route = inject(ActivatedRoute);
  private readonly projets = inject(ProjetService);
  private readonly phases = inject(PhaseService);
  private readonly personnes = inject(PersonneService);
  private readonly affectations = inject(AffectationService);
  private readonly saisies = inject(SaisieTempsService);
  private readonly conges = inject(CongeService);
  private readonly joursFeries = inject(JourFerieService);
  private readonly parametres = inject(ParametresService);

  protected readonly devise = DEVISE;
  private readonly droits = injecterDroits();
  /** F24-C4 : sans le droit « voir les montants », seules les heures sont affichées. */
  protected readonly montants = computed(() => this.droits?.voirMontants() ?? true);

  protected readonly etat = toSignal<Etat, Etat>(
    (this.route.parent ?? this.route).paramMap.pipe(
      map((p) => p.get('id') ?? ''),
      switchMap((id) =>
        combineLatest([
          this.projets.watchAll(), this.phases.watchAll(), this.personnes.watchAll(), this.affectations.watchAll(),
          this.saisies.watchAll(), this.conges.watchAll(), this.joursFeries.watchAll(), this.parametres.watch(),
        ]).pipe(
          map(([projets, phases, personnes, affectations, saisies, conges, joursFeries, parametres]): Etat => {
            const projet = projets.find((p) => p.id === id);
            if (!projet) return 'absent';
            const ctx: ContexteCapacite = { parametres, joursFeries, conges, affectations };
            return this.vue(projet, phases, personnes, affectations, saisies, ctx);
          }),
        ),
      ),
    ),
    { initialValue: null },
  );

  private vue(
    projet: Projet, phases: Phase[], personnes: Personne[], affectations: Affectation[], saisies: SaisieTemps[],
    ctx: ContexteCapacite,
  ): VueBudget {
    const aujourdhui = versIso(new Date());
    return {
      projet,
      semaineCourante: lundiDe(aujourdhui),
      synthese: syntheseBudget(projet, personnes, affectations, saisies, ctx, aujourdhui),
      parPhase: detailParPhase(projet, phases, personnes, affectations, saisies, ctx, aujourdhui),
      parPersonne: detailParPersonne(projet, personnes, affectations, saisies, ctx, aujourdhui),
      serie: seriesCumulees(projet, personnes, affectations, saisies, ctx, aujourdhui),
    };
  }

  protected nombre(n: number): string {
    return signe(n, (v) => nombreFr.format(v));
  }

  protected heures(n: number | null): string {
    return n === null ? NON_APPLICABLE : `${this.nombre(n)} h`;
  }

  protected montant(n: number | null): string {
    return n === null ? NON_APPLICABLE : signe(n, (v) => montantFr.format(v));
  }
}
