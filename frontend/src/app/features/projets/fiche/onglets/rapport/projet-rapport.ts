import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, effect, inject, signal, untracked } from '@angular/core';
import { injecterDroits } from '../../../../../core/auth/injecter-droits';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, map, switchMap } from 'rxjs';
import { ContexteCapacite } from '../../../../../core/capacity';
import { IsoDate } from '../../../../../core/domain/commun.model';
import { LONGUEUR_NOTE_MAX } from '../../../../../core/domain/constantes';
import { Jalon, Projet, RapportHebdo, Tache } from '../../../../../core/domain/projet.model';
import { NotificationService } from '../../../../../core/notifications/notification.service';
import { AffectationService } from '../../../../../core/services/affectation.service';
import { CongeService } from '../../../../../core/services/conge.service';
import { JalonService } from '../../../../../core/services/jalon.service';
import { JourFerieService } from '../../../../../core/services/jour-ferie.service';
import { ParametresService } from '../../../../../core/services/parametres.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { RapportHebdoService } from '../../../../../core/services/rapport-hebdo.service';
import { SaisieTempsService } from '../../../../../core/services/saisie-temps.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { ajouterJours, formatFr, lundiDe, versIso } from '../../../../../core/utils/dates';
import { ContenuRapport, contenuRapport } from './rapport-hebdo.regles';

interface Donnees {
  projet: Projet | undefined;
  taches: Tache[];
  jalons: Jalon[];
  rapports: RapportHebdo[];
  calcul: (semaine: IsoDate, aujourdhui: IsoDate) => ContenuRapport | null;
}

const nombreFr = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Onglet « Rapport » : compte rendu hebdomadaire d'un projet (F22). Les styles sont globaux
 * (ViewEncapsulation.None) car l'impression doit masquer la barre latérale de la coquille.
 */
