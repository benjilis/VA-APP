import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { Observable, catchError, of } from 'rxjs';
import { ContexteCapacite } from '../../core/capacity';
import { DroitsService } from '../../core/auth/droits.service';
import { Id } from '../../core/domain/commun.model';
import { Personne } from '../../core/domain/personne.model';
import { Conge, StatutConge } from '../../core/domain/planning.model';
import { NotificationService } from '../../core/notifications/notification.service';
import { AffectationService } from '../../core/services/affectation.service';
import { CongeService } from '../../core/services/conge.service';
import { JourFerieService } from '../../core/services/jour-ferie.service';
import { ParametresService } from '../../core/services/parametres.service';
import { PersonneService } from '../../core/services/personne.service';
import { formatFr } from '../../core/utils/dates';
import { confirmer } from '../../shared/ui/confirmation-dialog';
import { CongeFormulaire, DonneesCongeFormulaire, LIBELLES_TYPE_CONGE } from './conge-formulaire';
import { dureeConge, heuresPlanifieesPendant, nombreEnAttente } from './conges.regles';
import { RefusDialog } from './refus-dialog';

const LIBELLES_STATUT: Record<StatutConge, string> = { en_attente: 'En attente', approuve: 'Approuvé', refuse: 'Refusé' };
const STATUTS: StatutConge[] = ['en_attente', 'approuve', 'refuse'];

