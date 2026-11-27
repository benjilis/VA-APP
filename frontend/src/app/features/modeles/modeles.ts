import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { injecterDroits } from '../../core/auth/injecter-droits';
import { Id } from '../../core/domain/commun.model';
import { ModelePhase, ModeleProjet, ModeleTache } from '../../core/domain/modele.model';
import { NotificationService } from '../../core/notifications/notification.service';
import { ModeleService } from '../../core/services/modele.service';
import { confirmer } from '../../shared/ui/confirmation-dialog';
import { ouvrirModeleDialogue } from './modele-dialogue';

interface GroupePhase {
  phase: ModelePhase | null;
  taches: ModeleTache[];
}

/** Page « Modèles de projet » : liste, aperçu de la structure, renommage et suppression (F29-C4). */
@Component({
  selector: 'app-modeles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatProgressBarModule, RouterLink],
  template: `
    <div class="entete">
      <h1 class="titre">Modèles de projet</h1>
      <a matButton="outlined" routerLink="/projets">Retour aux projets</a>
    </div>

    @if (modeles(); as liste) {
      @if (liste.length > 0) {
        <table class="tableau">
          <thead>
            <tr>
              <th scope="col">Modèle</th>
              <th scope="col" class="num">Phases</th>
              <th scope="col" class="num">Jalons</th>
              <th scope="col" class="num">Tâches</th>
              <th scope="col" class="num">Durée</th>
              @if (peutGerer()) { <th scope="col" class="actions"><span class="sr-only">Actions</span></th> }
            </tr>
          </thead>
          @for (m of liste; track m.id) {
            <tbody>
              <tr data-testid="modele">
                <td>
                  <button
                    type="button" class="nom" data-testid="modele-nom"
                    [attr.aria-expanded]="ouvert() === m.id" (click)="basculer(m.id)"
                  >
                    <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">{{
                      ouvert() === m.id ? 'expand_more' : 'chevron_right'
                    }}</mat-icon>
                    <span>{{ m.nom }}</span>
                  </button>
                  @if (m.description) { <span class="description">{{ m.description }}</span> }
                </td>
                <td class="num" data-testid="modele-nb-phases">{{ m.phases.length }}</td>
                <td class="num" data-testid="modele-nb-jalons">{{ m.jalons.length }}</td>
                <td class="num" data-testid="modele-nb-taches">{{ m.taches.length }}</td>
                <td class="num" data-testid="modele-duree">{{ m.dureeJours }} j</td>
                @if (peutGerer()) {
                  <td class="actions">
                    <button matButton type="button" (click)="renommer(m)">Renommer</button>
                    <button matButton type="button" (click)="supprimer(m)">Supprimer</button>
                  </td>
                }
              </tr>
              @if (ouvert() === m.id) {
                <tr class="ligne-apercu">
                  <td [attr.colspan]="peutGerer() ? 6 : 5">
                    <div class="apercu" data-testid="modele-apercu">
                      <div class="colonne">
                        @for (g of groupes(m); track g.phase?.cle ?? 'hors') {
                          <section>
                            <h3>
                              <span class="pastille" [style.background-color]="g.phase?.couleur ?? 'var(--pl-encre-2)'"></span>
                              {{ g.phase?.nom ?? 'Sans phase' }}
                              @if (g.phase; as p) {
                                <span class="plage">jours {{ p.decalageJours + 1 }} à {{ p.decalageJours + p.dureeJours }}</span>
                              }
                            </h3>
                            <ul>
                              @for (t of g.taches; track t.cle) {
                                <li>
                                  <span>{{ t.nom }}</span>
                                  <span class="plage">{{ t.dureeJours }} j, {{ t.heuresEstimees }} h</span>
                                </li>
                              } @empty {
                                <li class="plage">Aucune tâche</li>
                              }
                            </ul>
                          </section>
                        }
                      </div>
                      <section>
                        <h3>Jalons</h3>
                        <ul>
                          @for (j of m.jalons; track $index) {
                            <li>
                              <span>{{ j.nom }}</span>
                              <span class="plage">jour {{ j.decalageJours + 1 }}</span>
                            </li>
                          } @empty {
                            <li class="plage">Aucun jalon</li>
                          }
                        </ul>
                      </section>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          }
        </table>
      } @else {
        <p class="vide">
          Aucun modèle pour le moment. Ouvrez la fiche d'un projet et choisissez « Enregistrer comme modèle ».
        </p>
      }
    } @else {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement des modèles" />
    }
  `,
  styles: `
    .entete { display: flex; align-items: center; gap: var(--pl-espace-4); margin-bottom: var(--pl-espace-4); }
    .titre { margin: 0; flex: 1; font: var(--mat-sys-headline-small); }
    .tableau {
      width: 100%; border-collapse: separate; border-spacing: 0; background: var(--pl-surface);
      border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m);
    }
    th, td { padding: 8px 12px; text-align: left; border-bottom: 1px solid var(--pl-bordure); vertical-align: middle; }
    th { font: var(--mat-sys-label-large); color: var(--pl-encre-2); background: var(--pl-papier); }
    tbody:last-child tr:last-child td { border-bottom: 0; }
    tbody:hover tr:first-child td { background: var(--pl-papier); }
    .num { text-align: right; white-space: nowrap; }
    .actions { text-align: right; white-space: nowrap; }
    .nom {
      display: inline-flex; align-items: center; gap: var(--pl-espace-1); padding: 0; border: 0; background: none;
      color: var(--pl-encre); font: inherit; font-weight: 500; cursor: pointer;
    }
    .nom:hover { color: var(--pl-accent); text-decoration: underline; }
    .nom:focus-visible { outline: 2px solid var(--pl-accent); outline-offset: 2px; border-radius: var(--pl-rayon-s); }
    .description { display: block; margin-left: 28px; color: var(--pl-encre-2); font: var(--mat-sys-body-small); }
    .ligne-apercu td { background: var(--pl-papier); padding: var(--pl-espace-3) var(--pl-espace-4) var(--pl-espace-4) 40px; }
    .apercu { display: grid; grid-template-columns: 2fr 1fr; gap: var(--pl-espace-5); }
    .colonne { display: grid; gap: var(--pl-espace-3); align-content: start; }
    h3 { display: flex; align-items: center; gap: var(--pl-espace-2); margin: 0 0 var(--pl-espace-1); font: var(--mat-sys-title-small); }
    .pastille { flex: none; width: 12px; height: 12px; border-radius: var(--pl-rayon-s); }
    ul { margin: 0; padding: 0; list-style: none; }
    li { display: flex; justify-content: space-between; gap: var(--pl-espace-4); padding: 2px 0 2px 20px; }
    .plage { color: var(--pl-encre-2); font: var(--mat-sys-body-small); font-weight: 400; }
    .vide { max-width: 60ch; color: var(--pl-encre-2); }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    @media (max-width: 720px) { .apercu { grid-template-columns: 1fr; } }
  `,
})
export class ModelesPage {
  private readonly dialog = inject(MatDialog);
  private readonly service = inject(ModeleService);
  private readonly notifications = inject(NotificationService);
  private readonly droits = injecterDroits();

