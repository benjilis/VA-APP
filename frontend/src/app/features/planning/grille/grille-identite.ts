import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Ligne } from './grille.types';

/** Colonne gauche collante : avatar, nom, profil, compétences, total d'heures, taux et heures provisoires. */
@Component({
  selector: 'app-grille-identite',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @let l = ligne();
    <span class="avatar" data-testid="avatar" aria-hidden="true">{{ l.initiales }}</span>
    <span class="qui">
      <span class="nom" data-testid="nom-personne">{{ l.nom }}</span>
      <span class="profil" data-testid="profil-personne">{{ l.profil }}</span>
    </span>
    <span class="charge">
      <span class="total" data-testid="total-ligne">{{ l.total }}</span>
      <span class="taux" data-testid="taux-ligne" [class.surcharge]="l.surcharge" [class.sous]="l.sousUtilisation">
        @if (l.surcharge) {
          <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">warning</mat-icon>
        } @else if (l.sousUtilisation) {
          <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">trending_down</mat-icon>
        }
        {{ l.taux }}
      </span>
    </span>
    <span class="pied">
      <span class="tags" [attr.title]="l.competences.join(', ')">
        @for (t of l.competences; track t) {
          <span class="tag" data-testid="competence-tag">{{ t }}</span>
        }
      </span>
      @if (l.provisoires) {
        <span class="provisoires" data-testid="provisoires-ligne">{{ l.provisoires }}</span>
      }
    </span>
  `,
  styles: `
    :host {
      position: sticky; left: 0; z-index: 3; display: grid; grid-template-columns: 28px minmax(0, 1fr) auto;
      grid-template-areas: 'avatar qui charge' 'pied pied pied'; column-gap: 8px; row-gap: 4px; align-content: center;
      padding: 8px 12px; min-height: 76px; background: var(--pl-surface); border-right: 1px solid var(--pl-bordure);
      font-size: 12px; line-height: 16px;
    }
    :host-context([data-statut='surallocation']) { box-shadow: inset 3px 0 0 var(--pl-surcharge); }
    :host-context([data-statut='sous_utilisation']) { box-shadow: inset 3px 0 0 var(--pl-sous-utilisation); }
    .avatar {
      grid-area: avatar; align-self: start; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%;
      background: var(--pl-accent-clair); color: var(--pl-accent-fonce); font-size: 12px; font-weight: 600;
    }
    .qui { grid-area: qui; display: flex; flex-direction: column; min-width: 0; }
    .nom { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 600; line-height: 18px; color: var(--pl-encre); }
    .profil { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--pl-encre-2); }
    .charge { grid-area: charge; display: flex; flex-direction: column; align-items: flex-end; }
    .total { font-weight: 600; font-variant-numeric: tabular-nums; color: var(--pl-encre); white-space: nowrap; }
    .taux { display: inline-flex; align-items: center; gap: 2px; font-variant-numeric: tabular-nums; font-weight: 600; color: var(--pl-encre-2); white-space: nowrap; }
    .taux mat-icon { width: 14px; height: 14px; font-size: 14px; }
    .taux.surcharge { color: var(--pl-surcharge); }
    .taux.sous { color: var(--pl-sous-utilisation); }
    .pied { grid-area: pied; display: flex; align-items: center; gap: 8px; min-width: 0; }
    .tags { display: flex; flex: 1; gap: 4px; min-width: 0; overflow: hidden; }
    .tag {
      flex-shrink: 0; padding: 0 6px; border-radius: var(--pl-rayon-s); background: var(--pl-papier);
      border: 1px solid var(--pl-bordure); color: var(--pl-encre-2); white-space: nowrap;
    }
    .provisoires {
      flex-shrink: 0; padding: 0 6px; border: 1px dashed var(--pl-encre-2); border-radius: var(--pl-rayon-s);
      color: var(--pl-encre); font-variant-numeric: tabular-nums; white-space: nowrap;
    }
  `,
})
export class GrilleIdentite {
  readonly ligne = input.required<Ligne>();
}
