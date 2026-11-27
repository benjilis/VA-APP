import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { catchError, combineLatest, map, of } from 'rxjs';
import { injecterDroits } from '../../core/auth/injecter-droits';
import { ContexteCapacite } from '../../core/capacity';
import { IsoDate } from '../../core/domain/commun.model';
import { ECART_REALISE_ALERTE_PCT } from '../../core/domain/constantes';
import { Personne } from '../../core/domain/personne.model';
import { Affectation, SaisieTemps } from '../../core/domain/planning.model';
import { Projet } from '../../core/domain/projet.model';
import { Equipe, Profil } from '../../core/domain/referentiel.model';
import { AffectationService } from '../../core/services/affectation.service';
import { CongeService } from '../../core/services/conge.service';
import { EquipeService } from '../../core/services/equipe.service';
import { JourFerieService } from '../../core/services/jour-ferie.service';
import { ParametresService } from '../../core/services/parametres.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProfilService } from '../../core/services/profil.service';
import { ProjetService } from '../../core/services/projet.service';
import { SaisieTempsService } from '../../core/services/saisie-temps.service';
import { joursEntre, parseIso, versIso } from '../../core/utils/dates';
import { GraphiqueRealise } from './graphique-realise';
import {
  IndicateursRealise, LigneRealise, indicateursRealise, lignesParPersonne, lignesParProjet, mesurerEcart, seriesRealiseParSemaine,
} from './realise.regles';
import { ChoixPeriode, periodePredefinie } from './utilisation.regles';

type Periode = ChoixPeriode | 'libre';
type Detail = 'projet' | 'personne';
type Regroupement = 'aucun' | 'equipe' | 'profil';

interface DonneesRealise {
  personnes: Personne[];
  projets: Projet[];
  equipes: Equipe[];
  profils: Profil[];
  affectations: Affectation[];
  saisies: SaisieTemps[];
  ctx: ContexteCapacite;
}

interface GroupeRealise {
  cle: string;
  libelle: string;
  lignes: LigneRealise[];
  total: LigneRealise;
}

const nombreFr = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const ecartFr = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const pourcentFr = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const NEUTRE: IndicateursRealise = { planifie: 0, realise: 0, ecart: 0, tauxRealisation: null, facturable: 0, nonFacturable: 0, partFacturable: null };
const PERIODES: { valeur: Periode; libelle: string }[] = [
  { valeur: 'semaine', libelle: 'Cette semaine' },
  { valeur: 'mois', libelle: 'Ce mois' },
  { valeur: 'trois_mois', libelle: 'Les 3 prochains mois' },
  { valeur: 'libre', libelle: 'Dates libres' },
];