@Component({
  selector: 'app-projet-rapport',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [MatButtonModule, MatProgressBarModule],
  template: `
    @let d = donnees();
    @if (d === null) {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement du rapport" />
    } @else if (d.projet === undefined) {
      <p class="rapport-vide">Projet introuvable.</p>
    } @else {
      @let projet = d.projet;
      <div class="rapport-commandes no-print">
        <label class="rapport-champ">
          <span>Semaine du</span>
          <input type="date" aria-label="Semaine" [value]="semaine()" (change)="changerSemaine($event)" />
        </label>
        <span class="rapport-espace"></span>
        <button matButton="outlined" type="button" (click)="imprimer()">Imprimer</button>
        @if (peutModifier()) {
          <button matButton="filled" type="button" [disabled]="!enregistrable()" (click)="enregistrer(projet.id)">Enregistrer</button>
        }
      </div>

      <article class="rapport-imprimable" [attr.aria-label]="'Rapport hebdomadaire de ' + projet.nom">
        <header class="rapport-entete">
          <h2>Rapport d'avancement : {{ projet.nom }}</h2>
          <p>
            Semaine du <strong data-testid="semaine-lundi">{{ formatFr(semaine()) }}</strong>
            au {{ formatFr(finSemaine()) }}
            @if (projet.client) { <span class="rapport-client">Client : {{ projet.client }}</span> }
          </p>
        </header>

        @let c = contenu();
        @if (c !== null) {
          <dl class="rapport-chiffres">
            <div>
              <dt>Budget consommé</dt>
              <dd data-testid="budget-consomme">{{ c.pourcentageBudgetConsomme === null ? 'Aucun budget' : c.pourcentageBudgetConsomme + ' %' }}</dd>
            </div>
            <div>
              <dt>Heures planifiées</dt>
              <dd data-testid="heures-planifiees">{{ heures(c.heuresPlanifiees) }}</dd>
            </div>
            <div>
              <dt>Heures réalisées</dt>
              <dd data-testid="heures-realisees">{{ heures(c.heuresRealisees) }}</dd>
            </div>
          </dl>

          <div class="rapport-sections">
            <section data-section="terminees" aria-labelledby="rap-terminees">
              <h3 id="rap-terminees">Tâches terminées</h3>
              @if (c.tachesTerminees.length === 0) { <p class="rapport-rien">Rien à signaler.</p> } @else {
                <ul>@for (t of c.tachesTerminees; track t.id) { <li>{{ t.nom }} <span class="rapport-date">terminée le {{ formatFr(t.dateFin) }}</span></li> }</ul>
              }
            </section>
            <section data-section="en-cours" aria-labelledby="rap-en-cours">
              <h3 id="rap-en-cours">Tâches en cours</h3>
              @if (c.tachesEnCours.length === 0) { <p class="rapport-rien">Rien à signaler.</p> } @else {
                <ul>@for (t of c.tachesEnCours; track t.id) { <li>{{ t.nom }} <span class="rapport-date">fin prévue le {{ formatFr(t.dateFin) }}</span></li> }</ul>
              }
            </section>
            <section data-section="jalons-a-venir" aria-labelledby="rap-a-venir">
              <h3 id="rap-a-venir">Jalons des 14 prochains jours</h3>
              @if (c.jalonsAVenir.length === 0) { <p class="rapport-rien">Rien à signaler.</p> } @else {
                <ul>@for (j of c.jalonsAVenir; track j.id) { <li>{{ j.nom }} <span class="rapport-date">le {{ formatFr(j.date) }}</span></li> }</ul>
              }
            </section>
            <section data-section="jalons-en-retard" aria-labelledby="rap-en-retard">
              <h3 id="rap-en-retard">Jalons en retard</h3>
              @if (c.jalonsEnRetard.length === 0) { <p class="rapport-rien">Rien à signaler.</p> } @else {
                <ul class="rapport-retard">@for (j of c.jalonsEnRetard; track j.id) { <li>{{ j.nom }} <span class="rapport-date">prévu le {{ formatFr(j.date) }}</span></li> }</ul>
              }
            </section>
          </div>
        }

        <div class="rapport-libres">
          <label class="rapport-libre">
            <span class="rapport-libelle">Risques</span>
            <textarea rows="5" aria-label="Risques" [readOnly]="!peutModifier()" [value]="risques()" (input)="risques.set(valeur($event))"></textarea>
            @if (peutModifier()) {
              <span class="rapport-compteur" [class.rapport-erreur]="risques().length > max">{{ risques().length }} / {{ max }}</span>
            }
          </label>
          <label class="rapport-libre">
            <span class="rapport-libelle">Actions</span>
            <textarea rows="5" aria-label="Actions" [readOnly]="!peutModifier()" [value]="actions()" (input)="actions.set(valeur($event))"></textarea>
            @if (peutModifier()) {
              <span class="rapport-compteur" [class.rapport-erreur]="actions().length > max">{{ actions().length }} / {{ max }}</span>
            }
          </label>
        </div>
      </article>
    }
  `,
  styles: `
    app-projet-rapport { display: block; }
    app-projet-rapport .rapport-commandes { display: flex; align-items: center; gap: var(--pl-espace-3); max-width: 860px; margin-bottom: var(--pl-espace-3); }
    app-projet-rapport .rapport-espace { flex: 1; }
    app-projet-rapport .rapport-champ { display: flex; align-items: center; gap: var(--pl-espace-2); color: var(--pl-encre-2); }
    app-projet-rapport .rapport-champ input { padding: 6px 8px; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); background: var(--pl-surface); color: var(--pl-encre); font: inherit; }
    app-projet-rapport .rapport-imprimable { max-width: 860px; padding: var(--pl-espace-5) 32px; background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    app-projet-rapport .rapport-entete h2 { margin: 0 0 var(--pl-espace-1); font: var(--mat-sys-headline-small); }
    app-projet-rapport .rapport-entete p { margin: 0; color: var(--pl-encre-2); }
    app-projet-rapport .rapport-client { margin-left: var(--pl-espace-4); }
    app-projet-rapport .rapport-chiffres { display: grid; grid-template-columns: repeat(3, 1fr); margin: var(--pl-espace-4) 0; border-block: 1px solid var(--pl-bordure); }
    app-projet-rapport .rapport-chiffres div { padding: var(--pl-espace-3) var(--pl-espace-4); border-left: 1px solid var(--pl-bordure); }
    app-projet-rapport .rapport-chiffres div:first-child { padding-left: 0; border-left: 0; }
    app-projet-rapport .rapport-chiffres dt { color: var(--pl-encre-2); }
    app-projet-rapport .rapport-chiffres dd { margin: 0; font: 600 28px/1.2 var(--mat-sys-brand-font, inherit); font-variant-numeric: tabular-nums; }
    app-projet-rapport .rapport-sections { display: grid; grid-template-columns: 1fr 1fr; gap: var(--pl-espace-4) var(--pl-espace-5); }
    app-projet-rapport .rapport-sections h3, app-projet-rapport .rapport-libelle { margin: 0 0 var(--pl-espace-1); font: var(--mat-sys-title-medium); }
    app-projet-rapport .rapport-sections ul { margin: 0; padding-left: 20px; }
    app-projet-rapport .rapport-sections li { margin-bottom: 4px; }
    app-projet-rapport .rapport-retard li { color: var(--pl-alerte-texte); }
    app-projet-rapport .rapport-date { color: var(--pl-encre-2); font-size: 12px; margin-left: var(--pl-espace-1); }
    app-projet-rapport .rapport-rien, app-projet-rapport .rapport-vide { margin: 0; color: var(--pl-encre-2); }
    app-projet-rapport .rapport-libres { display: grid; grid-template-columns: 1fr 1fr; gap: var(--pl-espace-4) var(--pl-espace-5); margin-top: var(--pl-espace-5); }
    app-projet-rapport .rapport-libre { display: flex; flex-direction: column; gap: 4px; }
    app-projet-rapport .rapport-libre textarea { padding: 8px; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); background: var(--pl-surface); color: var(--pl-encre); font: inherit; resize: vertical; }
    app-projet-rapport .rapport-compteur { align-self: flex-end; color: var(--pl-encre-2); font-size: 12px; }
    app-projet-rapport .rapport-compteur.rapport-erreur { color: var(--pl-surcharge); font-weight: 600; }

    @media print {
      @page { margin: 15mm; }
      html, body, app-root, app-shell, app-shell .app, app-shell .colonne, app-shell .contenu {
        display: block !important; height: auto !important; min-height: 0 !important; overflow: visible !important;
        background: #fff !important; padding: 0 !important;
      }
      .rail, nav, app-shell aside, app-shell .entete, app-shell .bandeau, app-projet-fiche .entete, .no-print { display: none !important; }
      app-projet-fiche .onglet-contenu { padding: 0 !important; }
      app-projet-rapport .rapport-imprimable { max-width: none; padding: 0; border: 0; border-radius: 0; color: #000; }
      app-projet-rapport .rapport-chiffres dd, app-projet-rapport .rapport-entete p, app-projet-rapport .rapport-date { color: #000; }
      app-projet-rapport .rapport-sections section, app-projet-rapport .rapport-libre { break-inside: avoid; }
      app-projet-rapport .rapport-libre textarea { border-color: #888; resize: none; }
      app-projet-rapport .rapport-compteur { display: none; }
    }
  `,
})
export class ProjetRapport {
  private readonly route = inject(ActivatedRoute);
  private readonly rapportsService = inject(RapportHebdoService);
  private readonly projetsService = inject(ProjetService);
  private readonly tachesService = inject(TacheService);
  private readonly jalonsService = inject(JalonService);
  private readonly affectationsService = inject(AffectationService);
  private readonly saisiesService = inject(SaisieTempsService);
  private readonly personnesService = inject(PersonneService);
  private readonly congesService = inject(CongeService);
  private readonly joursFeriesService = inject(JourFerieService);
  private readonly parametresService = inject(ParametresService);
  private readonly notifications = inject(NotificationService);
  private readonly droits = injecterDroits();

