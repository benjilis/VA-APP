import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DEVISE } from '../../../../../core/domain/constantes';
import { IsoDate } from '../../../../../core/domain/commun.model';
import { PointCumule } from './budget-projet.regles';

const HAUTEUR = 300;
const MARGE = { haut: 20, droite: 20, bas: 52, gauche: 56 };
const LARGEUR_SEMAINE_MIN = 56;
const LARGEUR_MIN = 560;

const nombreFr = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const montantFr = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: DEVISE, maximumFractionDigits: 0 });

/** Pas « rond » (1, 2, 5, 10, 20, 50…) pour au plus 5 graduations. */
function pasGraduation(max: number): number {
  const brut = Math.max(max, 1) / 5;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const mantisse = brut / puissance;
  return (mantisse <= 1 ? 1 : mantisse <= 2 ? 2 : mantisse <= 5 ? 5 : 10) * puissance;
}

const jourMois = (iso: IsoDate): string => `${iso.slice(8)}/${iso.slice(5, 7)}`;

/**
 * Graphique cumulatif par semaine (F21-C3) en SVG, sans dépendance : budget (ligne pointillée),
 * planifié cumulé (aire et ligne pleine), réalisé cumulé (ligne épaisse à marqueurs, arrêtée à la semaine courante).
 */