/** Rapport « Planifié vs réalisé » : heures planifiées (affectations confirmées) comparées aux saisies de temps (F28). */
@Component({
  selector: 'app-rapport-realise',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatProgressBarModule, GraphiqueRealise],
  template: `
    <section class="commandes" aria-label="Période et détail">
      <label class="champ">
        <span>Période</span>
        <select aria-label="Période" [value]="choix()" (change)="choisirPeriode($any($event.target).value)">
          @for (p of periodes; track p.valeur) { <option [value]="p.valeur" [selected]="p.valeur === choix()">{{ p.libelle }}</option> }
        </select>
      </label>
      <label class="champ">
        <span>Du</span>
        <input type="date" aria-label="Date de début" [value]="debut()" (change)="changerDate('debut', $any($event.target).value)" />
      </label>
      <label class="champ">
        <span>Au</span>
        <input type="date" aria-label="Date de fin" [value]="fin()" (change)="changerDate('fin', $any($event.target).value)" />
      </label>
      <label class="champ">
        <span>Détail</span>
        <select aria-label="Détail" [value]="detail()" (change)="detail.set($any($event.target).value)">
          <option value="projet" [selected]="detail() === 'projet'">Par projet</option>
          <option value="personne" [selected]="detail() === 'personne'">Par personne</option>
        </select>
      </label>
      @if (detail() === 'personne') {
        <label class="champ">
          <span>Regrouper par</span>
          <select aria-label="Regrouper par" [value]="regroupement()" (change)="regroupement.set($any($event.target).value)">
            <option value="aucun" [selected]="regroupement() === 'aucun'">Aucun</option>
            <option value="equipe" [selected]="regroupement() === 'equipe'">Équipe</option>
            <option value="profil" [selected]="regroupement() === 'profil'">Profil</option>
          </select>
        </label>
      }
    </section>

    @if (donnees() === null && !erreurChargement()) {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement du rapport" />
    }
    @if (erreurChargement()) {
      <p class="message erreur" role="alert">Impossible de charger le rapport. Rechargez la page.</p>
    } @else if (donnees() !== null) {
      @if (periodeInvalide()) {
        <p class="message erreur" role="alert">La date de fin doit être égale ou postérieure à la date de début.</p>
      } @else {
        <section class="bandeau" aria-label="Indicateurs globaux">
          <div class="indicateur"><span class="etiquette">Planifié</span><span class="valeur" data-testid="realise-indicateur-planifie">{{ h(globaux().planifie) }}</span></div>
          <div class="indicateur"><span class="etiquette">Réalisé</span><span class="valeur" data-testid="realise-indicateur-realise">{{ h(globaux().realise) }}</span></div>
          <div class="indicateur"><span class="etiquette">Écart</span><span class="valeur" data-testid="realise-indicateur-ecart">{{ ecartH(globaux().ecart) }}</span></div>
          <div class="indicateur"><span class="etiquette">Taux de réalisation</span><span class="valeur" data-testid="realise-indicateur-taux-realisation">{{ taux(globaux().tauxRealisation) }}</span></div>
          <div class="indicateur"><span class="etiquette">Heures facturables</span><span class="valeur" data-testid="realise-indicateur-facturable">{{ h(globaux().facturable) }}</span></div>
          <div class="indicateur"><span class="etiquette">Heures non facturables</span><span class="valeur" data-testid="realise-indicateur-non-facturable">{{ h(globaux().nonFacturable) }}</span></div>
          <div class="indicateur"><span class="etiquette">Part facturable</span><span class="valeur" data-testid="realise-indicateur-part-facturable">{{ taux(globaux().partFacturable) }}</span></div>
        </section>

        @if (sansJourOuvre()) {
          <p class="message vide" data-testid="rapport-vide">Aucun jour ouvré sur cette période.</p>
        } @else {
          @if (aucuneSaisie()) {
            <p class="message vide" data-testid="realise-vide">Aucune saisie de temps sur cette période.</p>
          }
          <app-graphique-realise [series]="series()" />

          <table class="realise" data-testid="tableau-realise">
            <caption class="sr-only">Planifié et réalisé {{ detail() === 'projet' ? 'par projet' : 'par personne' }} sur la période</caption>
            <thead>
              <tr>
                <th scope="col" data-col="nom">{{ detail() === 'projet' ? 'Projet' : 'Personne' }}</th>
                <th scope="col" class="num" data-col="planifie">Planifié</th>
                <th scope="col" class="num" data-col="realise">Réalisé</th>
                <th scope="col" class="num" data-col="ecart-heures">Écart (h)</th>
                <th scope="col" class="num" data-col="ecart-pct">Écart (%)</th>
              </tr>
            </thead>
            <tbody>
              @for (g of groupes(); track g.cle) {
                @if (groupeVisible()) {
                  <tr class="groupe-entete" [attr.data-groupe]="g.libelle">
                    <td colspan="5">{{ g.libelle }} <span class="effectif">{{ g.lignes.length }} {{ g.lignes.length > 1 ? 'personnes' : 'personne' }}</span></td>
                  </tr>
                }
                @for (l of g.lignes; track l.id) {
                  <tr class="ligne-realise" [class.alerte]="l.alerte" [class.hors]="l.id === null"
                    [attr.data-projet-id]="detail() === 'projet' ? (l.id ?? 'hors-projet') : null"
                    [attr.data-personne-id]="detail() === 'personne' ? l.id : null"
                    [attr.data-alerte]="l.alerte ? 'true' : null">
                    <td data-col="nom" class="nom">{{ l.nom }}</td>
                    <td data-col="planifie" class="num">{{ h(l.planifie) }}</td>
                    <td data-col="realise" class="num">{{ h(l.realise) }}</td>
                    <td data-col="ecart-heures" class="num">{{ ecartH(l.ecartHeures) }}</td>
                    <td data-col="ecart-pct" class="num pct" [attr.title]="l.alerte ? libelleAlerte : null">{{ ecartPct(l.ecartPct) }}</td>
                  </tr>
                }
                @if (groupeVisible()) {
                  <tr class="groupe-total" [attr.data-groupe]="g.libelle">
                    <td data-col="nom">Sous-total</td>
                    <td data-col="planifie" class="num">{{ h(g.total.planifie) }}</td>
                    <td data-col="realise" class="num">{{ h(g.total.realise) }}</td>
                    <td data-col="ecart-heures" class="num">{{ ecartH(g.total.ecartHeures) }}</td>
                    <td data-col="ecart-pct" class="num">{{ ecartPct(g.total.ecartPct) }}</td>
                  </tr>
                }
              } @empty {
                <tr><td colspan="5" class="vide-tableau">{{ detail() === 'projet' ? 'Aucun projet planifié ni saisi sur cette période.' : 'Aucune personne.' }}</td></tr>
              }
            </tbody>
            <tfoot>
              <tr class="total-general">
                <th scope="row">Total</th>
                <td class="num">{{ h(globaux().planifie) }}</td>
                <td class="num">{{ h(globaux().realise) }}</td>
                <td class="num">{{ ecartH(globaux().ecart) }}</td>
                <td class="num">{{ ecartPct(totalPct()) }}</td>
              </tr>
            </tfoot>
          </table>
          <p class="note"><span class="pastille" aria-hidden="true">!</span> Ligne en alerte : écart supérieur à {{ seuil }} % du planifié, en plus ou en moins.</p>
        }
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 16px; }
    .commandes { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 16px; }
    .champ { display: flex; flex-direction: column; gap: 4px; color: var(--pl-encre-2); font: var(--mat-sys-label-large); }
    select, input[type='date'] { box-sizing: border-box; height: 36px; padding: 0 8px; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); background: var(--pl-surface); color: var(--pl-encre); font: var(--mat-sys-body-medium); }
    .bandeau { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    .indicateur { display: flex; flex-direction: column; gap: 4px; padding: 12px 16px; border-right: 1px solid var(--pl-bordure); }
    .indicateur:last-child { border-right: 0; }
    .etiquette { color: var(--pl-encre-2); font: var(--mat-sys-label-large); }
    .valeur { font: var(--mat-sys-headline-small); font-family: var(--mat-sys-brand-font, inherit); font-weight: 600; }
    .realise { width: 100%; border-collapse: separate; border-spacing: 0; background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    th, td { padding: 8px 12px; border-bottom: 1px solid var(--pl-bordure); vertical-align: middle; text-align: left; }
    th { color: var(--pl-encre-2); font: var(--mat-sys-label-large); }
    .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    tbody .ligne-realise:hover { background: var(--pl-papier); }
    .nom { font-weight: 600; }
    .hors .nom { font-style: italic; font-weight: 400; }
    .ligne-realise.alerte, .ligne-realise.alerte:hover { background: var(--pl-alerte-fond); }
    .ligne-realise.alerte .pct { color: var(--pl-alerte-texte); font-weight: 600; }
    .ligne-realise.alerte .pct::before { content: '!'; display: inline-block; width: 1.2em; margin-right: 6px; border-radius: 50%; background: var(--pl-surcharge); color: var(--pl-texte-clair); font-size: 12px; font-weight: 700; line-height: 1.2em; text-align: center; }
    .groupe-entete td { padding: 6px 12px; background: var(--pl-papier); font-weight: 600; }
    .effectif { margin-left: 8px; color: var(--pl-encre-2); font-weight: 400; }
    .groupe-total td { background: var(--pl-papier); font-weight: 600; }
    tfoot th, tfoot td { border-bottom: 0; border-top: 2px solid var(--pl-bordure); font-weight: 600; }
    .note { display: flex; align-items: center; gap: 8px; margin: 0; color: var(--pl-encre-2); font: var(--mat-sys-body-small); }
    .pastille { display: inline-block; width: 1.2em; border-radius: 50%; background: var(--pl-surcharge); color: var(--pl-texte-clair); font-size: 12px; font-weight: 700; line-height: 1.2em; text-align: center; }
    .message { max-width: 60ch; margin: 0; }
    .erreur { color: var(--pl-surcharge); }
    .vide-tableau { color: var(--pl-encre-2); }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  `,
})
export class RapportRealise {
  protected readonly periodes = PERIODES;
  protected readonly seuil = ECART_REALISE_ALERTE_PCT;
  protected readonly libelleAlerte = `Écart supérieur à ${ECART_REALISE_ALERTE_PCT} % du planifié`;
  private readonly droits = injecterDroits();
  private readonly aujourdhui: IsoDate = versIso(new Date());
  private readonly initiale = periodePredefinie('semaine', this.aujourdhui);

