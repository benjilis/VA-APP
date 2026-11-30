import { ficheDe } from '../../core/auth/droits';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { combineLatest, forkJoin } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { Id, IsoDate } from '../../core/domain/commun.model';
import { Affectation } from '../../core/domain/planning.model';
import { NotificationService } from '../../core/notifications/notification.service';
import { AffectationService } from '../../core/services/affectation.service';
import { CompetenceService } from '../../core/services/competence.service';
import { CongeService } from '../../core/services/conge.service';
import { EquipeService } from '../../core/services/equipe.service';
import { JourFerieService } from '../../core/services/jour-ferie.service';
import { LieuService } from '../../core/services/lieu.service';
import { ParametresService } from '../../core/services/parametres.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProfilService } from '../../core/services/profil.service';
import { ProjetService } from '../../core/services/projet.service';
import { TacheService } from '../../core/services/tache.service';
import { versIso } from '../../core/utils/dates';
import { CongeFormulaire } from '../conges/conge-formulaire';
import { AffectationFormulaire } from './affectation/affectation-formulaire';
import { AnnulationDeplacement, notifierDeplacement } from './deplacement/annulation-deplacement';
import { DecalageDialog } from './deplacement/decalage-dialog';
import { decalerAffectation, decalerSelection, deplacementAutorise, redimensionner } from './deplacement/deplacement';
import { SelectionPlanning } from './deplacement/selection-planning';
import { criteresVersParams, filtrerPlanning, paramsVersCriteres } from './filtres/filtres.logique';
import { CriteresPlanning, ReferentielsFiltres, criteresVides } from './filtres/filtres.model';
import { PlanningFiltres } from './filtres/planning-filtres';
import { decalerReference, joursDeLaPeriode, libellePeriode } from './grille/grille.logique';
import { PlanningGrille } from './grille/planning-grille';
import { injecterDroits } from '../../core/auth/injecter-droits';
import { CelluleCible, DonneesPlanning, VuePlanning } from './planning.model';

/** Paramètres de requête sous forme d'objet : valeur simple si le paramètre n'est pas répété. */
function versObjet(p: ParamMap): Record<string, string | string[]> {
  return Object.fromEntries(p.keys.map((k) => [k, p.getAll(k).length > 1 ? p.getAll(k) : (p.get(k) ?? '')]));
}

/** Page Planning : période, vue et interrupteurs au-dessus de la grille personnes x jours. */
@Component({
  selector: 'app-planning',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatProgressBarModule, MatSlideToggleModule, PlanningFiltres, PlanningGrille],
  host: { '(document:keydown.escape)': 'selection.vider()' },
  template: `
    <header class="barre">
      <h1>Planning</h1>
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
      <mat-slide-toggle data-testid="toggle-provisoires" [checked]="afficherProvisoires()" (change)="afficherProvisoires.set($event.checked)">
        Afficher les provisoires
      </mat-slide-toggle>
      @if (selection.ids().length > 0 && !estMembre()) {
        <button matButton="tonal" type="button" data-testid="btn-decaler-selection" (click)="decalerLaSelection()">Décaler la sélection…</button>
      }
    </header>

    <app-planning-filtres [(criteres)]="criteres" [referentiels]="referentiels()" />

    <section class="contenu-grille" aria-label="Grille de planning">
      @if (donneesFiltrees(); as d) {
        @if (d.personnes.length === 0 && !aucunePersonne()) {
          <div class="aucun-resultat" data-testid="aucun-resultat">
            <p>Aucune personne ne correspond à ces filtres.</p>
            <button matButton type="button" data-testid="effacer-filtres-vide" (click)="criteres.set(vides())">Effacer les filtres</button>
          </div>
        } @else {
          <app-planning-grille
            [donnees]="d"
            [jours]="jours()"
            [afficherProvisoires]="afficherProvisoires()"
            [selection]="selection.ids()"
            [estModifiable]="estModifiable()"
            [peutSaisirPour]="peutSaisirPour()"
            (celluleClic)="ouvrirAffectation(null, $event)"
            (affectationClic)="cliquerAffectation($event)"
            (confirmerProvisoire)="confirmer($event)"
            (ajouterConge)="ajouterConge($event)"
            (deplacement)="deplacer($event)"
            (redimensionnement)="redimensionnerFin($event)"
          />
        }
      } @else {
        <mat-progress-bar mode="indeterminate" aria-label="Chargement du planning" />
      }
    </section>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; }
    .barre { display: flex; align-items: center; gap: 16px; flex-shrink: 0; }
    h1 { margin: 0 8px 0 0; font: var(--mat-sys-headline-small); font-family: var(--mat-sys-brand-font, inherit); }
    .navigation { display: flex; gap: 8px; }
    .periode { margin: 0; min-width: 190px; font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .vues { display: inline-flex; margin-left: auto; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); overflow: hidden; background: var(--pl-surface); }
    .vues button {
      height: 36px; padding: 0 16px; border: 0; background: transparent; color: var(--pl-encre); font: inherit; font-weight: 500; cursor: pointer;
    }
    .vues button + button { border-left: 1px solid var(--pl-bordure); }
    .vues button[aria-pressed='true'] { background: var(--pl-accent); color: #fff; }
    .contenu-grille { flex: 1; min-height: 0; }
    .aucun-resultat {
      display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 32px 24px;
      background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m);
    }
    .aucun-resultat p { margin: 0; font-size: 14px; color: var(--pl-encre-2); }
  `,
})
export class PlanningPage {
  private readonly affectationService = inject(AffectationService);
  private readonly notifications = inject(NotificationService);
  private readonly dialog = inject(MatDialog);
  private readonly annulation = inject(AnnulationDeplacement);
  private readonly auth = inject(AuthService, { optional: true });
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly selection = inject(SelectionPlanning);
  protected readonly droits = injecterDroits();
  protected readonly estMembre = computed(() => this.droits !== null && !this.droits.creerAffectation());

