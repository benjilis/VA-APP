import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, filter, forkJoin, map, of, switchMap } from 'rxjs';
import { injecterDroits } from '../../../../../core/auth/injecter-droits';
import { pourcentageBudgetPlanifie } from '../../../../../core/capacity';
import { Id, IsoDate } from '../../../../../core/domain/commun.model';
import { texteSurCouleur } from '../../../../../core/domain/constantes';
import { Affectation } from '../../../../../core/domain/planning.model';
import { Jalon, Phase } from '../../../../../core/domain/projet.model';
import { NotificationService } from '../../../../../core/notifications/notification.service';
import { AffectationService } from '../../../../../core/services/affectation.service';
import { CompetenceService } from '../../../../../core/services/competence.service';
import { CongeService } from '../../../../../core/services/conge.service';
import { JalonService } from '../../../../../core/services/jalon.service';
import { JourFerieService } from '../../../../../core/services/jour-ferie.service';
import { ParametresService } from '../../../../../core/services/parametres.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProfilService } from '../../../../../core/services/profil.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { formatFr, versIso } from '../../../../../core/utils/dates';
import { confirmer } from '../../../../../shared/ui/confirmation-dialog';
import { AffectationFormulaire, DonneesFormulaireAffectation } from '../../../../planning/affectation/affectation-formulaire';
import {
  decalerReference, joursDeLaPeriode, libellePeriode, placerAffectations, segmentVisible,
} from '../../../../planning/grille/grille.logique';
import { PlanningGrille } from '../../../../planning/grille/planning-grille';
import { CelluleCible, DonneesPlanning, VuePlanning } from '../../../../planning/planning.model';
import { DonneesJalonFormulaire, JalonFormulaire } from './jalon-formulaire';
import { DonneesPhaseFormulaire, PhaseFormulaire } from './phase-formulaire';
import { LIBELLES_STATUT_JALON, PlanPanneau, StatutAffiche } from './plan-panneau';
import { elementsUtilisantPhase, jalonEnRetard, libelleBudgetRestant, personnesDuPlan } from './plan.regles';

interface BarrePhase {
  phase: Phase;
  debutIndex: number;
  finIndex: number;
  tronqueAvant: boolean;
  tronqueApres: boolean;
  piste: number;
  texte: string;
}

interface MarqueurJalon {
  jalon: Jalon;
  index: number;
  rang: number;
  statut: StatutAffiche;
}