const nombreFr = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/** Congés : liste filtrable (F17-C1), saisie (F17-C2) et approbation (F18). */
@Component({
  selector: 'app-conges',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, MatButtonModule, MatFormFieldModule, MatIconModule, MatProgressBarModule, MatSelectModule, MatTabsModule],
  template: `
    <header class="entete">
      <h1>Congés</h1>
      <button matButton="filled" type="button" (click)="ouvrirFormulaire()">Nouveau congé</button>
    </header>

    @if (erreurChargement()) {
      <p class="message erreur" role="alert">Impossible de charger les congés. Rechargez la page.</p>
    } @else if (!ctx()) {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement des congés" />
    } @else {
      <mat-tab-group animationDuration="0ms" mat-stretch-tabs="false" [(selectedIndex)]="onglet">
        <mat-tab label="Tous les congés">
          <section class="filtres" aria-label="Filtres">
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Personne</mat-label>
              <mat-select aria-label="Filtrer par personne" [value]="filtrePersonne()" (selectionChange)="filtrePersonne.set($event.value)">
                <mat-option [value]="null">Toutes les personnes</mat-option>
                @for (p of personnesTriees(); track p.id) {
                  <mat-option [value]="p.id">{{ p.nom }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Statut</mat-label>
              <mat-select aria-label="Filtrer par statut" [value]="filtreStatut()" (selectionChange)="filtreStatut.set($event.value)">
                <mat-option [value]="null">Tous les statuts</mat-option>
                @for (s of statuts; track s) {
                  <mat-option [value]="s">{{ libelleStatut(s) }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            @if (filtresActifs()) {
              <button matButton type="button" (click)="effacerFiltres()">Effacer les filtres</button>
            }
          </section>
          @if (visibles().length === 0) {
            <div class="message vide">
              @if (filtresActifs()) {
                <p>Aucun congé ne correspond à ces filtres.</p>
                <button matButton="outlined" type="button" (click)="effacerFiltres()">Effacer les filtres</button>
              } @else {
                <p>Aucun congé déclaré. Créez le premier avec « Nouveau congé ».</p>
              }
            </div>
          } @else {
            <ng-container [ngTemplateOutlet]="tableau" [ngTemplateOutletContext]="{ lignes: visibles(), testid: 'liste-tous' }" />
          }
        </mat-tab>

        @if (droits.approuverConges()) {
        <mat-tab>
          <ng-template mat-tab-label>
            À approuver
            @if (enAttente() > 0) {
              <span class="compteur" [attr.aria-label]="enAttente() + ' en attente'">{{ enAttente() }}</span>
            }
          </ng-template>
          @if (aApprouver().length === 0) {
            <div class="message vide"><p>Aucun congé à approuver.</p></div>
          } @else {
            <ng-container [ngTemplateOutlet]="tableau" [ngTemplateOutletContext]="{ lignes: aApprouver(), testid: 'liste-a-approuver' }" />
          }
        </mat-tab>
        }
      </mat-tab-group>
    }

    <ng-template #tableau let-lignes="lignes" let-testid="testid">
      <table class="liste" [attr.data-testid]="testid">
        <thead>
          <tr>
            <th scope="col">Personne</th>
            <th scope="col">Type</th>
            <th scope="col">Période</th>
            <th scope="col" class="num">Durée</th>
            <th scope="col">Statut</th>
            <th scope="col">Note</th>
            <th scope="col"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          @for (c of lignes; track c.id) {
            <tr data-testid="conge-ligne" [class.refuse]="c.statut === 'refuse'">
              <td class="conge-personne">{{ nomPersonne(c.personneId) }}</td>
              <td class="conge-type">{{ libelleType(c) }}</td>
              <td class="conge-dates">{{ periode(c) }}</td>
              <td class="conge-duree num">{{ duree(c) }}</td>
              <td class="conge-statut-cellule">
                <span class="conge-statut statut" [class]="'statut-' + c.statut">{{ libelleStatut(c.statut) }}</span>
              </td>
              <td class="conge-note">{{ noteAffichee(c) }}</td>
              <td class="actions">
                @if (droits.approuverConges() && c.statut === 'en_attente') {
                  <button matButton type="button" [attr.aria-label]="'Approuver le congé de ' + nomPersonne(c.personneId)" (click)="approuver(c)">
                    <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">check</mat-icon>
                    Approuver
                  </button>
                  <button matButton type="button" [attr.aria-label]="'Refuser le congé de ' + nomPersonne(c.personneId)" (click)="refuser(c)">
                    <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">close</mat-icon>
                    Refuser
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </ng-template>
  `,
  styles: `
    :host { display: block; }
    .entete { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
    h1 { margin: 0; font: var(--mat-sys-headline-small); }
    .filtres { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin: 16px 0; }
    .filtres mat-form-field { width: 200px; }
    .compteur {
      margin-left: 8px; min-width: 20px; padding: 0 6px; border-radius: 10px; background: var(--pl-accent); color: #fff;
      font-size: 12px; font-weight: 600; line-height: 20px; text-align: center;
    }
    .liste {
      width: 100%; margin-top: 16px; border-collapse: separate; border-spacing: 0;
      background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m);
    }
    .filtres + .liste { margin-top: 0; }
    th { padding: 8px 12px; border-bottom: 1px solid var(--pl-bordure); color: var(--pl-encre-2); font: var(--mat-sys-label-large); text-align: left; }
    td { padding: 6px 12px; border-bottom: 1px solid var(--pl-bordure); vertical-align: middle; }
    tbody tr:last-child td { border-bottom: 0; }
    tbody tr:hover { background: var(--pl-papier); }
    .num { text-align: right; white-space: nowrap; }
    .conge-personne { font-weight: 600; }
    .conge-dates { white-space: nowrap; }
    .conge-note { max-width: 32ch; color: var(--pl-encre-2); }
    .actions { white-space: nowrap; text-align: right; }
    .statut { display: inline-block; padding: 0 8px; border-radius: var(--pl-rayon-s); font-size: 12px; font-weight: 600; line-height: 20px; }
    .statut-en_attente { background: var(--pl-sous-utilisation-fond); color: var(--pl-sous-utilisation); }
    .statut-approuve { background: #dff1e3; color: #1d5a2a; }
    .statut-refuse { background: var(--pl-weekend); color: var(--pl-encre-2); text-decoration: line-through; }
    .refuse .conge-dates, .refuse .conge-duree, .refuse .conge-type { color: var(--pl-encre-2); text-decoration: line-through; }
    .message { max-width: 60ch; padding: 24px 0; }
    .message.vide { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
    .message p { margin: 0; }
    .erreur { color: var(--pl-surcharge); }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  `,
})
export class CongesPage {
  protected readonly droits = inject(DroitsService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly service = inject(CongeService);
  private readonly affectationService = inject(AffectationService);

  protected readonly statuts = STATUTS;
  protected readonly erreurChargement = signal(false);
  protected readonly onglet = signal(0);
  protected readonly filtrePersonne = signal<Id | null>(null);
  protected readonly filtreStatut = signal<StatutConge | null>(null);

  private lire<T>(source: Observable<T>) {
    return toSignal(
      source.pipe(
        catchError(() => {
          this.erreurChargement.set(true);
          return of(null);
        }),
      ),
      { initialValue: null },
    );
  }
  private readonly conges = this.lire(this.service.watchAll());
  private readonly personnes = this.lire(inject(PersonneService).watchAll());
  private readonly affectations = this.lire(this.affectationService.watchAll());
  private readonly joursFeries = this.lire(inject(JourFerieService).watchAll());
  private readonly parametres = this.lire(inject(ParametresService).watch());

  /** Contexte de capacité, null tant que tout n'est pas chargé. */
  protected readonly ctx = computed<ContexteCapacite | null>(() => {
    const [conges, affectations, joursFeries, parametres] = [this.conges(), this.affectations(), this.joursFeries(), this.parametres()];
    if (!conges || !affectations || !joursFeries || !parametres || !this.personnes()) return null;
    return { parametres, joursFeries, conges, affectations };
  });

  protected readonly personnesTriees = computed(() =>
    [...(this.personnes() ?? [])].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
  );
  protected readonly enAttente = computed(() => nombreEnAttente(this.conges() ?? []));
  protected readonly filtresActifs = computed(() => this.filtrePersonne() !== null || this.filtreStatut() !== null);
  /** Sans droit d'approbation, chacun ne voit que ses propres congés (F24-C6). */
  private readonly congesAccessibles = computed(() => {
    const conges = this.conges() ?? [];
    if (this.droits.approuverConges()) return conges;
    const moi = this.droits.moi();
    return conges.filter((c) => c.personneId === moi?.id);
  });
  protected readonly visibles = computed(() =>
    [...this.congesAccessibles()]
      .filter((c) => (this.filtrePersonne() === null || c.personneId === this.filtrePersonne()) && (this.filtreStatut() === null || c.statut === this.filtreStatut()))
      .sort((a, b) => b.dateDebut.localeCompare(a.dateDebut)),
  );
  protected readonly aApprouver = computed(() =>
    (this.conges() ?? []).filter((c) => c.statut === 'en_attente').sort((a, b) => a.dateDebut.localeCompare(b.dateDebut)),
  );

  private personne(id: Id): Personne | undefined {
    return (this.personnes() ?? []).find((p) => p.id === id);
  }
  protected nomPersonne(id: Id): string {
    return this.personne(id)?.nom ?? '—';
  }
  protected libelleType(c: Conge): string {
    return LIBELLES_TYPE_CONGE[c.type];
  }
  protected libelleStatut(s: StatutConge): string {
    return LIBELLES_STATUT[s];
  }
  protected periode(c: Conge): string {
    return c.dateDebut === c.dateFin ? formatFr(c.dateDebut) : `${formatFr(c.dateDebut)} – ${formatFr(c.dateFin)}`;
  }
  protected duree(c: Conge): string {
    const personne = this.personne(c.personneId);
    const ctx = this.ctx();
    return personne && ctx ? `${nombreFr(dureeConge(c, personne, ctx))} h` : '—';
  }
  protected noteAffichee(c: Conge): string {
    if (c.statut === 'refuse' && c.motifRefus) return `Motif : ${c.motifRefus}`;
    return c.note;
  }

  protected effacerFiltres(): void {
    this.filtrePersonne.set(null);
    this.filtreStatut.set(null);
  }

  protected ouvrirFormulaire(): void {
    this.dialog.open<CongeFormulaire, DonneesCongeFormulaire, Conge>(CongeFormulaire, {
      data: { conge: null },
      width: '520px',
      maxWidth: '95vw',
    });
  }

  /** F18-C2, F18-C4 : relit les affectations, avertit si des heures confirmées tombent pendant le congé, puis approuve. */
  protected approuver(conge: Conge): void {
    const personne = this.personne(conge.personneId);
    const ctx = this.ctx();
    if (!personne || !ctx) return;
    this.affectationService.list().subscribe({
      next: (affectations) => {
        const heures = heuresPlanifieesPendant(conge, personne, { ...ctx, affectations });
        if (heures <= 0) {
          this.changerStatut({ ...conge, statut: 'approuve', motifRefus: null }, 'Congé approuvé.');
          return;
        }
        confirmer(this.dialog, `${personne.nom} a ${nombreFr(heures)} h planifiées pendant ce congé.`).subscribe((ok) => {
          if (ok) this.changerStatut({ ...conge, statut: 'approuve', motifRefus: null }, 'Congé approuvé.');
        });
      },
      error: () => this.notifications.erreur(),
    });
  }

  /** F18-C2 : motif facultatif ; un motif vide est enregistré à null. */
  protected refuser(conge: Conge): void {
    this.dialog
      .open<RefusDialog, unknown, string>(RefusDialog, { width: '440px', maxWidth: '95vw' })
      .afterClosed()
      .subscribe((motif) => {
        if (motif === undefined) return;
        this.changerStatut({ ...conge, statut: 'refuse', motifRefus: motif.trim() === '' ? null : motif.trim() }, 'Congé refusé.');
      });
  }

  private changerStatut(conge: Conge, message: string): void {
    this.service.update(conge).subscribe({
      next: () => this.notifications.succes(message),
      error: () => this.notifications.erreur(),
    });
  }
}
