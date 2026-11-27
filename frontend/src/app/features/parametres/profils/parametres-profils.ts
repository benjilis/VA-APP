import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Observable, catchError, concat, of, switchMap, toArray } from 'rxjs';
import { DroitsService } from '../../../core/auth/droits.service';
import { Id } from '../../../core/domain/commun.model';
import { LONGUEUR_NOM_MAX } from '../../../core/domain/constantes';
import { Personne } from '../../../core/domain/personne.model';
import { Competence, Profil } from '../../../core/domain/referentiel.model';
import { NotificationService } from '../../../core/notifications/notification.service';
import { CompetenceService } from '../../../core/services/competence.service';
import { PersonneService } from '../../../core/services/personne.service';
import { ProfilService } from '../../../core/services/profil.service';
import { confirmer } from '../../../shared/ui/confirmation-dialog';
import { ProfilCompetenceAjout } from './profil-competence-ajout';
import { nbPersonnesAvecCompetence, nbPersonnesDuProfil, nbProfilsAvecCompetence, nomEnDouble } from './profils.regles';

type Type = 'profil' | 'competence';

const comparer = (a: { nom: string }, b: { nom: string }): number => a.nom.localeCompare(b.nom, 'fr');

/** Onglet « Profils et compétences » : catalogue des compétences et profils métier avec leurs compétences types (F23). */
@Component({
  selector: 'app-parametres-profils',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatIconModule, MatProgressBarModule, ProfilCompetenceAjout],
  template: `
    @if (erreurChargement()) {
      <p class="erreur" role="alert">Impossible de charger les profils et les compétences. Rechargez la page.</p>
    } @else if (profils() === null || competences() === null) {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement des profils et des compétences" />
    } @else {
      <div class="colonnes">
        <section class="zone" aria-label="Profils">
          <h2>Profils</h2>
          <p class="aide">Un profil regroupe les compétences types d'un métier. Chaque personne a un profil.</p>
          @if (droits.gererReferentiels()) {
            <form class="ajout" (submit)="ajouter('profil', $event)">
              <input class="champ" aria-label="Nom du nouveau profil" placeholder="Nom du nouveau profil" autocomplete="off"
                [formControl]="nouveauProfil" (input)="erreurProfils.set('')" />
              <button matButton="outlined" type="submit">Ajouter un profil</button>
            </form>
          }
          @if (erreurProfils()) {
            <p class="erreur" role="alert">{{ erreurProfils() }}</p>
          }
          <ul class="liste">
            @for (p of profilsTries(); track p.id) {
              <li class="profil-ligne">
                <div class="entete-ligne">
                  <span class="profil-nom nom">{{ p.nom }}</span>
                  @if (enEdition('profil', p.id)) {
                    <input class="champ edition" aria-label="Nom du profil" autocomplete="off" [formControl]="nomEdition"
                      (input)="erreurProfils.set('')" (keydown.enter)="enregistrer('profil', p.id, $event)" (keydown.escape)="annulerEdition()" />
                    <button matButton="filled" type="button" (click)="enregistrer('profil', p.id)">Enregistrer</button>
                    <button matButton type="button" (click)="annulerEdition()">Annuler</button>
                  } @else {
                    <span class="effectif">{{ libelleEffectif(p.id) }}</span>
                    <span class="espace"></span>
                    @if (droits.gererReferentiels()) {
                      <button matButton type="button" (click)="commencerEdition('profil', p.id, p.nom)">Renommer</button>
                      <button matButton type="button" (click)="supprimerProfil(p)">Supprimer</button>
                    }
                  }
                </div>
                <div class="associees">
                  @for (c of competencesDuProfil(p); track c.id) {
                    <span class="competence-associee">
                      <span class="competence-associee-nom">{{ c.nom }}</span>
                      @if (droits.gererReferentiels()) {
                        <button type="button" class="retirer" [attr.aria-label]="'Retirer ' + c.nom + ' du profil ' + p.nom" (click)="retirerDuProfil(p, c.id)">
                          <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">close</mat-icon>
                        </button>
                      }
                    </span>
                  } @empty {
                    <span class="aide">Aucune compétence associée.</span>
                  }
                  @if (droits.gererReferentiels()) {
                    <app-profil-competence-ajout
                      [competences]="competencesTriees()"
                      [associees]="p.competenceIds"
                      (ajouter)="associer(p.id, $event)"
                      (creer)="creerEtAssocier(p.id, $event)"
                    />
                  }
                </div>
              </li>
            }
          </ul>
        </section>

        <section class="zone" aria-label="Compétences">
          <h2>Compétences</h2>
          <p class="aide">Le catalogue commun à tous les profils et à toutes les personnes.</p>
          @if (droits.gererReferentiels()) {
            <form class="ajout" (submit)="ajouter('competence', $event)">
              <input class="champ" aria-label="Nom de la nouvelle compétence" placeholder="Nom de la nouvelle compétence" autocomplete="off"
                [formControl]="nouvelleCompetence" (input)="erreurCompetences.set('')" />
              <button matButton="outlined" type="submit">Ajouter une compétence</button>
            </form>
          }
          @if (erreurCompetences()) {
            <p class="erreur" role="alert">{{ erreurCompetences() }}</p>
          }
          <ul class="liste">
            @for (c of competencesTriees(); track c.id) {
              <li class="competence-ligne">
                <span class="competence-nom nom">{{ c.nom }}</span>
                @if (enEdition('competence', c.id)) {
                  <input class="champ edition" aria-label="Nom de la compétence" autocomplete="off" [formControl]="nomEdition"
                    (input)="erreurCompetences.set('')" (keydown.enter)="enregistrer('competence', c.id, $event)" (keydown.escape)="annulerEdition()" />
                  <button matButton="filled" type="button" (click)="enregistrer('competence', c.id)">Enregistrer</button>
                  <button matButton type="button" (click)="annulerEdition()">Annuler</button>
                } @else {
                  <span class="effectif">{{ libelleUsage(c.id) }}</span>
                  <span class="espace"></span>
                  @if (droits.gererReferentiels()) {
                    <button matButton type="button" (click)="commencerEdition('competence', c.id, c.nom)">Renommer</button>
                    <button matButton type="button" (click)="supprimerCompetence(c)">Supprimer</button>
                  }
                }
              </li>
            }
          </ul>
        </section>
      </div>
    }
  `,
  styles: `
    .colonnes { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 24px; align-items: start; }
    .zone { min-width: 0; }
    h2 { margin: 0 0 4px; font: var(--mat-sys-title-large); }
    .aide { margin: 0 0 12px; color: var(--pl-encre-2); max-width: 60ch; }
    .ajout { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; }
    .champ {
      height: 36px; padding: 0 10px; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m);
      background: var(--pl-surface); color: var(--pl-encre); font: inherit; min-width: 0;
    }
    .ajout .champ { flex: 1; }
    .champ.edition { flex: 1; height: 32px; }
    .erreur { margin: 0 0 8px; color: var(--pl-surcharge); font-weight: 500; }
    .liste { margin: 0; padding: 0; list-style: none; background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    .liste li { padding: 8px 12px; border-bottom: 1px solid var(--pl-bordure); }
    .liste li:last-child { border-bottom: 0; }
    .entete-ligne, .competence-ligne { display: flex; align-items: center; gap: 8px; }
    .nom { font-weight: 600; }
    .effectif { color: var(--pl-encre-2); font-size: 13px; }
    .espace { flex: 1; }
    .associees { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 4px; }
    .competence-associee {
      display: inline-flex; align-items: center; gap: 2px; padding: 0 2px 0 8px; border: 1px solid var(--pl-bordure);
      border-radius: var(--pl-rayon-s); background: var(--pl-papier); font-size: 13px; line-height: 22px;
    }
    .retirer { display: grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0; border-radius: var(--pl-rayon-s); background: none; color: var(--pl-encre-2); cursor: pointer; }
    .retirer:hover { background: var(--pl-bordure); color: var(--pl-encre); }
    .retirer mat-icon { width: 16px; height: 16px; font-size: 16px; }
    .associees .aide { margin: 0 8px 0 0; }
  `,
})
export class ParametresProfils {
  protected readonly droits = inject(DroitsService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly profilService = inject(ProfilService);
  private readonly competenceService = inject(CompetenceService);
  private readonly personneService = inject(PersonneService);

  protected readonly erreurChargement = signal(false);
  protected readonly profils = this.charger(this.profilService.watchAll());
  protected readonly competences = this.charger(this.competenceService.watchAll());
  private readonly personnes = this.charger(this.personneService.watchAll());

  protected readonly profilsTries = computed(() => [...(this.profils() ?? [])].sort(comparer));
  protected readonly competencesTriees = computed(() => [...(this.competences() ?? [])].sort(comparer));

  protected readonly nouveauProfil = new FormControl('', { nonNullable: true });
  protected readonly nouvelleCompetence = new FormControl('', { nonNullable: true });
  protected readonly nomEdition = new FormControl('', { nonNullable: true });
  protected readonly erreurProfils = signal('');
  protected readonly erreurCompetences = signal('');
  private readonly edition = signal<{ type: Type; id: Id } | null>(null);

  private charger<T>(flux: Observable<T[]>) {
    return toSignal(
      flux.pipe(
        catchError(() => {
          this.erreurChargement.set(true);
          return of(null);
        }),
      ),
      { initialValue: null },
    );
  }

  protected enEdition(type: Type, id: Id): boolean {
    const e = this.edition();
    return e?.type === type && e.id === id;
  }

  protected competencesDuProfil(profil: Profil): Competence[] {
    const catalogue = this.competences() ?? [];
    return profil.competenceIds.map((id) => catalogue.find((c) => c.id === id)).filter((c) => c !== undefined);
  }

  protected libelleEffectif(profilId: Id): string {
    const n = nbPersonnesDuProfil(profilId, this.personnes() ?? []);
    return `${n} ${n > 1 ? 'personnes' : 'personne'}`;
  }

  protected libelleUsage(competenceId: Id): string {
    const n = nbPersonnesAvecCompetence(competenceId, this.personnes() ?? []);
    const m = nbProfilsAvecCompetence(competenceId, this.profils() ?? []);
    return `${n} ${n > 1 ? 'personnes' : 'personne'} · ${m} ${m > 1 ? 'profils' : 'profil'}`;
  }

  // --- Création, renommage ----------------------------------------------------------------

  /** Message d'erreur pour un nom, ou chaîne vide s'il est valide. */
  private erreurDeNom(type: Type, nom: string, idIgnore?: Id): string {
    if (nom === '') return 'Saisissez un nom.';
    if (nom.length > LONGUEUR_NOM_MAX) return `Le nom ne peut pas dépasser ${LONGUEUR_NOM_MAX} caractères.`;
    const existants = type === 'profil' ? (this.profils() ?? []) : (this.competences() ?? []);
    if (nomEnDouble(nom, existants, idIgnore)) {
      return type === 'profil' ? 'Ce profil existe déjà.' : 'Cette compétence existe déjà.';
    }
    return '';
  }

  private signalerErreur(type: Type, message: string): void {
    (type === 'profil' ? this.erreurProfils : this.erreurCompetences).set(message);
  }

  protected ajouter(type: Type, evenement: Event): void {
    evenement.preventDefault();
    const champ = type === 'profil' ? this.nouveauProfil : this.nouvelleCompetence;
    const nom = champ.value.trim();
    const erreur = this.erreurDeNom(type, nom);
    this.signalerErreur(type, erreur);
    if (erreur) return;
    const creation: Observable<unknown> =
      type === 'profil'
        ? this.profilService.create({ nom, competenceIds: [] })
        : this.competenceService.create({ nom });
    creation.subscribe({
      next: () => champ.setValue(''),
      error: () => this.notifications.erreur(),
    });
  }

  protected commencerEdition(type: Type, id: Id, nom: string): void {
    this.signalerErreur('profil', '');
    this.signalerErreur('competence', '');
    this.nomEdition.setValue(nom);
    this.edition.set({ type, id });
  }

  protected annulerEdition(): void {
    this.edition.set(null);
    this.signalerErreur('profil', '');
    this.signalerErreur('competence', '');
  }

  protected enregistrer(type: Type, id: Id, evenement?: Event): void {
    evenement?.preventDefault();
    const nom = this.nomEdition.value.trim();
    const erreur = this.erreurDeNom(type, nom, id);
    this.signalerErreur(type, erreur);
    if (erreur) return;
    const profil = (this.profils() ?? []).find((p) => p.id === id);
    const competence = (this.competences() ?? []).find((c) => c.id === id);
    const modification: Observable<unknown> | undefined =
      type === 'profil'
        ? profil && this.profilService.update({ ...profil, nom })
        : competence && this.competenceService.update({ ...competence, nom });
    modification?.subscribe({
      next: () => this.edition.set(null),
      error: () => this.notifications.erreur(),
    });
  }

  // --- Compétences d'un profil ------------------------------------------------------------

  private profilParId(id: Id): Profil | undefined {
    return (this.profils() ?? []).find((p) => p.id === id);
  }

  protected associer(profilId: Id, competenceId: Id): void {
    const profil = this.profilParId(profilId);
    if (!profil || profil.competenceIds.includes(competenceId)) return;
    this.profilService.update({ ...profil, competenceIds: [...profil.competenceIds, competenceId] }).subscribe({
      error: () => this.notifications.erreur(),
    });
  }

  protected retirerDuProfil(profil: Profil, competenceId: Id): void {
    this.profilService
      .update({ ...profil, competenceIds: profil.competenceIds.filter((id) => id !== competenceId) })
      .subscribe({ error: () => this.notifications.erreur() });
  }

  protected creerEtAssocier(profilId: Id, saisie: string): void {
    const nom = saisie.trim();
    const erreur = this.erreurDeNom('competence', nom);
    if (erreur) {
      this.notifications.erreur(erreur);
      return;
    }
    this.competenceService
      .create({ nom })
      .pipe(
        switchMap((creee) => {
          const profil = this.profilParId(profilId);
          return profil ? this.profilService.update({ ...profil, competenceIds: [...profil.competenceIds, creee.id] }) : of(null);
        }),
      )
      .subscribe({ error: () => this.notifications.erreur() });
  }

  // --- Suppressions ------------------------------------------------------------------------

  protected supprimerProfil(profil: Profil): void {
    const n = nbPersonnesDuProfil(profil.id, this.personnes() ?? []);
    if (n > 0) {
      this.notifications.erreur(`Ce profil est utilisé par ${n} personne(s).`);
      return;
    }
    this.profilService.delete(profil.id).subscribe({ error: () => this.notifications.erreur() });
  }

  protected supprimerCompetence(competence: Competence): void {
    const personnes = (this.personnes() ?? []).filter((p) => p.competenceIds.includes(competence.id));
    const profils = (this.profils() ?? []).filter((p) => p.competenceIds.includes(competence.id));
    if (personnes.length === 0 && profils.length === 0) {
      this.retirerCompetence(competence, [], []);
      return;
    }
    const message =
      `Cette compétence est attribuée à ${personnes.length} personne(s) et liée à ${profils.length} profil(s). ` +
      'Elle leur sera retirée.';
    confirmer(this.dialog, message).subscribe((ok) => {
      if (ok) this.retirerCompetence(competence, personnes, profils);
    });
  }

  /** Retire la compétence des personnes et des profils concernés, puis du catalogue. */
  private retirerCompetence(competence: Competence, personnes: Personne[], profils: Profil[]): void {
    const sans = (ids: Id[]): Id[] => ids.filter((id) => id !== competence.id);
    concat(
      ...personnes.map((p) => this.personneService.update({ ...p, competenceIds: sans(p.competenceIds) })),
      ...profils.map((p) => this.profilService.update({ ...p, competenceIds: sans(p.competenceIds) })),
      this.competenceService.delete(competence.id),
    )
      .pipe(toArray())
      .subscribe({ error: () => this.notifications.erreur() });
  }
}
