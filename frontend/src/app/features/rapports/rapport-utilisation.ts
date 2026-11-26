import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { catchError, combineLatest, map, of } from 'rxjs';
import { ContexteCapacite } from '../../core/capacity';
import { IsoDate } from '../../core/domain/commun.model';
import { Personne } from '../../core/domain/personne.model';
import { Equipe, Profil } from '../../core/domain/referentiel.model';
import { AffectationService } from '../../core/services/affectation.service';
import { CongeService } from '../../core/services/conge.service';
import { EquipeService } from '../../core/services/equipe.service';
import { JourFerieService } from '../../core/services/jour-ferie.service';
import { ParametresService } from '../../core/services/parametres.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProfilService } from '../../core/services/profil.service';
import { joursEntre, parseIso, versIso } from '../../core/utils/dates';
import { GraphiqueUtilisation } from './graphique-utilisation';
import {
  ChoixPeriode, Colonne, Indicateurs, LIBELLE_STATUT, LignePersonne, indicateursGlobaux, lignesParPersonne,
  periodePredefinie, regrouper, seriesParSemaine, trier,
} from './utilisation.regles';

type Periode = ChoixPeriode | 'libre';
type Regroupement = 'aucun' | 'equipe' | 'profil';
type Sens = 'asc' | 'desc';

interface DonneesRapport {
  personnes: Personne[];
  equipes: Equipe[];
  profils: Profil[];
  ctx: ContexteCapacite;
}

const nombreFr = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const PERIODES: { valeur: Periode; libelle: string }[] = [
  { valeur: 'semaine', libelle: 'Cette semaine' },
  { valeur: 'mois', libelle: 'Ce mois' },
  { valeur: 'trois_mois', libelle: 'Les 3 prochains mois' },
  { valeur: 'libre', libelle: 'Dates libres' },
];
const COLONNES: { col: Colonne; libelle: string; num: boolean }[] = [
  { col: 'nom', libelle: 'Personne', num: false },
  { col: 'capaciteBrute', libelle: 'Capacité brute', num: true },
  { col: 'capaciteNette', libelle: 'Capacité nette', num: true },
  { col: 'planifieConfirme', libelle: 'Planifié confirmé', num: true },
  { col: 'planifieProvisoire', libelle: 'Planifié provisoire', num: true },
  { col: 'tauxUtilisation', libelle: 'Taux', num: true },
  { col: 'heuresConge', libelle: 'Congés', num: true },
  { col: 'statut', libelle: 'Statut', num: false },
];

