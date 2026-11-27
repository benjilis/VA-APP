import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SerieRealiseSemaine } from './realise.regles';

const HAUTEUR = 280;
const MARGE = { haut: 16, droite: 16, bas: 52, gauche: 48 };
const LARGEUR_GROUPE_MIN = 64;
const LARGEUR_MIN = 560;

const nombreFr = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/** Pas « rond » (1, 2, 5, 10, 20, 50…) pour au plus 5 graduations. */
function pasGraduation(max: number): number {
  const brut = Math.max(max, 1) / 5;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const mantisse = brut / puissance;
  return (mantisse <= 1 ? 1 : mantisse <= 2 ? 2 : mantisse <= 5 ? 5 : 10) * puissance;
}

interface Barre {
  x: number;
  y: number;
  h: number;
  valeur: string;
}
interface Groupe {
  semaine: string;
  jourMois: string;
  x: number;
  planifie: Barre;
  realise: Barre;
  /** Part facturable du réalisé, dessinée en bas de la barre réalisée. */
  facturable: Barre;
}

/** Barres groupées par semaine : planifié et réalisé, avec la part facturable du réalisé (F28-C7), en SVG sans dépendance. */
@Component({
  selector: 'app-graphique-realise',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="graphique">
      <figcaption>
        <span class="titre">Planifié et réalisé par semaine</span>
        <ul class="legende" aria-hidden="true">
          <li><span class="echantillon planifie"></span>Planifié</li>
          <li><span class="echantillon realise"></span>Réalisé non facturable</li>
          <li><span class="echantillon facturable"></span>Réalisé facturable</li>
        </ul>
      </figcaption>
      <div class="defilement">
        <svg role="img" [attr.aria-label]="resume()" [attr.viewBox]="'0 0 ' + largeur() + ' ' + hauteur"
          [attr.width]="largeur()" [attr.height]="hauteur" data-testid="graphique-realise">
          <title>Planifié et réalisé par semaine</title>
          @for (g of graduations(); track g.valeur) {
            <line class="grille" [attr.x1]="gauche" [attr.x2]="largeur() - droite" [attr.y1]="g.y" [attr.y2]="g.y" />
            <text class="axe" [attr.x]="gauche - 8" [attr.y]="g.y + 4" text-anchor="end">{{ g.libelle }}</text>
          }
          <text class="axe unite" x="0" [attr.y]="haut + 4">h</text>
          @for (g of groupes(); track g.semaine) {
            <g>
              <rect class="barre planifie" [attr.x]="g.planifie.x" [attr.y]="g.planifie.y" [attr.width]="largeurBarre()" [attr.height]="g.planifie.h" rx="2">
                <title>Semaine du {{ g.jourMois }} : planifié {{ g.planifie.valeur }} h</title>
              </rect>
              <rect class="barre realise" [attr.x]="g.realise.x" [attr.y]="g.realise.y" [attr.width]="largeurBarre()" [attr.height]="g.realise.h" rx="2">
                <title>Semaine du {{ g.jourMois }} : réalisé {{ g.realise.valeur }} h, dont {{ g.facturable.valeur }} h facturables</title>
              </rect>
              <rect class="barre facturable" [attr.x]="g.facturable.x" [attr.y]="g.facturable.y" [attr.width]="largeurBarre()" [attr.height]="g.facturable.h" />
              @if (afficherValeurs()) {
                <text class="valeur" [attr.x]="g.planifie.x + largeurBarre() / 2" [attr.y]="g.planifie.y - 4" text-anchor="middle">{{ g.planifie.valeur }}</text>
                <text class="valeur" [attr.x]="g.realise.x + largeurBarre() / 2" [attr.y]="g.realise.y - 4" text-anchor="middle">{{ g.realise.valeur }}</text>
              }
              <text class="axe" [attr.x]="g.x" [attr.y]="hauteur - marge.bas + 20" text-anchor="middle">
                <tspan [attr.x]="g.x">sem. du</tspan>
                <tspan [attr.x]="g.x" dy="15">{{ g.jourMois }}</tspan>
              </text>
            </g>
          }
          <line class="base" [attr.x1]="gauche" [attr.x2]="largeur() - droite" [attr.y1]="hauteur - marge.bas" [attr.y2]="hauteur - marge.bas" />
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
    .echantillon { width: 12px; height: 12px; border-radius: 2px; box-sizing: border-box; }
    .echantillon.planifie, .barre.planifie { fill: var(--pl-accent-clair); background: var(--pl-accent-clair); stroke: var(--pl-accent); stroke-width: 1.5; }
    .echantillon.planifie { border: 1.5px solid var(--pl-accent); }
    .echantillon.realise, .barre.realise { fill: var(--pl-accent); background: var(--pl-accent); }
    .echantillon.facturable, .barre.facturable { fill: var(--pl-accent-fonce); background: var(--pl-accent-fonce); stroke: var(--pl-surface); stroke-width: 1; }
    .echantillon.facturable { border: 1px solid var(--pl-surface); }
    .defilement { overflow-x: auto; }
    svg { display: block; max-width: none; }
    .grille { stroke: var(--pl-bordure); stroke-width: 1; }
    .base { stroke: var(--pl-encre-2); stroke-width: 1; }
    .axe { fill: var(--pl-encre-2); font-size: 12px; }
    .valeur { fill: var(--pl-encre); font-size: 12px; font-weight: 600; }
  `,
})
export class GraphiqueRealise {
  readonly series = input.required<SerieRealiseSemaine[]>();

  protected readonly hauteur = HAUTEUR;
  protected readonly marge = MARGE;
  protected readonly gauche = MARGE.gauche;
  protected readonly droite = MARGE.droite;
  protected readonly haut = MARGE.haut;

  protected readonly largeur = computed(() => Math.max(LARGEUR_MIN, MARGE.gauche + MARGE.droite + this.series().length * LARGEUR_GROUPE_MIN));
  private readonly largeurGroupe = computed(() => (this.largeur() - MARGE.gauche - MARGE.droite) / Math.max(this.series().length, 1));
  protected readonly largeurBarre = computed(() => Math.min(24, (this.largeurGroupe() - 12) / 2));
  protected readonly afficherValeurs = computed(() => this.series().length <= 8);

  private readonly maximum = computed(() => Math.max(0, ...this.series().flatMap((s) => [s.planifie, s.realise])));
  private readonly pas = computed(() => pasGraduation(this.maximum()));
  private readonly plafond = computed(() => Math.max(this.pas(), Math.ceil(this.maximum() / this.pas()) * this.pas()));
  private readonly zone = HAUTEUR - MARGE.haut - MARGE.bas;
  private readonly yDe = (heures: number): number => MARGE.haut + this.zone - (heures / this.plafond()) * this.zone;

  protected readonly graduations = computed(() => {
    const nb = Math.round(this.plafond() / this.pas());
    return Array.from({ length: nb + 1 }, (_, i) => {
      const valeur = i * this.pas();
      return { valeur, libelle: nombreFr.format(valeur), y: this.yDe(valeur) };
    });
  });

  protected readonly groupes = computed<Groupe[]>(() => {
    const lb = this.largeurBarre();
    const base = HAUTEUR - MARGE.bas;
    const barre = (x: number, heures: number): Barre => ({ x, y: this.yDe(heures), h: base - this.yDe(heures), valeur: nombreFr.format(heures) });
    return this.series().map((s, i) => {
      const x = MARGE.gauche + this.largeurGroupe() * (i + 0.5);
      const [, mois, jour] = s.semaine.split('-');
      return {
        semaine: s.semaine,
        jourMois: `${jour}/${mois}`,
        x,
        planifie: barre(x - lb - 1, s.planifie),
        realise: barre(x + 1, s.realise),
        facturable: barre(x + 1, s.realiseFacturable),
      };
    });
  });

  protected readonly resume = computed(() => {
    const lignes = this.series().map(
      (s) => `semaine du ${s.semaine.slice(8)}/${s.semaine.slice(5, 7)} : planifié ${nombreFr.format(s.planifie)} h, réalisé ${nombreFr.format(s.realise)} h dont ${nombreFr.format(s.realiseFacturable)} h facturables`,
    );
    return `Graphique en barres, heures planifiées et réalisées par semaine, avec la part facturable du réalisé. ${lignes.join(' ; ')}.`;
  });
}
