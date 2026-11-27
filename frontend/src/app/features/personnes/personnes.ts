import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChildren } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { catchError, of } from 'rxjs';
import { DroitsService } from '../../core/auth/droits.service';
import { Id } from '../../core/domain/commun.model';
import { RECHERCHE_DEBOUNCE_MS } from '../../core/domain/constantes';
import { Personne } from '../../core/domain/personne.model';
import { NotificationService } from '../../core/notifications/notification.service';
import { CompetenceService } from '../../core/services/competence.service';
import { EquipeService } from '../../core/services/equipe.service';
import { LieuService } from '../../core/services/lieu.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProfilService } from '../../core/services/profil.service';
import { Avatar } from '../../shared/ui/avatar';
import { PucesCompetences } from '../../shared/ui/puces-competences';
import { PersonneFormulaire } from './personne-formulaire';
import { CRITERES_VIDES, CriteresPersonnes, filtrerPersonnes } from './personne.regles';

type FiltreListe = 'equipeIds' | 'lieuIds' | 'profilIds' | 'competenceIds';

/** Annuaire des personnes : liste dense, recherche, filtres cumulables, archivage et formulaire (F04, F23-C9, F23-C10). */
@Component({
  selector: 'app-personnes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'fermerListes()' },
  imports: [
    DecimalPipe, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatProgressBarModule,
    MatSelectModule, Avatar, PucesCompetences,
  ],
  template: `
    <header class="entete">
      <h1>Personnes</h1>
      @if (droits.gererReferentiels()) {
        <button matButton="filled" type="button" (click)="ouvrirFormulaire(null)">Ajouter une personne</button>
      }
    </header>

    <section class="filtres" aria-label="Recherche et filtres">
      <mat-form-field class="recherche" subscriptSizing="dynamic">
        <mat-label>Rechercher</mat-label>
        <input matInput type="search" aria-label="Rechercher une personne" placeholder="Nom, profil ou compétence" autocomplete="off"
          [value]="saisie()" (input)="saisirRecherche($any($event.target).value)" />
      </mat-form-field>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Équipe</mat-label>
        <mat-select multiple aria-label="Filtrer par équipe" [value]="criteres().equipeIds" (selectionChange)="filtrer('equipeIds', $event.value)">
          @for (e of equipes(); track e.id) { <mat-option [value]="e.id">{{ e.nom }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Lieu</mat-label>
        <mat-select multiple aria-label="Filtrer par lieu" [value]="criteres().lieuIds" (selectionChange)="filtrer('lieuIds', $event.value)">
          @for (l of lieux(); track l.id) { <mat-option [value]="l.id">{{ l.nom }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Profil</mat-label>
        <mat-select multiple aria-label="Filtrer par profil" [value]="criteres().profilIds" (selectionChange)="filtrer('profilIds', $event.value)">
          @for (p of profils(); track p.id) { <mat-option [value]="p.id">{{ p.nom }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Compétence</mat-label>
        <mat-select multiple aria-label="Filtrer par compétence" [value]="criteres().competenceIds" (selectionChange)="filtrer('competenceIds', $event.value)">
          @for (c of competencesTriees(); track c.id) { <mat-option [value]="c.id">{{ c.nom }}</mat-option> }
        </mat-select>
      </mat-form-field>
      <mat-checkbox [checked]="criteres().archives" (change)="basculerArchives($event.checked)">Afficher les archivés</mat-checkbox>
      @if (filtresActifs()) {
        <button matButton type="button" (click)="effacerFiltres()">Effacer les filtres</button>
      }
    </section>

    @if (personnes() === null && !erreurChargement()) {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement des personnes" />
    }
    @if (erreurChargement()) {
      <p class="message erreur" role="alert">Impossible de charger les personnes. Rechargez la page.</p>
    } @else if (personnes() !== null) {
      @if (visibles().length === 0) {
        <div class="message vide">
          <p>Aucune personne ne correspond à ces filtres.</p>
          <button matButton="outlined" type="button" (click)="effacerFiltres()">Effacer les filtres</button>
        </div>
      } @else {
        <p class="total" aria-live="polite">{{ visibles().length }} {{ visibles().length > 1 ? 'personnes' : 'personne' }}</p>
        <table class="liste">
          <thead>
            <tr>
              <th scope="col">Personne</th>
              <th scope="col">Équipe</th>
              <th scope="col">Lieu</th>
              <th scope="col">Compétences</th>
              <th scope="col" class="num">Heures par jour</th>
              @if (droits.gererReferentiels()) {
                <th scope="col"><span class="sr-only">Actions</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (p of visibles(); track p.id) {
              <tr class="personne-ligne" [class.archivee]="p.archive">
                <td class="identite">
                  <app-avatar [nom]="p.nom" />
                  <span class="textes">
                    <span class="personne-nom">{{ p.nom }}</span>
                    <span class="personne-profil">{{ nomProfil(p.profilId) }}</span>
                  </span>
                  @if (p.archive) { <span class="etiquette">Archivé</span> }
                </td>
                <td class="personne-equipe">{{ nomEquipe(p.equipeId) }}</td>
                <td class="personne-lieu">{{ nomLieu(p.lieuId) }}</td>
                <td class="personne-competences">
                  <app-puces-competences [noms]="nomsCompetences(p)" />
                </td>
                <td class="personne-heures num">{{ p.heuresParJour | number: '1.0-1' }} h</td>
                @if (droits.gererReferentiels()) {
                  <td class="actions">
                    <button matButton type="button" (click)="ouvrirFormulaire(p)">Modifier</button>
                    @if (!p.archive) {
                      <button matButton type="button" (click)="archiver(p)">Archiver</button>
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      }
    }
  `,
  styles: `
    :host { display: block; }
    .entete { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
    h1 { margin: 0; font: var(--mat-sys-headline-small); }
    .filtres { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 16px; }
    .filtres mat-form-field { width: 180px; }
    .filtres .recherche { width: 260px; }
    .total { margin: 0 0 8px; color: var(--pl-encre-2); }
    .liste { width: 100%; border-collapse: separate; border-spacing: 0; background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    th { padding: 8px 12px; border-bottom: 1px solid var(--pl-bordure); color: var(--pl-encre-2); font: var(--mat-sys-label-large); text-align: left; }
    td { padding: 8px 12px; border-bottom: 1px solid var(--pl-bordure); vertical-align: middle; }
    tbody tr:last-child td { border-bottom: 0; }
    tbody tr:hover { background: var(--pl-papier); }
    .num { text-align: right; white-space: nowrap; }
    .identite { display: flex; align-items: center; gap: 12px; min-width: 260px; }
    .textes { display: flex; flex-direction: column; min-width: 0; }
    .personne-nom { font-weight: 600; }
    .personne-profil { color: var(--pl-encre-2); font-size: 13px; }
    .personne-competences { width: 32%; }
    .actions { white-space: nowrap; text-align: right; }
    .archivee .textes, .archivee .personne-equipe, .archivee .personne-lieu, .archivee .personne-competences { opacity: 0.7; }
    .etiquette { padding: 0 8px; border-radius: var(--pl-rayon-s); background: var(--pl-sous-utilisation-fond); color: var(--pl-sous-utilisation); font-size: 12px; font-weight: 600; line-height: 20px; }
    .message { max-width: 60ch; padding: 24px 0; }
    .message.vide { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
    .message p { margin: 0; }
    .erreur { color: var(--pl-surcharge); }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  `,
})
export class PersonnesPage {
  protected readonly droits = inject(DroitsService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly service = inject(PersonneService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly erreurChargement = signal(false);
  protected readonly personnes = toSignal(
    this.service.watchAll().pipe(
      catchError(() => {
        this.erreurChargement.set(true);
        return of(null);
      }),
    ),
    { initialValue: null },
  );
  protected readonly profils = toSignal(inject(ProfilService).watchAll(), { initialValue: [] });
  protected readonly competences = toSignal(inject(CompetenceService).watchAll(), { initialValue: [] });
  protected readonly equipes = toSignal(inject(EquipeService).watchAll(), { initialValue: [] });
  protected readonly lieux = toSignal(inject(LieuService).watchAll(), { initialValue: [] });

  protected readonly criteres = signal<CriteresPersonnes>({ ...CRITERES_VIDES });
  /** Texte tel que saisi ; `criteres().recherche` ne le suit qu'après le délai anti-rebond. */
  protected readonly saisie = signal('');
  private minuteur: ReturnType<typeof setTimeout> | undefined;
  private readonly listes = viewChildren(MatSelect);

  protected readonly competencesTriees = computed(() =>
    [...this.competences()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
  );
  protected readonly visibles = computed(() =>
    filtrerPersonnes(this.personnes() ?? [], this.criteres(), { profils: this.profils(), competences: this.competences() }),
  );
  protected readonly filtresActifs = computed(() => {
    const c = this.criteres();
    return (
      this.saisie() !== '' || c.archives ||
      c.equipeIds.length + c.lieuIds.length + c.profilIds.length + c.competenceIds.length > 0
    );
  });

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.minuteur));
  }