  protected readonly choix = signal<Periode>('semaine');
  protected readonly debut = signal<IsoDate>(this.initiale.debut);
  protected readonly fin = signal<IsoDate>(this.initiale.fin);
  protected readonly detail = signal<Detail>('projet');
  protected readonly regroupement = signal<Regroupement>('aucun');
  protected readonly erreurChargement = signal(false);

  private readonly brutes = toSignal(
    combineLatest([
      inject(PersonneService).watchAll(),
      inject(ProjetService).watchAll(),
      inject(EquipeService).watchAll(),
      inject(ProfilService).watchAll(),
      inject(ParametresService).watch(),
      inject(JourFerieService).watchAll(),
      inject(CongeService).watchAll(),
      inject(AffectationService).watchAll(),
      inject(SaisieTempsService).watchAll(),
    ]).pipe(
      map(([personnes, projets, equipes, profils, parametres, joursFeries, conges, affectations, saisies]) => ({
        personnes, projets, equipes, profils, parametres, joursFeries, conges, affectations, saisies,
      })),
      catchError(() => {
        this.erreurChargement.set(true);
        return of(null);
      }),
    ),
    { initialValue: null },
  );

  /** F28-C6 : un membre ne voit que sa fiche, ses affectations et ses saisies (aucun total des autres). */
  protected readonly donnees = computed<DonneesRealise | null>(() => {
    const b = this.brutes();
    if (b === null) return null;
    const membre = this.droits !== null && !this.droits.voirDonneesEquipe();
    const moi = this.droits?.moi() ?? null;
    const personnes = membre ? b.personnes.filter((p) => p.id === moi?.id) : b.personnes;
    const ids = new Set(personnes.map((p) => p.id));
    const affectations = membre ? b.affectations.filter((a) => ids.has(a.personneId)) : b.affectations;
    return {
      personnes,
      projets: b.projets,
      equipes: b.equipes,
      profils: b.profils,
      affectations,
      saisies: membre ? b.saisies.filter((s) => ids.has(s.personneId)) : b.saisies,
      ctx: { parametres: b.parametres, joursFeries: b.joursFeries, conges: b.conges, affectations },
    };
  });

