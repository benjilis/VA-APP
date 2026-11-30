import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { Observable } from 'rxjs';
import {
  Compte,
  LIBELLE_ROLE_COMPTE,
  MESSAGE_MOT_DE_PASSE_COURT,
  MOT_DE_PASSE_MIN,
  ROLES_COMPTE,
  RoleCompte,
} from '../../../core/domain/compte.model';
import { NotificationService } from '../../../core/notifications/notification.service';
import { CompteService } from '../../../core/services/compte.service';
import { PersonneService } from '../../../core/services/personne.service';

type Edition =
  | { type: 'creation' }
  | { type: 'modification'; compte: Compte }
  | { type: 'reinitialisation'; compte: Compte };

interface ValeursFormulaire {
  identifiant: string;
  motDePasse: string;
  role: RoleCompte;
  personneId: string;
  actif: boolean;
}

const IDENTIFIANT_MAX = 100;
const MESSAGE_IDENTIFIANT = 'Saisissez un identifiant.';

/** Onglet « Comptes » des paramètres (mode api, admin) : création, modification et réinitialisation du mot de passe. */
@Component({
  selector: 'app-parametres-comptes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule],
  template: `
    <div class="entete">
      <h2 class="titre">Comptes de connexion</h2>
      <button matButton="filled" type="button" (click)="ouvrirCreation()">Nouveau compte</button>
    </div>

    @if (edition(); as ed) {
      <form class="panneau" [formGroup]="form" (ngSubmit)="enregistrer()" novalidate [attr.aria-label]="titreFormulaire()">
        <h3 class="sous-titre">{{ titreFormulaire() }}</h3>
        <div class="champs">
          @if (ed.type === 'creation') {
            <label class="champ">
              <span>Identifiant</span>
              <input type="text" formControlName="identifiant" data-testid="compte-identifiant" autocomplete="off" autocapitalize="none" spellcheck="false" />
              @if (erreurs().identifiant; as m) { <span class="champ-erreur">{{ m }}</span> }
            </label>
          }
          @if (ed.type !== 'modification') {
            <label class="champ">
              <span>{{ ed.type === 'creation' ? 'Mot de passe provisoire' : 'Nouveau mot de passe provisoire' }}</span>
              <input
                type="password"
                formControlName="motDePasse"
                [attr.data-testid]="ed.type === 'creation' ? 'compte-mot-de-passe' : 'compte-nouveau-mot-de-passe'"
                autocomplete="new-password"
              />
              @if (erreurs().motDePasse; as m) { <span class="champ-erreur">{{ m }}</span> }
              <span class="aide">La personne devra le changer à sa prochaine connexion.</span>
            </label>
          }
          @if (ed.type !== 'reinitialisation') {
            <label class="champ">
              <span>Rôle</span>
              <select formControlName="role" data-testid="compte-role">
                @for (r of roles; track r) {
                  <option [value]="r">{{ libelleRole(r) }}</option>
                }
              </select>
            </label>
            <label class="champ">
              <span>Fiche personne liée</span>
              <select formControlName="personneId" data-testid="compte-personne">
                <option value="">Aucune fiche</option>
                @for (p of personnes(); track p.id) {
                  <option [value]="p.id">{{ p.nom }}</option>
                }
              </select>
            </label>
          }
          @if (ed.type === 'modification') {
            <label class="case">
              <input type="checkbox" formControlName="actif" data-testid="compte-actif" />
              <span>Compte actif (peut se connecter)</span>
            </label>
          }
        </div>
        @if (erreurServeur(); as m) { <p class="erreur" role="alert">{{ m }}</p> }
        <div class="actions">
          <button matButton="filled" type="submit" [disabled]="enCours()">Enregistrer</button>
          <button matButton type="button" (click)="fermer()">Annuler</button>
        </div>
      </form>
    }

    <table class="table">
      <caption class="sr-seul">Comptes de connexion</caption>
      <thead>
        <tr>
          <th scope="col">Identifiant</th>
          <th scope="col">Rôle</th>
          <th scope="col">Fiche liée</th>
          <th scope="col">État</th>
          <th scope="col"><span class="sr-seul">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        @for (c of lignes(); track c.compte.id) {
          <tr data-testid="compte">
            <th scope="row" class="identifiant">
              {{ c.compte.identifiant }}
              @if (c.compte.doitChangerMotDePasse) { <span class="puce">Mot de passe provisoire</span> }
            </th>
            <td>{{ libelleRole(c.compte.role) }}</td>
            <td>{{ c.fiche }}</td>
            <td [class.inactif]="!c.compte.actif">{{ c.compte.actif ? 'Actif' : 'Inactif' }}</td>
            <td class="ligne-actions">
              <button matButton type="button" (click)="ouvrirModification(c.compte)">Modifier</button>
              <button matButton type="button" (click)="ouvrirReinitialisation(c.compte)">Réinitialiser le mot de passe</button>
            </td>
          </tr>
        } @empty {
          <tr><td colspan="5" class="vide">Aucun compte. Créez le premier avec « Nouveau compte ».</td></tr>
        }
      </tbody>
    </table>
  `,
  styles: `
    .entete { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--pl-espace-3); }
    .titre { margin: 0; font: var(--mat-sys-title-large); }
    .sous-titre { margin: 0 0 var(--pl-espace-3); font: var(--mat-sys-title-medium); }
    .panneau { margin-bottom: var(--pl-espace-4); padding: var(--pl-espace-4); background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-left: 3px solid var(--pl-accent); border-radius: var(--pl-rayon-m); }
    .champs { display: flex; flex-wrap: wrap; gap: var(--pl-espace-3); align-items: flex-start; }
    .champ { display: grid; gap: 4px; min-width: 220px; font: var(--mat-sys-label-large); }
    .champ input, .champ select { height: 36px; padding: 0 8px; border: 1px solid var(--pl-encre-2); border-radius: var(--pl-rayon-s); background: var(--pl-surface); color: inherit; font: var(--mat-sys-body-medium); }
    .champ input:focus-visible, .champ select:focus-visible, .case input:focus-visible { outline: 2px solid var(--pl-accent); outline-offset: 1px; }
    .aide { color: var(--pl-encre-2); font: var(--mat-sys-body-small); }
    .champ-erreur, .erreur { color: var(--pl-surcharge); font: var(--mat-sys-body-small); }
    .erreur { margin: var(--pl-espace-3) 0 0; font: var(--mat-sys-body-medium); }
    .case { display: flex; align-items: center; gap: 8px; align-self: center; padding-top: 18px; }
    .actions { display: flex; gap: var(--pl-espace-2); margin-top: var(--pl-espace-3); }
    .table { width: 100%; border-collapse: collapse; background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    .table th, .table td { padding: 6px 12px; text-align: left; border-bottom: 1px solid var(--pl-bordure); font: var(--mat-sys-body-medium); }
    .table thead th { color: var(--pl-encre-2); font: var(--mat-sys-label-large); }
    .table tbody tr:last-child > * { border-bottom: 0; }
    .identifiant { font-weight: 600; }
    .puce { margin-left: 8px; padding: 1px 8px; border-radius: 10px; background: var(--pl-alerte-fond); color: var(--pl-alerte-texte); font-size: 12px; font-weight: 500; }
    .inactif { color: var(--pl-encre-2); }
    .ligne-actions { display: flex; justify-content: flex-end; gap: 4px; }
    .vide { padding: 16px 12px; color: var(--pl-encre-2); }
    .sr-seul { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  `,
})
export class ParametresComptes {
  private readonly comptes = inject(CompteService);
  private readonly notifications = inject(NotificationService);