  protected readonly max = LONGUEUR_NOTE_MAX;
  protected readonly formatFr = formatFr;

  protected readonly semaine = signal<IsoDate>(lundiDe(versIso(new Date())));
  protected readonly finSemaine = computed(() => ajouterJours(this.semaine(), 6));
  protected readonly risques = signal('');
  protected readonly actions = signal('');
  private readonly enCours = signal(false);
  private cleChargee = '';

  private readonly projetId = toSignal(
    (this.route.parent ?? this.route).paramMap.pipe(map((p) => p.get('id') ?? '')),
    { initialValue: '' },
  );

  protected readonly donnees = toSignal<Donnees | null, null>(
    (this.route.parent ?? this.route).paramMap.pipe(
      map((p) => p.get('id') ?? ''),
      switchMap((id) =>
        combineLatest([
          this.projetsService.watchAll(), this.tachesService.watchAll(), this.jalonsService.watchAll(),
          this.affectationsService.watchAll(), this.saisiesService.watchAll(), this.personnesService.watchAll(),
          this.congesService.watchAll(), this.joursFeriesService.watchAll(), this.parametresService.watch(),
          this.rapportsService.watchAll(),
        ]).pipe(
          map(([projets, taches, jalons, affectations, saisies, personnes, conges, joursFeries, parametres, rapports]): Donnees => {
            const projet = projets.find((p) => p.id === id);
            const ctx: ContexteCapacite = { parametres, joursFeries, conges, affectations };
            return {
              projet, taches, jalons, rapports,
              calcul: (semaine, aujourdhui) =>
                projet ? contenuRapport(projet, semaine, taches, jalons, affectations, saisies, personnes, ctx, aujourdhui) : null,
            };
          }),
        ),
      ),
    ),
    { initialValue: null },
  );

