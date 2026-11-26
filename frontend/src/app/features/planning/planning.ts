import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { combineLatest } from 'rxjs';
import { IsoDate } from '../../core/domain/commun.model';
import { Affectation } from '../../core/domain/planning.model';
import { NotificationService } from '../../core/notifications/notification.service';
import { AffectationService } from '../../core/services/affectation.service';
import { CompetenceService } from '../../core/services/competence.service';
import { CongeService } from '../../core/services/conge.service';
import { JourFerieService } from '../../core/services/jour-ferie.service';
import { ParametresService } from '../../core/services/parametres.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProfilService } from '../../core/services/profil.service';
import { ProjetService } from '../../core/services/projet.service';
import { TacheService } from '../../core/services/tache.service';
import { versIso } from '../../core/utils/dates';
import { decalerReference, joursDeLaPeriode, libellePeriode } from './grille/grille.logique';
import { PlanningGrille } from './grille/planning-grille';
import { DonneesPlanning, VuePlanning } from './planning.model';

/** Page Planning : période, vue et interrupteurs au-dessus de la grille personnes x jours. */
@Component({
  selector: 'app-planning',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatProgressBarModule, MatSlideToggleModule, PlanningGrille],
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
    </header>

    <section class="contenu-grille" aria-label="Grille de planning">
      @if (donnees(); as d) {
        <app-planning-grille
          [donnees]="d"
          [jours]="jours()"
          [afficherProvisoires]="afficherProvisoires()"
          (confirmerProvisoire)="confirmer($event)"
        />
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
  `,
})
export class PlanningPage {
  private readonly affectationService = inject(AffectationService);
  private readonly notifications = inject(NotificationService);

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
    this.affectationService.update({ ...affectation, statut: 'confirmee' }).subscribe({
      next: () => this.notifications.succes('Affectation confirmée.'),
      error: () => this.notifications.erreur(),
    });
  }
}
