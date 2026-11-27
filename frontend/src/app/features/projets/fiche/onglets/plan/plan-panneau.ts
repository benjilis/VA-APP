import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Jalon, Phase, StatutJalon } from '../../../../../core/domain/projet.model';
import { formatFr } from '../../../../../core/utils/dates';

export type StatutAffiche = StatutJalon | 'en_retard';
export type JalonAffiche = Jalon & { statutAffiche: StatutAffiche };

export const LIBELLES_STATUT_JALON: Record<StatutAffiche, string> = {
  a_venir: 'À venir', atteint: 'Atteint', manque: 'Manqué', en_retard: 'En retard',
};

/** Panneau « Phases et jalons » de l'onglet Plan : listes compactes avec ajout, modification et suppression (F13). */
@Component({
  selector: 'app-plan-panneau',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    <section class="panneau" data-testid="plan-panneau-phases-jalons" aria-labelledby="titre-panneau">
      <h2 id="titre-panneau" class="titre">Phases et jalons</h2>
      <div class="listes">
        <div>
          <div class="entete">
            <h3>Phases</h3>
            @if (modifiable()) {
              <button matButton="outlined" type="button" data-testid="btn-ajouter-phase" (click)="modifierPhase.emit(null)">Ajouter une phase</button>
            }
          </div>
          <ul>
            @for (p of phases(); track p.id) {
              <li class="ligne" data-testid="phase-ligne" [attr.data-phase-id]="p.id">
                <span class="pastille" [style.background-color]="p.couleur" aria-hidden="true"></span>
                <span class="nom">{{ p.nom }}</span>
                <span class="dates">{{ formatFr(p.dateDebut) }} - {{ formatFr(p.dateFin) }}</span>
                @if (modifiable()) {
                  <button matIconButton type="button" [attr.aria-label]="'Modifier la phase ' + p.nom" (click)="modifierPhase.emit(p)">
                    <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">edit</mat-icon>
                  </button>
                  <button matIconButton type="button" [attr.aria-label]="'Supprimer la phase ' + p.nom" (click)="supprimerPhase.emit(p)">
                    <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">delete</mat-icon>
                  </button>
                }
              </li>
            } @empty {
              <li class="aucun">{{ modifiable() ? 'Aucune phase. Ajoutez-en une pour découper le projet.' : 'Aucune phase.' }}</li>
            }
          </ul>
        </div>

        <div>
          <div class="entete">
            <h3>Jalons</h3>
            @if (modifiable()) {
              <button matButton="outlined" type="button" data-testid="btn-ajouter-jalon" (click)="modifierJalon.emit(null)">Ajouter un jalon</button>
            }
          </div>
          <ul>
            @for (j of jalons(); track j.id) {
              <li class="ligne" data-testid="jalon-ligne" [attr.data-jalon-id]="j.id">
                <span [class]="'losange statut-' + j.statutAffiche" aria-hidden="true"></span>
                <span class="nom">{{ j.nom }}</span>
                <span class="dates">{{ formatFr(j.date) }}</span>
                <span class="statut" [class.retard]="j.statutAffiche === 'en_retard'" data-testid="jalon-statut">{{ libelles[j.statutAffiche] }}</span>
                @if (modifiable()) {
                  <button matIconButton type="button" [attr.aria-label]="'Modifier le jalon ' + j.nom" (click)="modifierJalon.emit(j)">
                    <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">edit</mat-icon>
                  </button>
                  <button matIconButton type="button" [attr.aria-label]="'Supprimer le jalon ' + j.nom" (click)="supprimerJalon.emit(j)">
                    <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">delete</mat-icon>
                  </button>
                }
              </li>
            } @empty {
              <li class="aucun">{{ modifiable() ? 'Aucun jalon. Ajoutez-en un pour repérer une échéance.' : 'Aucun jalon.' }}</li>
            }
          </ul>
        </div>
      </div>
    </section>
  `,
  styles: `
    .panneau { background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); padding: var(--pl-espace-4); }
    .titre { margin: 0 0 var(--pl-espace-3); font: var(--mat-sys-title-large); font-family: var(--mat-sys-brand-font, inherit); }
    .listes { display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: var(--pl-espace-5); }
    .entete { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--pl-espace-2); }
    h3 { margin: 0; font: var(--mat-sys-title-medium); }
    ul { margin: 0; padding: 0; list-style: none; }
    .ligne { display: flex; align-items: center; gap: var(--pl-espace-2); min-height: 40px; border-top: 1px solid var(--pl-bordure); }
    .pastille { flex: none; width: 10px; height: 20px; border-radius: 2px; }
    .nom { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
    .dates { flex: none; color: var(--pl-encre-2); font-variant-numeric: tabular-nums; }
    .statut { flex: none; min-width: 64px; text-align: right; color: var(--pl-encre-2); }
    .statut.retard { color: var(--pl-surcharge); font-weight: 600; }
    .aucun { padding: var(--pl-espace-3) 0; color: var(--pl-encre-2); border-top: 1px solid var(--pl-bordure); }
    .losange { flex: none; width: 9px; height: 9px; margin: 0 2px; transform: rotate(45deg); border: 2px solid var(--pl-encre); background: var(--pl-surface); }
    .losange.statut-atteint { background: var(--pl-encre); }
    .losange.statut-manque { border-style: dashed; border-color: var(--pl-encre-2); }
    .losange.statut-en_retard { border-color: var(--pl-surcharge); background: var(--pl-alerte-fond); }
  `,
})
export class PlanPanneau {
  readonly phases = input.required<Phase[]>();
  readonly jalons = input.required<JalonAffiche[]>();
  /** F24 : sans droit de modification, les boutons d'ajout, de modification et de suppression sont absents. */
  readonly modifiable = input(true);
  /** `null` = création. */
  readonly modifierPhase = output<Phase | null>();
  readonly supprimerPhase = output<Phase>();
  readonly modifierJalon = output<Jalon | null>();
  readonly supprimerJalon = output<Jalon>();

  protected readonly libelles = LIBELLES_STATUT_JALON;
  protected readonly formatFr = formatFr;
}