@Component({
  selector: 'app-graphique-budget',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="graphique">
      <figcaption>
        <span class="titre">Budget, planifié et réalisé cumulés par semaine</span>
        <ul class="legende" aria-hidden="true">
          @if (avecBudget()) {
            <li><svg width="22" height="10"><line class="budget" x1="0" x2="22" y1="5" y2="5" /></svg>Budget</li>
          }
          <li><svg width="22" height="10"><line class="planifie" x1="0" x2="22" y1="5" y2="5" /></svg>Planifié cumulé</li>
          <li>
            <svg width="22" height="10"><line class="realise" x1="0" x2="22" y1="5" y2="5" /><circle class="point" cx="11" cy="5" r="3" /></svg>
            Réalisé cumulé
          </li>
        </ul>
      </figcaption>
      <div class="defilement">
        <svg role="img" [attr.aria-label]="resume()" [attr.viewBox]="'0 0 ' + largeur() + ' ' + hauteur"
          [attr.width]="largeur()" [attr.height]="hauteur" data-testid="graphique-budget">
          <title>Budget, planifié et réalisé cumulés par semaine</title>
          @for (g of graduations(); track g.valeur) {
            <line class="grille" [attr.x1]="gauche" [attr.x2]="largeur() - droite" [attr.y1]="g.y" [attr.y2]="g.y" />
            <text class="axe" [attr.x]="gauche - 8" [attr.y]="g.y + 4" text-anchor="end">{{ g.libelle }}</text>
          }
          <line class="base" [attr.x1]="gauche" [attr.x2]="largeur() - droite" [attr.y1]="base" [attr.y2]="base" />
          @for (e of etiquettes(); track e.semaine) {
            <text class="axe" [attr.x]="e.x" [attr.y]="base + 20" text-anchor="middle">
              <tspan [attr.x]="e.x">sem. du</tspan>
              <tspan [attr.x]="e.x" dy="15">{{ e.jourMois }}</tspan>
            </text>
          }
          <path class="aire" [attr.d]="aire()" />
          @if (avecBudget()) {
            <polyline class="budget" [attr.points]="ligne('budget')" />
          }
          <polyline class="planifie" [attr.points]="ligne('planifie')" />
          <polyline class="realise" [attr.points]="ligne('realise')" />
          @for (p of pointsAffiches(); track p.semaine) {
            @if (p.visibleRealise) {
              <circle class="point" [attr.cx]="p.x" [attr.cy]="p.yRealise" r="3.5">
                <title>Semaine du {{ p.jourMois }} : réalisé cumulé {{ p.realise }}, planifié cumulé {{ p.planifie }}</title>
              </circle>
            }
          }
        </svg>
      </div>
    </figure>
  `,
  styles: `
    :host { display: block; }
    .graphique { margin: 0; padding: 16px; background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    figcaption { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; margin-bottom: 8px; }
    .titre { font: var(--mat-sys-title-medium); }
    .legende { display: flex; flex-wrap: wrap; gap: 16px; margin: 0; padding: 0; list-style: none; color: var(--pl-encre-2); }
    .legende li { display: flex; align-items: center; gap: 6px; }
    .defilement { overflow-x: auto; }
    svg { display: block; max-width: none; }
    .grille { stroke: var(--pl-bordure); stroke-width: 1; }
    .base { stroke: var(--pl-encre-2); stroke-width: 1; }
    .axe { fill: var(--pl-encre-2); font-size: 12px; }
    polyline, line.budget, line.planifie, line.realise { fill: none; stroke-linejoin: round; stroke-linecap: round; }
    .budget { stroke: var(--pl-sous-utilisation); stroke-width: 2; stroke-dasharray: 6 4; }
    .planifie { stroke: var(--pl-accent); stroke-width: 2; }
    .realise { stroke: var(--pl-encre); stroke-width: 3; }
    .aire { fill: var(--pl-accent-clair); opacity: 0.7; stroke: none; }
    .point { fill: var(--pl-surface); stroke: var(--pl-encre); stroke-width: 2; }
  `,
})
export class GraphiqueBudget {
  readonly points = input.required<PointCumule[]>();
  /** 'montant' : séries en devise ; sinon en heures. */
  readonly unite = input<'heures' | 'montant'>('heures');
  /** Lundi de la semaine courante : le réalisé n'est tracé que jusque-là. */
  readonly semaineCourante = input<IsoDate | null>(null);

  protected readonly hauteur = HAUTEUR;
  protected readonly gauche = MARGE.gauche;
  protected readonly droite = MARGE.droite;
  protected readonly base = HAUTEUR - MARGE.bas;

  protected readonly avecBudget = computed(() => this.points().some((p) => p.budget > 0));
  protected readonly largeur = computed(() =>
    Math.max(LARGEUR_MIN, MARGE.gauche + MARGE.droite + this.points().length * LARGEUR_SEMAINE_MIN),
  );

  private readonly format = computed(() => (v: number): string =>
    this.unite() === 'montant' ? montantFr.format(v) : `${nombreFr.format(v)} h`,
  );
  private readonly pas = computed(() => pasGraduation(this.maximum()));
  private readonly maximum = computed(() =>
    Math.max(0, ...this.points().flatMap((p) => [p.budget, p.planifieCumule, p.realiseCumule])),
  );
  private readonly plafond = computed(() => Math.max(this.pas(), Math.ceil(this.maximum() / this.pas()) * this.pas()));
  private readonly zone = HAUTEUR - MARGE.haut - MARGE.bas;
  private readonly yDe = (v: number): number => MARGE.haut + this.zone - (v / this.plafond()) * this.zone;
  private readonly xDe = (i: number): number => {
    const pas = (this.largeur() - MARGE.gauche - MARGE.droite) / Math.max(this.points().length, 1);
    return MARGE.gauche + pas * (i + 0.5);
  };

  protected readonly graduations = computed(() => {
    const nb = Math.round(this.plafond() / this.pas());
    return Array.from({ length: nb + 1 }, (_, i) => {
      const valeur = i * this.pas();
      return { valeur, libelle: nombreFr.format(valeur), y: this.yDe(valeur) };
    });
  });

  /** Libellés de l'axe : toutes les semaines, ou une sur n quand elles sont nombreuses. */
  protected readonly etiquettes = computed(() => {
    const saut = Math.ceil(this.points().length / 16);
    return this.points()
      .map((p, i) => ({ semaine: p.semaine, jourMois: jourMois(p.semaine), x: this.xDe(i), i }))
      .filter((e) => e.i % saut === 0);
  });

  private readonly indiceCourant = computed(() => {
    const courante = this.semaineCourante();
    if (courante === null) return this.points().length - 1;
    return this.points().reduce((dernier, p, i) => (p.semaine <= courante ? i : dernier), -1);
  });

  protected readonly lignesTracees = computed(() => ({
    budget: this.points().map((p, i) => `${this.xDe(i)},${this.yDe(p.budget)}`).join(' '),
    planifie: this.points().map((p, i) => `${this.xDe(i)},${this.yDe(p.planifieCumule)}`).join(' '),
    realise: this.points()
      .slice(0, this.indiceCourant() + 1)
      .map((p, i) => `${this.xDe(i)},${this.yDe(p.realiseCumule)}`)
      .join(' '),
  }));

  protected ligne(serie: 'budget' | 'planifie' | 'realise'): string {
    return this.lignesTracees()[serie];
  }

  protected readonly aire = computed(() => {
    const n = this.points().length;
    if (n === 0) return '';
    const haut = this.points().map((p, i) => `${this.xDe(i)},${this.yDe(p.planifieCumule)}`).join(' L');
    return `M${this.xDe(0)},${this.base} L${haut} L${this.xDe(n - 1)},${this.base} Z`;
  });

  protected readonly pointsAffiches = computed(() =>
    this.points().map((p, i) => ({
      semaine: p.semaine,
      jourMois: jourMois(p.semaine),
      x: this.xDe(i),
      yRealise: this.yDe(p.realiseCumule),
      visibleRealise: i <= this.indiceCourant() && this.points().length <= 20,
      realise: this.format()(p.realiseCumule),
      planifie: this.format()(p.planifieCumule),
    })),
  );

  protected readonly resume = computed(() => {
    const f = this.format();
    const lignes = this.points().map(
      (p) =>
        `semaine du ${jourMois(p.semaine)} : planifié cumulé ${f(p.planifieCumule)}, réalisé cumulé ${f(p.realiseCumule)}` +
        (this.avecBudget() ? `, budget ${f(p.budget)}` : ''),
    );
    return `Graphique cumulatif par semaine. ${lignes.join(' ; ')}.`;
  });
}
