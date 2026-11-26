import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SerieSemaine } from './utilisation.regles';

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

interface Groupe {
  semaine: string;
  jourMois: string;
  x: number;
  nette: { x: number; y: number; h: number; valeur: string };
  planifie: { x: number; y: number; h: number; valeur: string };
}

/** Barres groupées par semaine : capacité nette et heures planifiées confirmées (F20-C4), en SVG sans dépendance. */
@Component({
  selector: 'app-graphique-utilisation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="graphique">
      <figcaption>
        <span class="titre">Capacité nette et heures planifiées par semaine</span>
        <ul class="legende" aria-hidden="true">
          <li><span class="echantillon nette"></span>Capacité nette</li>
          <li><span class="echantillon planifie"></span>Planifié confirmé</li>
        </ul>
      </figcaption>
      <div class="defilement">
        <svg role="img" [attr.aria-label]="resume()" [attr.viewBox]="'0 0 ' + largeur() + ' ' + hauteur"
          [attr.width]="largeur()" [attr.height]="hauteur" data-testid="graphique-utilisation">
          <title>Capacité nette et heures planifiées par semaine</title>
          @for (g of graduations(); track g.valeur) {
            <line class="grille" [attr.x1]="gauche" [attr.x2]="largeur() - droite" [attr.y1]="g.y" [attr.y2]="g.y" />
            <text class="axe" [attr.x]="gauche - 8" [attr.y]="g.y + 4" text-anchor="end">{{ g.libelle }}</text>
          }
          <text class="axe unite" x="0" [attr.y]="haut + 4">h</text>
          @for (g of groupes(); track g.semaine) {
            <g>
              <rect class="barre nette" [attr.x]="g.nette.x" [attr.y]="g.nette.y" [attr.width]="largeurBarre()" [attr.height]="g.nette.h" rx="2">
                <title>Semaine du {{ g.jourMois }} : capacité nette {{ g.nette.valeur }} h</title>
              </rect>
              <rect class="barre planifie" [attr.x]="g.planifie.x" [attr.y]="g.planifie.y" [attr.width]="largeurBarre()" [attr.height]="g.planifie.h" rx="2">
                <title>Semaine du {{ g.jourMois }} : planifié confirmé {{ g.planifie.valeur }} h</title>
              </rect>
              @if (afficherValeurs()) {
                <text class="valeur" [attr.x]="g.nette.x + largeurBarre() / 2" [attr.y]="g.nette.y - 4" text-anchor="middle">{{ g.nette.valeur }}</text>
                <text class="valeur" [attr.x]="g.planifie.x + largeurBarre() / 2" [attr.y]="g.planifie.y - 4" text-anchor="middle">{{ g.planifie.valeur }}</text>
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
    .legende { display: flex; gap: 16px; margin: 0; padding: 0; list-style: none; color: var(--pl-encre-2); }
    .legende li { display: flex; align-items: center; gap: 6px; }
    .echantillon { width: 12px; height: 12px; border-radius: 2px; }
    .echantillon.nette, .barre.nette { fill: var(--pl-accent-clair); background: var(--pl-accent-clair); stroke: var(--pl-accent); stroke-width: 1.5; }
    .echantillon.nette { border: 1.5px solid var(--pl-accent); box-sizing: border-box; }
    .echantillon.planifie, .barre.planifie { fill: var(--pl-accent); background: var(--pl-accent); }
    .defilement { overflow-x: auto; }
    svg { display: block; max-width: none; }
    .grille { stroke: var(--pl-bordure); stroke-width: 1; }
    .base { stroke: var(--pl-encre-2); stroke-width: 1; }
    .axe { fill: var(--pl-encre-2); font-size: 12px; }
    .valeur { fill: var(--pl-encre); font-size: 12px; font-weight: 600; }
  `,
})
export class GraphiqueUtilisation {
  readonly series = input.required<SerieSemaine[]>();

  protected readonly hauteur = HAUTEUR;
  protected readonly marge = MARGE;
  protected readonly gauche = MARGE.gauche;
  protected readonly droite = MARGE.droite;
  protected readonly haut = MARGE.haut;

  protected readonly largeur = computed(() => Math.max(LARGEUR_MIN, MARGE.gauche + MARGE.droite + this.series().length * LARGEUR_GROUPE_MIN));
  private readonly largeurGroupe = computed(() => (this.largeur() - MARGE.gauche - MARGE.droite) / Math.max(this.series().length, 1));
  protected readonly largeurBarre = computed(() => Math.min(24, (this.largeurGroupe() - 12) / 2));
  protected readonly afficherValeurs = computed(() => this.series().length <= 8);

  private readonly pas = computed(() => pasGraduation(Math.max(0, ...this.series().flatMap((s) => [s.capaciteNette, s.planifie]))));
  private readonly plafond = computed(() => {
    const max = Math.max(0, ...this.series().flatMap((s) => [s.capaciteNette, s.planifie]));
    return Math.max(this.pas(), Math.ceil(max / this.pas()) * this.pas());
  });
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
    return this.series().map((s, i) => {
      const x = MARGE.gauche + this.largeurGroupe() * (i + 0.5);
      const [, mois, jour] = s.semaine.split('-');
      const yNette = this.yDe(s.capaciteNette);
      const yPlanifie = this.yDe(s.planifie);
      return {
        semaine: s.semaine,
        jourMois: `${jour}/${mois}`,
        x,
        nette: { x: x - lb - 1, y: yNette, h: base - yNette, valeur: nombreFr.format(s.capaciteNette) },
        planifie: { x: x + 1, y: yPlanifie, h: base - yPlanifie, valeur: nombreFr.format(s.planifie) },
      };
    });
  });

  protected readonly resume = computed(() => {
    const lignes = this.series().map(
      (s) => `semaine du ${s.semaine.slice(8)}/${s.semaine.slice(5, 7)} : capacité nette ${nombreFr.format(s.capaciteNette)} h, planifié ${nombreFr.format(s.planifie)} h`,
    );
    return `Graphique en barres, capacité nette et heures planifiées confirmées par semaine. ${lignes.join(' ; ')}.`;
  });
}