  protected readonly contenu = computed(() => this.donnees()?.calcul(this.semaine(), versIso(new Date())) ?? null);

  private readonly existant = computed(() =>
    this.donnees()?.rapports.find((r) => r.projetId === this.projetId() && r.semaine === this.semaine()),
  );

  /** F24-C3, C4 : droit de rédiger le rapport de ce projet (sans authentification, rien n'est restreint). */
  protected readonly peutModifier = computed(() => {
    const droits = this.droits;
    if (!droits) return true;
    droits.role();
    droits.moi();
    return droits.modifierProjet(this.donnees()?.projet);
  });

  protected readonly enregistrable = computed(
    () => !this.enCours() && this.risques().length <= LONGUEUR_NOTE_MAX && this.actions().length <= LONGUEUR_NOTE_MAX,
  );

  constructor() {
    // Relit les champs libres une fois par projet et par semaine (pas à chaque émission, pour ne pas écraser la saisie).
    effect(() => {
      const donnees = this.donnees();
      const cle = `${this.projetId()}|${this.semaine()}`;
      if (donnees === null || cle === this.cleChargee) return;
      const rapport = this.existant();
      this.cleChargee = cle;
      untracked(() => {
        this.risques.set(rapport?.risques ?? '');
        this.actions.set(rapport?.actions ?? '');
      });
    });
  }

  protected valeur(evenement: Event): string {
    return (evenement.target as HTMLTextAreaElement).value;
  }

  protected changerSemaine(evenement: Event): void {
    const champ = evenement.target as HTMLInputElement;
    if (!ISO.test(champ.value)) return;
    const lundi = lundiDe(champ.value);
    champ.value = lundi;
    this.semaine.set(lundi);
  }

  protected heures(n: number): string {
    return `${nombreFr.format(n)} h`;
  }

  protected imprimer(): void {
    window.print();
  }

  protected enregistrer(projetId: string): void {
    if (!this.peutModifier() || !this.enregistrable()) return;
    const existant = this.existant();
    const valeurs = { risques: this.risques(), actions: this.actions() };
    this.enCours.set(true);
    const appel = existant
      ? this.rapportsService.update({ ...existant, ...valeurs })
      : this.rapportsService.create({ projetId, semaine: this.semaine(), ...valeurs });
    appel.subscribe({
      next: () => {
        this.enCours.set(false);
        this.notifications.succes('Rapport enregistré.');
      },
      error: () => {
        this.enCours.set(false);
        this.notifications.erreur();
      },
    });
  }
}