  protected readonly roles = ROLES_COMPTE;
  protected readonly personnes = toSignal(inject(PersonneService).watchAll(), { initialValue: [] });
  private readonly liste = toSignal(this.comptes.watchAll(), { initialValue: [] as Compte[] });

  /** Chaque compte avec le nom de sa fiche liée (« — » sans fiche). */
  protected readonly lignes = computed(() => {
    const noms = new Map(this.personnes().map((p) => [p.id, p.nom]));
    return this.liste().map((compte) => ({
      compte,
      fiche: (compte.personneId && noms.get(compte.personneId)) || '—',
    }));
  });

  protected readonly edition = signal<Edition | null>(null);
  protected readonly erreurs = signal<{ identifiant?: string; motDePasse?: string }>({});
  protected readonly erreurServeur = signal<string | null>(null);
  protected readonly enCours = signal(false);

  protected readonly form = new FormGroup({
    identifiant: new FormControl('', { nonNullable: true }),
    motDePasse: new FormControl('', { nonNullable: true }),
    role: new FormControl<RoleCompte>('membre', { nonNullable: true }),
    personneId: new FormControl('', { nonNullable: true }),
    actif: new FormControl(true, { nonNullable: true }),
  });

  protected readonly titreFormulaire = computed(() => {
    const ed = this.edition();
    if (ed?.type === 'creation') return 'Nouveau compte';
    if (ed?.type === 'modification') return `Modifier le compte ${ed.compte.identifiant}`;
    if (ed?.type === 'reinitialisation') return `Réinitialiser le mot de passe de ${ed.compte.identifiant}`;
    return '';
  });

