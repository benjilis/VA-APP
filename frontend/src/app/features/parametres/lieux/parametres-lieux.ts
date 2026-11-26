import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Observable, concatMap, filter, from, map, switchMap, toArray } from 'rxjs';
import { Id } from '../../../core/domain/commun.model';
import { LONGUEUR_NOM_MAX } from '../../../core/domain/constantes';
import { Lieu } from '../../../core/domain/referentiel.model';
import { NotificationService } from '../../../core/notifications/notification.service';
import { JourFerieService } from '../../../core/services/jour-ferie.service';
import { LieuService } from '../../../core/services/lieu.service';
import { PersonneService } from '../../../core/services/personne.service';
import { formatFr } from '../../../core/utils/dates';
import { confirmer } from '../../../shared/ui/confirmation-dialog';
import { ferieEnDouble, nbPersonnesDuLieu, nomLieuEnDouble } from '../parametres.regles';

const OBLIGATOIRE = 'Ce champ est obligatoire.';

/** Onglet « Lieux et jours fériés » des paramètres (F06-C2 à C4). */
@Component({
  selector: 'app-parametres-lieux',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatProgressBarModule],
  template: `
    @if (lieux(); as liste) {
      <div class="colonnes">
        <section class="colonne" aria-labelledby="titre-lieux">
          <h2 id="titre-lieux" class="titre">Lieux</h2>
          <ul class="liste">
            @for (l of liste; track l.id) {
              <li
                class="ligne"
                data-testid="lieu"
                [class.courant]="l.id === lieuCourant()?.id"
                [attr.aria-current]="l.id === lieuCourant()?.id ? 'true' : null"
                tabindex="0"
                (click)="choisir(l.id)"
                (keydown.enter)="choisirAuClavier($event, l.id)"
              >
                @if (renommage() === l.id) {
                  <input class="saisie" aria-label="Nom du lieu" [formControl]="nomRenommage" (keydown.enter)="renommer(l)" />
                  <button matButton="filled" type="button" (click)="$event.stopPropagation(); renommer(l)">Enregistrer</button>
                  <button matButton type="button" (click)="$event.stopPropagation(); annulerRenommage()">Annuler</button>
                } @else {
                  <span class="nom">{{ l.nom }}</span>
                  <button matButton type="button" [attr.aria-label]="'Renommer ' + l.nom" (click)="$event.stopPropagation(); debuterRenommage(l)">Renommer</button>
                  <button matButton type="button" [attr.aria-label]="'Supprimer ' + l.nom" (click)="$event.stopPropagation(); supprimerLieu(l)">Supprimer</button>
                }
              </li>
            } @empty {
              <li class="vide">Aucun lieu. Ajoutez le premier avec le champ ci-dessous.</li>
            }
          </ul>
          @if (erreurLieu(); as m) { <p class="erreur" role="alert">{{ m }}</p> }
          <div class="ajout">
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>Nom du nouveau lieu</mat-label>
              <input matInput aria-label="Nom du nouveau lieu" [formControl]="nouveauLieu" (keydown.enter)="ajouterLieu()" />
            </mat-form-field>
            <button matButton="outlined" type="button" (click)="ajouterLieu()">Ajouter un lieu</button>
          </div>
        </section>

        <section class="colonne" aria-labelledby="titre-feries">
          <h2 id="titre-feries" class="titre">Jours fériés{{ lieuCourant() ? ' : ' + lieuCourant()?.nom : '' }}</h2>
          @if (lieuCourant()) {
            <ul class="liste">
              @for (f of feriesDuLieu(); track f.id) {
                <li class="ligne" data-testid="jour-ferie">
                  <span class="date">{{ formatFr(f.date) }}</span>
                  <span class="libelle">{{ f.libelle }}</span>
                  <button
                    matButton
                    type="button"
                    [attr.aria-label]="'Supprimer le jour férié du ' + formatFr(f.date)"
                    (click)="supprimerFerie(f.id)"
                  >
                    Supprimer
                  </button>
                </li>
              } @empty {
                <li class="vide">Aucun jour férié pour ce lieu. Ajoutez-en un ci-dessous.</li>
              }
            </ul>
            @if (erreurFerie(); as m) { <p class="erreur" role="alert">{{ m }}</p> }
            <div class="ajout">
              <mat-form-field subscriptSizing="dynamic">
                <mat-label>Date du jour férié</mat-label>
                <input matInput type="date" aria-label="Date du jour férié" [formControl]="dateFerie" />
              </mat-form-field>
              <mat-form-field subscriptSizing="dynamic" class="grand">
                <mat-label>Libellé du jour férié</mat-label>
                <input matInput aria-label="Libellé du jour férié" [formControl]="libelleFerie" (keydown.enter)="ajouterFerie()" />
              </mat-form-field>
              <button matButton="outlined" type="button" (click)="ajouterFerie()">Ajouter un jour férié</button>
            </div>
          } @else {
            <p class="vide">Créez un lieu pour gérer ses jours fériés.</p>
          }
        </section>
      </div>
    } @else {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement des lieux" />
    }
  `,
  styles: `
    .colonnes { display: grid; grid-template-columns: minmax(320px, 2fr) 3fr; gap: var(--pl-espace-5); align-items: start; }
    .titre { margin: 0 0 var(--pl-espace-3); font: var(--mat-sys-title-large); }
    .liste {
      margin: 0 0 var(--pl-espace-3); padding: 0; list-style: none; background: var(--pl-surface);
      border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m);
    }
    .ligne { display: flex; align-items: center; gap: var(--pl-espace-2); padding: 4px 8px 4px 12px; border-bottom: 1px solid var(--pl-bordure); }
    .ligne:last-child { border-bottom: 0; }
    .ligne[data-testid='lieu'] { cursor: pointer; }
    .ligne.courant { background: var(--pl-accent-clair); box-shadow: inset 3px 0 0 var(--pl-accent); }
    .nom { flex: 1; padding: 6px 0; font-weight: 500; }
    .saisie { flex: 1; min-width: 0; height: 32px; padding: 0 8px; border: 1px solid var(--pl-encre-2); border-radius: var(--pl-rayon-s); font: inherit; }
    .date { width: 9ch; }
    .libelle { flex: 1; }
    .vide { padding: 12px; color: var(--pl-encre-2); }
    .erreur { margin: 0 0 var(--pl-espace-2); color: var(--pl-surcharge); font: var(--mat-sys-body-medium); }
    .ajout { display: flex; flex-wrap: wrap; align-items: center; gap: var(--pl-espace-2); }
    .ajout .grand { flex: 1; min-width: 180px; }
  `,
})
export class ParametresLieux {
  private readonly lieuService = inject(LieuService);
  private readonly ferieService = inject(JourFerieService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  protected readonly formatFr = formatFr;
  protected readonly lieux = toSignal(this.lieuService.watchAll());
  private readonly feries = toSignal(this.ferieService.watchAll(), { initialValue: [] });
  private readonly personnes = toSignal(inject(PersonneService).watchAll(), { initialValue: [] });

  private readonly choisi = signal<Id | null>(null);
  protected readonly renommage = signal<Id | null>(null);
  protected readonly erreurLieu = signal<string | null>(null);
  protected readonly erreurFerie = signal<string | null>(null);

  protected readonly nouveauLieu = new FormControl('', { nonNullable: true });
  protected readonly nomRenommage = new FormControl('', { nonNullable: true });
  protected readonly dateFerie = new FormControl('', { nonNullable: true });
  protected readonly libelleFerie = new FormControl('', { nonNullable: true });

  /** Lieu affiché à droite : celui choisi, à défaut le premier. */
  protected readonly lieuCourant = computed<Lieu | undefined>(() => {
    const liste = this.lieux() ?? [];
    return liste.find((l) => l.id === this.choisi()) ?? liste[0];
  });

  protected readonly feriesDuLieu = computed(() => {
    const id = this.lieuCourant()?.id;
    return this.feries()
      .filter((f) => f.lieuId === id)
      .sort((a, b) => a.date.localeCompare(b.date));
  });

  protected choisir(id: Id): void {
    if (id === this.lieuCourant()?.id) return;
    this.choisi.set(id);
    this.erreurLieu.set(null);
    this.erreurFerie.set(null);
    this.renommage.set(null);
  }

  /** Entrée sur la ligne elle-même (pas sur un de ses boutons) sélectionne le lieu. */
  protected choisirAuClavier(evenement: Event, id: Id): void {
    if (evenement.target === evenement.currentTarget) this.choisir(id);
  }

  protected ajouterLieu(): void {
    const nom = this.nouveauLieu.value.trim();
    const erreur = this.erreurNom(nom);
    this.erreurLieu.set(erreur);
    if (erreur) return;
    this.lieuService.create({ nom }).subscribe({
      next: (lieu) => {
        this.nouveauLieu.reset();
        this.choisi.set(lieu.id);
        this.notifications.succes('Lieu ajouté.');
      },
      error: () => this.notifications.erreur(),
    });
  }

  protected debuterRenommage(lieu: Lieu): void {
    this.erreurLieu.set(null);
    this.nomRenommage.setValue(lieu.nom);
    this.renommage.set(lieu.id);
  }

  protected annulerRenommage(): void {
    this.erreurLieu.set(null);
    this.renommage.set(null);
  }

  protected renommer(lieu: Lieu): void {
    const nom = this.nomRenommage.value.trim();
    const erreur = this.erreurNom(nom, lieu.id);
    this.erreurLieu.set(erreur);
    if (erreur) return;
    this.lieuService.update({ ...lieu, nom }).subscribe({
      next: () => {
        this.renommage.set(null);
        this.notifications.succes('Lieu renommé.');
      },
      error: () => this.notifications.erreur(),
    });
  }

  protected supprimerLieu(lieu: Lieu): void {
    const n = nbPersonnesDuLieu(lieu.id, this.personnes());
    if (n > 0) {
      this.erreurLieu.set(`Ce lieu est utilisé par ${n} personne(s).`);
      return;
    }
    this.erreurLieu.set(null);
    confirmer(this.dialog, `Supprimer le lieu « ${lieu.nom} » et ses jours fériés ?`)
      .pipe(
        filter(Boolean),
        switchMap(() => this.supprimerAvecFeries(lieu)),
      )
      .subscribe({
        next: () => this.notifications.succes('Lieu supprimé.'),
        error: () => this.notifications.erreur(),
      });
  }

  protected ajouterFerie(): void {
    const lieu = this.lieuCourant();
    if (!lieu) return;
    const date = this.dateFerie.value;
    const libelle = this.libelleFerie.value.trim();
    let erreur: string | null = null;
    if (date === '' || libelle === '') erreur = OBLIGATOIRE;
    else if (libelle.length > LONGUEUR_NOM_MAX) erreur = `Saisissez au plus ${LONGUEUR_NOM_MAX} caractères.`;
    else if (ferieEnDouble(date, lieu.id, this.feries())) erreur = 'Un jour férié existe déjà à cette date pour ce lieu.';
    this.erreurFerie.set(erreur);
    if (erreur) return;
    this.ferieService.create({ lieuId: lieu.id, date, libelle }).subscribe({
      next: () => {
        this.dateFerie.reset();
        this.libelleFerie.reset();
        this.notifications.succes('Jour férié ajouté.');
      },
      error: () => this.notifications.erreur(),
    });
  }

  protected supprimerFerie(id: Id): void {
    this.erreurFerie.set(null);
    this.ferieService.delete(id).subscribe({
      next: () => this.notifications.succes('Jour férié supprimé.'),
      error: () => this.notifications.erreur(),
    });
  }

  /** Les jours fériés d'un lieu supprimé disparaissent avec lui. */
  private supprimerAvecFeries(lieu: Lieu): Observable<void> {
    const orphelins = this.feries().filter((f) => f.lieuId === lieu.id);
    return this.lieuService.delete(lieu.id).pipe(
      switchMap(() => from(orphelins).pipe(concatMap((f) => this.ferieService.delete(f.id)), toArray())),
      map(() => undefined),
    );
  }

  private erreurNom(nom: string, idExclu?: Id): string | null {
    if (nom === '') return OBLIGATOIRE;
    if (nom.length > LONGUEUR_NOM_MAX) return `Saisissez au plus ${LONGUEUR_NOM_MAX} caractères.`;
    return nomLieuEnDouble(nom, this.lieux() ?? [], idExclu) ? 'Ce lieu existe déjà.' : null;
  }
}