  protected readonly periodeInvalide = computed(() => this.debut() > this.fin());
  protected readonly sansJourOuvre = computed(() => {
    const ouvres = this.donnees()?.ctx.parametres.joursOuvres ?? [];
    return !joursEntre(this.debut(), this.fin()).some((d) => ouvres.includes(((parseIso(d).getDay() + 6) % 7) + 1));
  });
  protected readonly aucuneSaisie = computed(
    () => !(this.donnees()?.saisies ?? []).some((s) => s.date >= this.debut() && s.date <= this.fin()),
  );

  private readonly lignes = computed<LigneRealise[]>(() => {
    const d = this.donnees();
    if (!d || this.periodeInvalide()) return [];
    return this.detail() === 'projet'
      ? lignesParProjet(d.projets, d.personnes, d.affectations, d.saisies, this.debut(), this.fin(), d.ctx)
      : lignesParPersonne(d.personnes, d.affectations, d.saisies, this.debut(), this.fin(), d.ctx);
  });

  protected readonly globaux = computed<IndicateursRealise>(() => {
    const d = this.donnees();
    if (!d) return NEUTRE;
    return indicateursRealise(d.projets, d.personnes, d.affectations, d.saisies, this.debut(), this.fin(), d.ctx);
  });
  protected readonly totalPct = computed(() => mesurerEcart(this.globaux().planifie, this.globaux().realise).ecartPct);