  protected libelleRole(role: RoleCompte): string {
    return LIBELLE_ROLE_COMPTE[role];
  }

  protected ouvrirCreation(): void {
    this.ouvrir({ type: 'creation' }, { identifiant: '', motDePasse: '', role: 'membre', personneId: '', actif: true });
  }

  protected ouvrirModification(compte: Compte): void {
    this.ouvrir(
      { type: 'modification', compte },
      { identifiant: compte.identifiant, motDePasse: '', role: compte.role, personneId: compte.personneId ?? '', actif: compte.actif },
    );
  }

  protected ouvrirReinitialisation(compte: Compte): void {
    this.ouvrir(
      { type: 'reinitialisation', compte },
      { identifiant: compte.identifiant, motDePasse: '', role: compte.role, personneId: compte.personneId ?? '', actif: compte.actif },
    );
  }

  protected fermer(): void {
    this.edition.set(null);
  }

  protected enregistrer(): void {
    const ed = this.edition();
    if (!ed || this.enCours()) return;
    const v = this.form.getRawValue();
    const erreurs: { identifiant?: string; motDePasse?: string } = {};
    if (ed.type === 'creation' && (v.identifiant.trim() === '' || v.identifiant.trim().length > IDENTIFIANT_MAX)) {
      erreurs.identifiant = v.identifiant.trim() === '' ? MESSAGE_IDENTIFIANT : `Saisissez au plus ${IDENTIFIANT_MAX} caractères.`;
    }
    if (ed.type !== 'modification' && v.motDePasse.length < MOT_DE_PASSE_MIN) erreurs.motDePasse = MESSAGE_MOT_DE_PASSE_COURT;
    this.erreurs.set(erreurs);
    this.erreurServeur.set(null);
    if (Object.keys(erreurs).length > 0) return;

    const personneId = v.personneId === '' ? null : v.personneId;
    if (ed.type === 'creation') {
      this.appliquer(
        this.comptes.create({ identifiant: v.identifiant.trim(), motDePasse: v.motDePasse, role: v.role, personneId }),
        'Compte créé.',
      );
    } else if (ed.type === 'modification') {
      this.appliquer(this.comptes.update(ed.compte.id, { role: v.role, personneId, actif: v.actif }), 'Compte modifié.');
    } else {
      this.appliquer(this.comptes.reinitialiser(ed.compte.id, v.motDePasse), 'Mot de passe réinitialisé.');
    }
  }

  private ouvrir(edition: Edition, valeurs: ValeursFormulaire): void {
    this.form.reset(valeurs);
    this.erreurs.set({});
    this.erreurServeur.set(null);
    this.edition.set(edition);
  }

  private appliquer(ecriture: Observable<unknown>, messageSucces: string): void {
    this.enCours.set(true);
    ecriture.subscribe({
      next: () => {
        this.enCours.set(false);
        this.notifications.succes(messageSucces);
        this.fermer();
      },
      error: (e: unknown) => {
        this.enCours.set(false);
        this.erreurServeur.set(e instanceof Error ? e.message : 'Une erreur est survenue. Réessayez.');
      },
    });
  }
}