/** Onglet « Plan » d'un projet : phases, jalons et grille des personnes affectées (F13, F15). */
@Component({
  selector: 'app-projet-plan',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatProgressBarModule, PlanningGrille, PlanPanneau],
  template: `
    @if (plan(); as v) {
      <header class="barre">
        <div class="navigation" role="group" aria-label="Période">
          <button matButton="outlined" type="button" data-testid="btn-precedent" (click)="decaler(-1)">Précédent</button>
          <button matButton="outlined" type="button" data-testid="btn-aujourdhui" (click)="aujourdhui()">Aujourd'hui</button>
          <button matButton="outlined" type="button" data-testid="btn-suivant" (click)="decaler(1)">Suivant</button>
        </div>
        <p class="periode" data-testid="periode" aria-live="polite">{{ periode() }}</p>
        <div class="vues" role="group" aria-label="Vue">
          <button type="button" data-testid="vue-semaine" [attr.aria-pressed]="vue() === 'semaine'" (click)="changerVue('semaine')">Semaine</button>
          <button type="button" data-testid="vue-mois" [attr.aria-pressed]="vue() === 'mois'" (click)="changerVue('mois')">Mois</button>
        </div>
      </header>

      <div class="zone">
        <div class="zone-contenu" [class.compact]="jours().length > 10" [style.--nb-jours]="jours().length">
          <div class="bandeau" data-testid="plan-bandeau">
            <div class="identite">
              <h2 class="nom" data-testid="plan-nom-projet">{{ v.projet.nom }}</h2>
              @if (budget(); as b) {
                <p class="budget" data-testid="plan-budget" [class.depasse]="(pourcentage() ?? 0) > 100">{{ b }}</p>
                <div class="jauge" aria-hidden="true">
                  <span
                    [style.width.%]="min100(pourcentage() ?? 0)"
                    [style.background-color]="(pourcentage() ?? 0) > 100 ? 'var(--pl-surcharge)' : v.projet.couleur"
                  ></span>
                </div>
              }
            </div>
            <div class="pistes">
              @for (b of barres(); track b.phase.id) {
                <div
                  class="phase"
                  data-testid="plan-phase-barre"
                  [attr.data-phase-id]="b.phase.id"
                  [attr.title]="b.texte"
                  [class.tronque-avant]="b.tronqueAvant"
                  [class.tronque-apres]="b.tronqueApres"
                  [style.--couleur]="b.phase.couleur"
                  [style.--texte]="texteSur(b.phase.couleur)"
                  [style.grid-column]="b.debutIndex + 1 + ' / ' + (b.finIndex + 2)"
                  [style.grid-row]="b.piste + 1"
                >
                  <span class="phase-nom">{{ b.phase.nom }}</span>
                </div>
              }
              @for (m of marqueurs(); track m.jalon.id) {
                <div
                  data-testid="plan-jalon-marqueur"
                  [class]="'jalon statut-' + m.statut"
                  [attr.data-jalon-id]="m.jalon.id"
                  [attr.data-date]="m.jalon.date"
                  [attr.title]="m.jalon.nom + ' - ' + formatFr(m.jalon.date) + ' - ' + libelles[m.statut]"
                  [style.grid-column]="m.index + 1"
                  [style.grid-row]="nbPistes() + m.rang + 1"
                >
                  <span class="losange" aria-hidden="true"></span>
                  <span class="jalon-nom">{{ m.jalon.nom }}</span>
                </div>
              }
              @if (barres().length === 0 && marqueurs().length === 0) {
                <p class="bandeau-vide">Aucune phase ni jalon sur cette période.</p>
              }
            </div>
          </div>

          @if (v.vide) {
            <p class="vide" data-testid="plan-vide">Aucune affectation sur ce projet. Cliquez dans la grille pour en créer une.</p>
          }

          <app-planning-grille
            [donnees]="v.donnees"
            [jours]="jours()"
            [projetMisEnAvant]="v.projet.id"
            [estModifiable]="estModifiable()"
            (celluleClic)="creerAffectation(v.projet.id, $event)"
            (affectationClic)="modifierAffectation(v.projet.id, $event.affectation)"
          />
        </div>
      </div>

      <app-plan-panneau
        [phases]="v.phases"
        [jalons]="v.jalons"
        [modifiable]="peutModifier()"
        (modifierPhase)="ouvrirPhase($event)"
        (supprimerPhase)="supprimerPhase($event)"
        (modifierJalon)="ouvrirJalon($event)"
        (supprimerJalon)="supprimerJalon($event)"
      />
    } @else if (chargement()) {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement du plan" />
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--pl-espace-4); }
    .barre { display: flex; align-items: center; gap: var(--pl-espace-4); }
    .navigation { display: flex; gap: var(--pl-espace-2); }
    .periode { margin: 0; min-width: 190px; font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .vues { display: inline-flex; margin-left: auto; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); overflow: hidden; background: var(--pl-surface); }
    .vues button {
      height: 36px; padding: 0 16px; border: 0; background: transparent; color: var(--pl-encre); font: inherit; font-weight: 500; cursor: pointer;
    }
    .vues button + button { border-left: 1px solid var(--pl-bordure); }
    .vues button[aria-pressed='true'] { background: var(--pl-accent); color: #fff; }

    .zone { overflow-x: auto; }
    .zone-contenu {
      --largeur-identite: 296px; --largeur-colonne: 88px;
      min-width: calc(var(--largeur-identite) + var(--nb-jours) * var(--largeur-colonne));
    }
    .zone-contenu.compact { --largeur-colonne: 46px; }

    .bandeau {
      display: grid; grid-template-columns: var(--largeur-identite) minmax(0, 1fr);
      background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-bottom: 0;
      border-radius: var(--pl-rayon-m) var(--pl-rayon-m) 0 0;
    }
    .identite { padding: var(--pl-espace-3); border-right: 1px solid var(--pl-bordure); min-width: 0; }
    .nom { margin: 0; font: var(--mat-sys-title-medium); font-family: var(--mat-sys-brand-font, inherit); overflow-wrap: anywhere; }
    .budget { margin: var(--pl-espace-1) 0 var(--pl-espace-2); color: var(--pl-encre-2); font-variant-numeric: tabular-nums; }
    .budget.depasse { color: var(--pl-surcharge); font-weight: 600; }
    .jauge { height: 4px; border-radius: 2px; background: var(--pl-bordure); overflow: hidden; }
    .jauge span { display: block; height: 100%; }

    .pistes {
      display: grid; grid-template-columns: repeat(var(--nb-jours), minmax(0, 1fr)); grid-auto-rows: 28px; align-content: center;
      row-gap: 2px; padding: var(--pl-espace-2) 0; min-height: 56px;
      background-image: linear-gradient(to right, var(--pl-bordure) 1px, transparent 1px);
      background-size: calc(100% / var(--nb-jours)) 100%;
    }
    .phase {
      display: flex; align-items: center; min-width: 0; margin: 0 2px; padding: 0 var(--pl-espace-2);
      border-radius: var(--pl-rayon-s); background: var(--couleur); color: var(--texte); font-size: 12px; font-weight: 600;
    }
    .phase.tronque-avant { margin-left: 0; border-top-left-radius: 0; border-bottom-left-radius: 0; }
    .phase.tronque-apres { margin-right: 0; border-top-right-radius: 0; border-bottom-right-radius: 0; }
    .phase-nom { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .jalon { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0 var(--pl-espace-1) 0 6px; font-size: 12px; }
    .jalon-nom { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .compact .jalon-nom { display: none; }
    .jalon.statut-en_retard { color: var(--pl-surcharge); font-weight: 600; }
    .losange { flex: none; width: 10px; height: 10px; transform: rotate(45deg); border: 2px solid var(--pl-encre); background: var(--pl-surface); }
    .statut-atteint .losange, .losange.statut-atteint { background: var(--pl-encre); }
    .statut-manque .losange, .losange.statut-manque { border-style: dashed; border-color: var(--pl-encre-2); }
    .statut-en_retard .losange, .losange.statut-en_retard { border-color: var(--pl-surcharge); background: var(--pl-alerte-fond); }
    .bandeau-vide { grid-column: 1 / -1; margin: 0; padding: 0 var(--pl-espace-3); align-self: center; color: var(--pl-encre-2); }
    .vide {
      margin: 0; padding: var(--pl-espace-2) var(--pl-espace-3); background: var(--pl-accent-clair);
      border: 1px solid var(--pl-bordure); border-bottom: 0; color: var(--pl-encre);
    }
    app-planning-grille { border-top-left-radius: 0; border-top-right-radius: 0; }

  `,
})
export class ProjetPlan {
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly affectationService = inject(AffectationService);
  private readonly tacheService = inject(TacheService);
  private readonly phaseService = inject(PhaseService);
  private readonly jalonService = inject(JalonService);
  private readonly droits = injecterDroits();