  protected readonly groupeVisible = computed(() => this.detail() === 'personne' && this.regroupement() !== 'aucun');
  protected readonly groupes = computed<GroupeRealise[]>(() => {
    const lignes = this.lignes();
    if (!this.groupeVisible()) return lignes.length === 0 ? [] : [this.groupe('aucun', 'Toutes les lignes', lignes)];
    const d = this.donnees();
    const parLibelle = new Map<string, LigneRealise[]>();
    for (const l of lignes) {
      const personne = d?.personnes.find((p) => p.id === l.id);
      const libelle = this.libelleGroupe(personne, d);
      parLibelle.set(libelle, [...(parLibelle.get(libelle) ?? []), l]);
    }
    return [...parLibelle.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'fr'))
      .map(([libelle, ls]) => this.groupe(libelle, libelle, ls));
  });

  protected readonly series = computed(() => {
    const d = this.donnees();
    return d && !this.periodeInvalide()
      ? seriesRealiseParSemaine(d.projets, d.personnes, d.affectations, d.saisies, this.debut(), this.fin(), d.ctx)
      : [];
  });

  private libelleGroupe(personne: Personne | undefined, d: DonneesRealise | null): string {
    if (this.regroupement() === 'equipe') return d?.equipes.find((e) => e.id === personne?.equipeId)?.nom ?? 'Sans équipe';
    return d?.profils.find((p) => p.id === personne?.profilId)?.nom ?? 'Sans profil';
  }

  private groupe(cle: string, libelle: string, lignes: LigneRealise[]): GroupeRealise {
    const planifie = lignes.reduce((t, l) => t + l.planifie, 0);
    const realise = lignes.reduce((t, l) => t + l.realise, 0);
    return { cle, libelle, lignes, total: { id: null, nom: 'Sous-total', planifie, realise, ...mesurerEcart(planifie, realise) } };
  }

  protected h(valeur: number): string {
    return `${nombreFr.format(valeur)} h`;
  }
  protected ecartH(valeur: number): string {
    return `${ecartFr.format(valeur)} h`;
  }
  protected ecartPct(valeur: number | null): string {
    return valeur === null ? '—' : `${pourcentFr.format(valeur)} %`;
  }
  protected taux(valeur: number | null): string {
    return valeur === null ? '—' : `${Math.round(valeur)} %`;
  }

  protected choisirPeriode(valeur: Periode): void {
    this.choix.set(valeur);
    if (valeur === 'libre') return;
    const p = periodePredefinie(valeur, this.aujourdhui);
    this.debut.set(p.debut);
    this.fin.set(p.fin);
  }

  protected changerDate(borne: 'debut' | 'fin', valeur: string): void {
    if (!valeur) return;
    (borne === 'debut' ? this.debut : this.fin).set(valeur);
    this.choix.set('libre');
  }
}