/** Rapport d'utilisation : capacité vs planifié sur une période, par personne et par groupe (F20). */
@Component({
  selector: 'app-rapport-utilisation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatProgressBarModule, MatButtonModule, GraphiqueUtilisation],
  template: `
    <section class="commandes" aria-label="Période et regroupement">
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
        <span>Regrouper par</span>
        <select aria-label="Regrouper par" [value]="regroupement()" (change)="regroupement.set($any($event.target).value)">
          <option value="aucun" [selected]="regroupement() === 'aucun'">Aucun</option>
          <option value="equipe" [selected]="regroupement() === 'equipe'">Équipe</option>
          <option value="profil" [selected]="regroupement() === 'profil'">Profil</option>
        </select>
      </label>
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
          <div class="indicateur"><span class="etiquette">Capacité brute</span><span class="valeur" data-testid="indicateur-capacite-brute">{{ h(globaux().capaciteBrute) }}</span></div>
          <div class="indicateur"><span class="etiquette">Capacité nette</span><span class="valeur" data-testid="indicateur-capacite-nette">{{ h(globaux().capaciteNette) }}</span></div>
          <div class="indicateur"><span class="etiquette">Planifié confirmé</span><span class="valeur" data-testid="indicateur-planifie-confirme">{{ h(globaux().planifieConfirme) }}</span></div>
          <div class="indicateur"><span class="etiquette">Planifié provisoire</span><span class="valeur" data-testid="indicateur-planifie-provisoire">{{ h(globaux().planifieProvisoire) }}</span></div>
          <div class="indicateur"><span class="etiquette">Taux d'utilisation</span><span class="valeur" data-testid="indicateur-taux">{{ taux(globaux().tauxUtilisation) }}</span></div>
          <div class="indicateur"><span class="etiquette">Congés approuvés</span><span class="valeur" data-testid="indicateur-conges">{{ h(globaux().heuresConge) }}</span></div>
        </section>

        @if (sansJourOuvre()) {
          <p class="message vide" data-testid="rapport-vide">Aucun jour ouvré sur cette période.</p>
        } @else {
          <app-graphique-utilisation [series]="series()" />

          <table class="utilisation" data-testid="tableau-utilisation">
            <caption class="sr-only">Utilisation par personne sur la période</caption>
            <thead>
              <tr>
                @for (c of colonnes; track c.col) {
                  <th scope="col" [class.num]="c.num" [attr.data-col]="c.col" [attr.aria-sort]="ariaSort(c.col)">
                    <button type="button" class="tri" (click)="trierPar(c.col)">
                      {{ c.libelle }}<span class="fleche" aria-hidden="true"></span>
                    </button>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (g of groupes(); track g.cle) {
                @if (regroupement() !== 'aucun') {
                  <tr class="groupe-entete" [attr.data-groupe]="g.libelle">
                    <td [attr.colspan]="colonnes.length">{{ g.libelle }} <span class="effectif">{{ g.lignes.length }} {{ g.lignes.length > 1 ? 'personnes' : 'personne' }}</span></td>
                  </tr>
                }
                @for (l of g.lignes; track l.personne.id) {
                  <tr class="ligne-personne">
                    <td data-col="nom" class="nom">{{ l.personne.nom }}</td>
                    <td data-col="capaciteBrute" class="num">{{ h(l.periode.capaciteBrute) }}</td>
                    <td data-col="capaciteNette" class="num">{{ h(l.periode.capaciteNette) }}</td>
                    <td data-col="planifieConfirme" class="num">{{ h(l.periode.planifieConfirme) }}</td>
                    <td data-col="planifieProvisoire" class="num">{{ h(l.periode.planifieProvisoire) }}</td>
                    <td data-col="tauxUtilisation" class="num">{{ taux(l.periode.tauxUtilisation) }}</td>
                    <td data-col="heuresConge" class="num">{{ h(l.periode.heuresConge) }}</td>
                    <td data-col="statut"><span [class]="'statut ' + l.periode.statut">{{ libelleStatut(l) }}</span></td>
                  </tr>
                }
                @if (regroupement() !== 'aucun') {
                  <tr class="groupe-total" [attr.data-groupe]="g.libelle">
                    <td data-col="nom">Sous-total</td>
                    <td data-col="capaciteBrute" class="num">{{ h(g.sousTotaux.capaciteBrute) }}</td>
                    <td data-col="capaciteNette" class="num">{{ h(g.sousTotaux.capaciteNette) }}</td>
                    <td data-col="planifieConfirme" class="num">{{ h(g.sousTotaux.planifieConfirme) }}</td>
                    <td data-col="planifieProvisoire" class="num">{{ h(g.sousTotaux.planifieProvisoire) }}</td>
                    <td data-col="tauxUtilisation" class="num">{{ taux(g.sousTotaux.tauxUtilisation) }}</td>
                    <td data-col="heuresConge" class="num">{{ h(g.sousTotaux.heuresConge) }}</td>
                    <td data-col="statut"></td>
                  </tr>
                }
              } @empty {
                <tr><td [attr.colspan]="colonnes.length" class="vide-tableau">Aucune personne active.</td></tr>
              }
            </tbody>
            <tfoot>
              <tr class="total-general">
                <th scope="row">Total</th>
                <td class="num">{{ h(globaux().capaciteBrute) }}</td>
                <td class="num">{{ h(globaux().capaciteNette) }}</td>
                <td class="num">{{ h(globaux().planifieConfirme) }}</td>
                <td class="num">{{ h(globaux().planifieProvisoire) }}</td>
                <td class="num">{{ taux(globaux().tauxUtilisation) }}</td>
                <td class="num">{{ h(globaux().heuresConge) }}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        }
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 16px; }
    .commandes { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 16px; }
    .champ { display: flex; flex-direction: column; gap: 4px; color: var(--pl-encre-2); font: var(--mat-sys-label-large); }
    select, input[type='date'] { box-sizing: border-box; height: 36px; padding: 0 8px; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); background: var(--pl-surface); color: var(--pl-encre); font: var(--mat-sys-body-medium); }
    .bandeau { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    .indicateur { display: flex; flex-direction: column; gap: 4px; padding: 12px 16px; border-right: 1px solid var(--pl-bordure); }
    .indicateur:last-child { border-right: 0; }
    .etiquette { color: var(--pl-encre-2); font: var(--mat-sys-label-large); }
    .valeur { font: var(--mat-sys-headline-small); font-family: var(--mat-sys-brand-font, inherit); font-weight: 600; }
    .utilisation { width: 100%; border-collapse: separate; border-spacing: 0; background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    th, td { padding: 8px 12px; border-bottom: 1px solid var(--pl-bordure); vertical-align: middle; text-align: left; }
    th { color: var(--pl-encre-2); font: var(--mat-sys-label-large); }
    .num { text-align: right; white-space: nowrap; }
    .tri { display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
    th.num .tri { flex-direction: row-reverse; }
    th[aria-sort='ascending'] .fleche::after { content: '▲'; font-size: 10px; }
    th[aria-sort='descending'] .fleche::after { content: '▼'; font-size: 10px; }
    th[aria-sort] { color: var(--pl-encre); }
    tbody .ligne-personne:hover { background: var(--pl-papier); }
    .nom { font-weight: 600; }
    .groupe-entete td { padding: 6px 12px; background: var(--pl-papier); font-weight: 600; }
    .effectif { margin-left: 8px; color: var(--pl-encre-2); font-weight: 400; }
    .groupe-total td { background: var(--pl-papier); font-weight: 600; }
    tfoot th, tfoot td { border-bottom: 0; border-top: 2px solid var(--pl-bordure); font-weight: 600; }
    .statut::before { display: inline-block; width: 1.2em; }
    .statut.surallocation { color: var(--pl-surcharge); font-weight: 600; }
    .statut.surallocation::before { content: '!'; }
    .statut.sous_utilisation { color: var(--pl-sous-utilisation); font-weight: 600; }
    .statut.sous_utilisation::before { content: '▼'; font-size: 10px; }
    .statut.normal::before { content: '✓'; color: var(--pl-encre-2); }
    .message { max-width: 60ch; margin: 0; }
    .erreur { color: var(--pl-surcharge); }
    .vide-tableau { color: var(--pl-encre-2); }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  `,
})
export class RapportUtilisation {
  protected readonly periodes = PERIODES;
  protected readonly colonnes = COLONNES;
  private readonly aujourdhui: IsoDate = versIso(new Date());
  private readonly initiale = periodePredefinie('semaine', this.aujourdhui);