  protected readonly modeles = toSignal(this.service.watchAll());
  protected readonly peutGerer = computed(() => this.droits?.gererModeles() ?? true);
  protected readonly ouvert = signal<Id | null>(null);

  protected basculer(id: Id): void {
    this.ouvert.update((courant) => (courant === id ? null : id));
  }

  /** Tâches regroupées par phase (dans l'ordre du modèle) ; les tâches sans phase en dernier. */
  protected groupes(m: ModeleProjet): GroupePhase[] {
    const groupes: GroupePhase[] = m.phases.map((phase) => ({
      phase, taches: m.taches.filter((t) => t.phaseCle === phase.cle),
    }));
    const libres = m.taches.filter((t) => !m.phases.some((p) => p.cle === t.phaseCle));
    return libres.length > 0 ? [...groupes, { phase: null, taches: libres }] : groupes;
  }

  protected renommer(m: ModeleProjet): void {
    ouvrirModeleDialogue(this.dialog, {
      titre: 'Renommer le modèle', nom: m.nom, description: null, idExclu: m.id, messageSucces: 'Modèle renommé.',
      enregistrer: (nom) => this.service.update({ ...m, nom }),
    });
  }

  protected supprimer(m: ModeleProjet): void {
    confirmer(this.dialog, `Supprimer le modèle « ${m.nom} » ?`).subscribe((ok) => {
      if (!ok) return;
      this.service.delete(m.id).subscribe({
        next: () => {
          if (this.ouvert() === m.id) this.ouvert.set(null);
          this.notifications.succes('Modèle supprimé.');
        },
        error: () => this.notifications.erreur(),
      });
    });
  }
}