  protected readonly libelles = LIBELLES_STATUT_JALON;
  protected readonly formatFr = formatFr;
  protected readonly texteSur = texteSurCouleur;

  protected readonly vue = signal<VuePlanning>('semaine');
  private readonly reference = signal<IsoDate>(versIso(new Date()));
  protected readonly jours = computed(() => joursDeLaPeriode(this.vue(), this.reference()));
  protected readonly periode = computed(() => libellePeriode(this.jours()));

  private readonly projetId = toSignal((this.route.parent ?? this.route).paramMap.pipe(map((p) => p.get('id') ?? '')), {
    initialValue: '',
  });

  private readonly charge = toSignal(
    combineLatest({
      personnes: inject(PersonneService).watchAll(),
      projets: inject(ProjetService).watchAll(),
      profils: inject(ProfilService).watchAll(),
      competences: inject(CompetenceService).watchAll(),
      affectations: this.affectationService.watchAll(),
      conges: inject(CongeService).watchAll(),
      joursFeries: inject(JourFerieService).watchAll(),
      parametres: inject(ParametresService).watch(),
      taches: this.tacheService.watchAll(),
      phases: this.phaseService.watchAll(),
      jalons: this.jalonService.watchAll(),
    }),
  );
  protected readonly chargement = computed(() => this.charge() === undefined);

