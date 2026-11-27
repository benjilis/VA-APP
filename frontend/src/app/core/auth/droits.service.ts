import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Id } from '../domain/commun.model';
import { Personne } from '../domain/personne.model';
import { Projet } from '../domain/projet.model';
import { PersonneService } from '../services/personne.service';
import { AuthService } from './auth.service';
import { ActionDroit, LIBELLE_ROLE, devientChefALaCreation, ficheDe, peut, peutSaisirPour, rolePrincipal } from './droits';

/** F24 — Droits de l'utilisateur connecté, réactifs (signals). À injecter dans les composants. */
@Injectable({ providedIn: 'root' })
export class DroitsService {
  private readonly auth = inject(AuthService);
  private readonly personnes = toSignal(inject(PersonneService).watchAll(), { initialValue: [] as Personne[] });

  readonly role = computed(() => rolePrincipal(this.auth.user()));
  readonly libelleRole = computed(() => LIBELLE_ROLE[this.role()]);
  /** Fiche Personne de l'utilisateur connecté (null si aucune). */
  readonly moi = computed(() => ficheDe(this.auth.user(), this.personnes()));

  readonly voirMontants = computed(() => peut(this.auth.user(), 'voir_montants'));
  readonly creerProjet = computed(() => peut(this.auth.user(), 'creer_projet'));
  readonly approuverConges = computed(() => peut(this.auth.user(), 'approuver_conges'));
  readonly gererReferentiels = computed(() => peut(this.auth.user(), 'gerer_referentiels'));
  readonly accederParametres = computed(() => peut(this.auth.user(), 'acceder_parametres'));
  readonly gererModeles = computed(() => peut(this.auth.user(), 'gerer_modeles'));
  readonly creerAffectation = computed(() => peut(this.auth.user(), 'creer_affectation'));
  readonly voirDonneesEquipe = computed(() => peut(this.auth.user(), 'voir_donnees_equipe'));
  readonly devientChefALaCreation = computed(() => devientChefALaCreation(this.auth.user()));

  peut(action: ActionDroit, projet?: Pick<Projet, 'chefDeProjetId'> | null): boolean {
    return peut(this.auth.user(), action, { projet, moi: this.moi() });
  }

  modifierProjet(projet: Pick<Projet, 'chefDeProjetId'> | null | undefined): boolean {
    return this.peut('modifier_projet', projet ?? null);
  }

  saisirPour(personneId: Id): boolean {
    return peutSaisirPour(this.auth.user(), this.moi(), personneId);
  }
}