  protected readonly vue = signal<VuePlanning>('semaine');
  private readonly reference = signal<IsoDate>(versIso(new Date()));
  protected readonly afficherProvisoires = signal(true);

  protected readonly jours = computed(() => joursDeLaPeriode(this.vue(), this.reference()));
  protected readonly periode = computed(() => libellePeriode(this.jours()));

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
      taches: inject(TacheService).watchAll(),
    }),
  );

  /** Données de la grille ; absentes tant que tout n'est pas chargé. Les personnes archivées sont écartées. */
  protected readonly donnees = computed<DonneesPlanning | null>(() => {
    const c = this.charge();
    return c ? { ...c, personnes: c.personnes.filter((p) => !p.archive) } : null;
  });

  protected readonly criteres = signal<CriteresPlanning>(paramsVersCriteres(this.route.snapshot.queryParams));
  protected readonly vides = criteresVides;

  /** F24 : prédicat « cette affectation est modifiable » ; recalculé quand les projets ou l'utilisateur changent. */
  protected readonly estModifiable = computed<(a: Affectation) => boolean>(() => {
    const projets = new Map((this.donnees()?.projets ?? []).map((p) => [p.id, p]));
    const droits = this.droits;
    if (!droits) return () => true;
    droits.role();
    droits.moi();
    return (a) => droits.modifierProjet(projets.get(a.projetId));
  });

  protected readonly peutSaisirPour = computed<(personneId: Id) => boolean>(() => {
    const droits = this.droits;
    if (!droits) return () => true;
    droits.role();
    droits.moi();
    return (personneId) => droits.saisirPour(personneId);
  });

  private readonly equipes = toSignal(inject(EquipeService).watchAll(), { initialValue: [] });
  private readonly lieux = toSignal(inject(LieuService).watchAll(), { initialValue: [] });

  protected readonly referentiels = computed<ReferentielsFiltres>(() => {
    const d = this.donnees();
    const noms = (l: { id: Id; nom: string }[]) => l.map(({ id, nom }) => ({ id, nom }));
    return {
      projets: noms(d?.projets ?? []),
      equipes: noms(this.equipes()),
      lieux: noms(this.lieux()),
      profils: noms(d?.profils ?? []),
      competences: noms(d?.competences ?? []),
    };
  });

  protected readonly donneesFiltrees = computed<DonneesPlanning | null>(() => {
    const d = this.donnees();
    return d ? filtrerPlanning(d, this.criteres(), this.jours(), undefined, ficheDe(this.auth?.user() ?? null, d.personnes)?.email) : null;
  });

  /** Vrai quand aucune personne active n'existe, avant tout filtrage. */
  protected readonly aucunePersonne = computed(() => (this.donnees()?.personnes.length ?? 0) === 0);

  constructor() {
    // URL -> critères (retour arrière, lien partagé) et critères -> URL, sans boucle : on compare les paramètres normalisés.
    const params = toSignal(this.route.queryParamMap);
    const normalises = (p: ParamMap): Record<string, string> =>
      criteresVersParams(paramsVersCriteres(versObjet(p)));
    effect(() => {
      const p = params();
      if (!p) return;
      if (JSON.stringify(normalises(p)) !== JSON.stringify(criteresVersParams(untracked(this.criteres)))) {
        this.criteres.set(paramsVersCriteres(versObjet(p)));
      }
    });
    effect(() => {
      const queryParams = criteresVersParams(this.criteres());
      const actuels = untracked(params);
      const courants = actuels ? normalises(actuels) : {};
      if (JSON.stringify(queryParams) !== JSON.stringify(courants)) {
        void this.router.navigate([], { queryParams, replaceUrl: true });
      }
    });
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

  protected confirmer(affectation: Affectation): void {
    if (!this.estModifiable()(affectation)) return;
    this.affectationService.update({ ...affectation, statut: 'confirmee' }).subscribe({
      next: () => this.notifications.succes('Affectation confirmée.'),
      error: () => this.notifications.erreur(),
    });
  }

  protected cliquerAffectation(e: { affectation: Affectation; ctrl: boolean }): void {
    if (!this.estModifiable()(e.affectation)) return;
    if (e.ctrl) {
      this.selection.basculer(e.affectation.id, true);
      return;
    }
    this.selection.vider();
    this.ouvrirAffectation(e.affectation);
  }

  protected ouvrirAffectation(affectation: Affectation | null, cellule?: CelluleCible): void {
    if (affectation ? !this.estModifiable()(affectation) : this.estMembre()) return;
    this.dialog.open(AffectationFormulaire, {
      data: affectation ? { affectation } : { affectation: null, personneId: cellule?.personneId, date: cellule?.date },
      width: '640px',
      maxWidth: '95vw',
    });
  }

  protected ajouterConge(cellule: CelluleCible): void {
    if (!this.peutSaisirPour()(cellule.personneId)) return;
    this.dialog.open(CongeFormulaire, {
      data: { conge: null, personneId: cellule.personneId, date: cellule.date },
      maxWidth: '95vw',
    });
  }

  protected decalerLaSelection(): void {
    this.dialog
      .open<DecalageDialog, void, number | undefined>(DecalageDialog)
      .afterClosed()
      .subscribe((jours) => {
        if (jours === undefined || jours === null) return;
        const toutes = this.charge()?.affectations ?? [];
        const modifiable = this.estModifiable();
        const ids = this.selection.ids().filter((id) => { const a = toutes.find((x) => x.id === id); return !!a && modifiable(a); });
        const avant = toutes.filter((a) => ids.includes(a.id));
        this.appliquer(avant, decalerSelection(toutes, ids, jours));
        this.selection.vider();
      });
  }

  protected deplacer(e: { affectation: Affectation; jours: number; personneId: Id | null }): void {
    if (!this.estModifiable()(e.affectation)) return;
    if (e.personneId !== null) {
      const cible = this.charge()?.personnes.find((p) => p.id === e.personneId);
      if (!deplacementAutorise(cible)) {
        this.notifications.erreur('Impossible de déplacer cette affectation vers une personne archivée ou absente.');
        return;
      }
    }
    this.appliquer([e.affectation], [decalerAffectation(e.affectation, e.jours, e.personneId ?? undefined)]);
  }

  protected redimensionnerFin(e: { affectation: Affectation; nouvelleFin: IsoDate }): void {
    if (!this.estModifiable()(e.affectation)) return;
    const apres = redimensionner(e.affectation, e.nouvelleFin);
    if (apres) this.appliquer([e.affectation], [apres]);
  }

  /** Enregistre les affectations modifiées, mémorise l'état d'avant pour « Annuler » puis confirme (F11-C5). */
  private appliquer(avant: Affectation[], apres: Affectation[]): void {
    if (apres.length === 0) return;
    this.annulation.memoriser(avant);
    forkJoin(apres.map((a) => this.affectationService.update(a))).subscribe({
      next: () => notifierDeplacement(this.notifications, this.annulation),
      error: () => this.notifications.erreur(),
    });
  }
}