  private readonly projet = computed(() => this.charge()?.projets.find((p) => p.id === this.projetId()));

  private readonly phases = computed(() =>
    (this.charge()?.phases ?? [])
      .filter((p) => p.projetId === this.projetId())
      .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut) || a.nom.localeCompare(b.nom)),
  );

  private readonly jalons = computed(() => {
    const aujourdhui = versIso(new Date());
    return (this.charge()?.jalons ?? [])
      .filter((j) => j.projetId === this.projetId())
      .sort((a, b) => a.date.localeCompare(b.date) || a.nom.localeCompare(b.nom))
      .map((jalon) => ({
        ...jalon,
        statutAffiche: (jalonEnRetard(jalon, aujourdhui) ? 'en_retard' : jalon.statut) as StatutAffiche,
      }));
  });

  protected readonly pourcentage = computed(() => {
    const c = this.charge();
    const p = this.projet();
    if (!c || !p) return null;
    const { parametres, joursFeries, conges, affectations } = c;
    return pourcentageBudgetPlanifie(p, c.personnes, { parametres, joursFeries, conges, affectations });
  });
  protected readonly budget = computed(() => libelleBudgetRestant(this.pourcentage()));

  protected readonly barres = computed<BarrePhase[]>(() => {
    const jours = this.jours();
    return placerAffectations(this.phases(), jours).flatMap((piste, i) =>
      piste.map((phase) => ({
        phase,
        ...segmentVisible(phase, jours)!,
        piste: i,
        texte: `${phase.nom} - du ${formatFr(phase.dateDebut)} au ${formatFr(phase.dateFin)}`,
      })),
    );
  });
  protected readonly nbPistes = computed(() => Math.max(1, ...this.barres().map((b) => b.piste + 1)));

  protected readonly marqueurs = computed<MarqueurJalon[]>(() => {
    const jours = this.jours();
    const rangs = new Map<number, number>();
    const resultat: MarqueurJalon[] = [];
    for (const j of this.jalons()) {
      const index = jours.indexOf(j.date);
      if (index === -1) continue;
      const rang = rangs.get(index) ?? 0;
      rangs.set(index, rang + 1);
      resultat.push({ jalon: j, index, rang, statut: j.statutAffiche });
    }
    return resultat;
  });

  /** Tout ce que le gabarit affiche ; absent tant que le projet n'est pas chargé ou s'il est inconnu. */
  /** F24-C3, C4 : droit de modifier le plan de ce projet (sans authentification, rien n'est restreint). */
  protected readonly peutModifier = computed(() => {
    const droits = this.droits;
    if (!droits) return true;
    droits.role();
    droits.moi();
    return droits.modifierProjet(this.projet());
  });
  protected readonly estModifiable = computed<(a: Affectation) => boolean>(() => {
    const autorise = this.peutModifier();
    return () => autorise;
  });

  protected readonly plan = computed(() => {
    const c = this.charge();
    const projet = this.projet();
    if (!c || !projet) return null;
    const personnes = personnesDuPlan(projet, c.personnes.filter((p) => !p.archive), c.affectations, this.jours());
    const ids = new Set(personnes.map((p) => p.id));
    const donnees: DonneesPlanning = {
      personnes, projets: c.projets, profils: c.profils, competences: c.competences,
      affectations: c.affectations.filter((a) => ids.has(a.personneId)),
      conges: c.conges, joursFeries: c.joursFeries, parametres: c.parametres,
    };
    return {
      projet, donnees, phases: this.phases(), jalons: this.jalons(),
      vide: !c.affectations.some((a) => a.projetId === projet.id),
    };
  });

  protected min100(valeur: number): number {
    return Math.min(100, Math.max(0, valeur));
  }

  protected decaler(sens: 1 | -1): void {
    this.reference.update((r) => decalerReference(this.vue(), r, sens));
  }

  protected aujourdhui(): void {
    this.reference.set(versIso(new Date()));
  }

  protected changerVue(vue: VuePlanning): void {
    this.vue.set(vue);
  }

  protected creerAffectation(projetId: Id, cible: CelluleCible): void {
    if (!this.peutModifier()) return;
    this.dialog.open<AffectationFormulaire, DonneesFormulaireAffectation>(AffectationFormulaire, {
      data: { affectation: null, projetId, personneId: cible.personneId, date: cible.date },
      width: '560px',
      maxWidth: '95vw',
    });
  }

  /** Les blocs grisés d'autres projets restent en lecture seule : on ne modifie que ceux du projet. */
  protected modifierAffectation(projetId: Id, affectation: Affectation): void {
    if (affectation.projetId !== projetId || !this.peutModifier()) return;
    this.dialog.open<AffectationFormulaire, DonneesFormulaireAffectation>(AffectationFormulaire, {
      data: { affectation },
      width: '560px',
      maxWidth: '95vw',
    });
  }

  protected ouvrirPhase(phase: Phase | null): void {
    const projet = this.projet();
    if (!projet || !this.peutModifier()) return;
    this.dialog.open<PhaseFormulaire, DonneesPhaseFormulaire>(PhaseFormulaire, {
      data: { phase, projet },
      width: '600px',
      maxWidth: '95vw',
    });
  }

  protected ouvrirJalon(jalon: Jalon | null): void {
    const projet = this.projet();
    if (!projet || !this.peutModifier()) return;
    this.dialog.open<JalonFormulaire, DonneesJalonFormulaire>(JalonFormulaire, {
      data: { jalon, projet },
      width: '540px',
      maxWidth: '95vw',
    });
  }

  /** F13-C4 : une phase utilisée est supprimée après confirmation ; ses affectations et tâches sont détachées. */
  protected supprimerPhase(phase: Phase): void {
    const c = this.charge();
    if (!c) return;
    const utilises = elementsUtilisantPhase(phase.id, c.affectations, c.taches);
    const message =
      utilises.total > 0
        ? `Cette phase est utilisée par ${utilises.total} élément(s). Ils seront détachés de la phase.`
        : 'Supprimer cette phase ?';
    confirmer(this.dialog, message)
      .pipe(
        filter((ok) => ok),
        switchMap(() => {
          const detachements = [
            ...c.affectations
              .filter((a) => utilises.affectationIds.includes(a.id))
              .map((a) => this.affectationService.update({ ...a, phaseId: null })),
            ...c.taches
              .filter((t) => utilises.tacheIds.includes(t.id))
              .map((t) => this.tacheService.update({ ...t, phaseId: null })),
          ];
          return (detachements.length > 0 ? forkJoin(detachements) : of([])).pipe(
            switchMap(() => this.phaseService.delete(phase.id)),
          );
        }),
      )
      .subscribe({
        next: () => this.notifications.succes('Phase supprimée.'),
        error: () => this.notifications.erreur(),
      });
  }

  protected supprimerJalon(jalon: Jalon): void {
    confirmer(this.dialog, 'Supprimer ce jalon ?')
      .pipe(
        filter((ok) => ok),
        switchMap(() => this.jalonService.delete(jalon.id)),
      )
      .subscribe({
        next: () => this.notifications.succes('Jalon supprimé.'),
        error: () => this.notifications.erreur(),
      });
  }
}