  protected readonly choix = signal<Periode>('semaine');
  protected readonly debut = signal<IsoDate>(this.initiale.debut);
  protected readonly fin = signal<IsoDate>(this.initiale.fin);
  protected readonly regroupement = signal<Regroupement>('aucun');
  /** Tri choisi par l'utilisateur ; `null` = ordre par défaut (nom croissant), sans indicateur de tri. */
  protected readonly tri = signal<{ col: Colonne; sens: Sens } | null>(null);
  protected readonly erreurChargement = signal(false);

  protected readonly donnees = toSignal(
    combineLatest([
      inject(PersonneService).watchAll(),
      inject(EquipeService).watchAll(),
      inject(ProfilService).watchAll(),
      inject(ParametresService).watch(),
      inject(JourFerieService).watchAll(),
      inject(CongeService).watchAll(),
      inject(AffectationService).watchAll(),
    ]).pipe(
      map(([personnes, equipes, profils, parametres, joursFeries, conges, affectations]): DonneesRapport | null => ({
        personnes, equipes, profils, ctx: { parametres, joursFeries, conges, affectations },
      })),
      catchError(() => {
        this.erreurChargement.set(true);
        return of(null);
      }),
    ),
    { initialValue: null },
  );

  protected readonly periodeInvalide = computed(() => this.debut() > this.fin());
  protected readonly sansJourOuvre = computed(() => {
    const ouvres = this.donnees()?.ctx.parametres.joursOuvres ?? [];
    return !joursEntre(this.debut(), this.fin()).some((d) => ouvres.includes(((parseIso(d).getDay() + 6) % 7) + 1));
  });
  private readonly lignes = computed<LignePersonne[]>(() => {
    const d = this.donnees();
    return d && !this.periodeInvalide() ? lignesParPersonne(d.personnes, this.debut(), this.fin(), d.ctx) : [];
  });
  protected readonly globaux = computed<Indicateurs>(() => indicateursGlobaux(this.lignes().map((l) => l.periode)));
  protected readonly groupes = computed(() => {
    const d = this.donnees();
    const t = this.tri() ?? { col: 'nom' as Colonne, sens: 'asc' as Sens };
    return regrouper(trier(this.lignes(), t.col, t.sens), this.regroupement(), { equipes: d?.equipes ?? [], profils: d?.profils ?? [] });
  });
  protected readonly series = computed(() => {
    const d = this.donnees();
    return d && !this.periodeInvalide() ? seriesParSemaine(d.personnes, this.debut(), this.fin(), d.ctx) : [];
  });

  protected h(valeur: number): string {
    return `${nombreFr.format(valeur)} h`;
  }
  protected taux(valeur: number | null): string {
    return valeur === null ? '—' : `${valeur} %`;
  }
  protected libelleStatut(l: LignePersonne): string {
    return LIBELLE_STATUT[l.periode.statut];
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

  protected trierPar(col: Colonne): void {
    this.tri.update((t) => (t?.col === col ? { col, sens: t.sens === 'asc' ? 'desc' : 'asc' } : { col, sens: 'asc' }));
  }
  protected ariaSort(col: Colonne): 'ascending' | 'descending' | null {
    const t = this.tri();
    if (t?.col !== col) return null;
    return t.sens === 'asc' ? 'ascending' : 'descending';
  }
}