  protected nomProfil(id: Id): string {
    return this.profils().find((p) => p.id === id)?.nom ?? '—';
  }
  protected nomEquipe(id: Id | null): string {
    return this.equipes().find((e) => e.id === id)?.nom ?? '—';
  }
  protected nomLieu(id: Id | null): string {
    return this.lieux().find((l) => l.id === id)?.nom ?? '—';
  }
  protected nomsCompetences(p: Personne): string[] {
    const noms = p.competenceIds.map((id) => this.competences().find((c) => c.id === id)?.nom);
    return noms.filter((n) => n !== undefined);
  }

  /** Échap ferme les listes de filtres ouvertes, où que se trouve le focus. */
  protected fermerListes(): void {
    for (const liste of this.listes()) liste.close();
  }

  protected saisirRecherche(valeur: string): void {
    this.saisie.set(valeur);
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => this.criteres.update((c) => ({ ...c, recherche: valeur })), RECHERCHE_DEBOUNCE_MS);
  }

  protected filtrer(filtre: FiltreListe, valeurs: Id[]): void {
    this.criteres.update((c) => ({ ...c, [filtre]: valeurs }));
  }

  protected basculerArchives(archives: boolean): void {
    this.criteres.update((c) => ({ ...c, archives }));
  }

  protected effacerFiltres(): void {
    clearTimeout(this.minuteur);
    this.saisie.set('');
    this.criteres.set({ ...CRITERES_VIDES });
  }

  protected ouvrirFormulaire(personne: Personne | null): void {
    this.dialog
      .open<PersonneFormulaire, { personne: Personne | null }, Personne>(PersonneFormulaire, {
        data: { personne },
        width: '640px',
        maxWidth: '95vw',
      })
      .afterClosed()
      .subscribe((enregistree) => {
        if (enregistree) this.notifications.succes('Personne enregistrée.');
      });
  }

  protected archiver(personne: Personne): void {
    this.service.update({ ...personne, archive: true }).subscribe({
      next: () =>
        this.notifications.succes('Personne archivée.', {
          libelle: 'Annuler',
          executer: () => this.service.update({ ...personne, archive: false }).subscribe(),
        }),
      error: () => this.notifications.erreur(),
    });
  }
}
