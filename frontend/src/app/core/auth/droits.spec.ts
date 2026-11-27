import { devientChefALaCreation, estChefDe, ficheDe, peut, peutSaisirPour, rolePrincipal } from './droits';
import { Personne } from '../domain/personne.model';

const admin = { roles: ['Admin', 'ProjectManager'] };
const chef = { roles: ['ProjectManager'] };
const membre = { roles: ['Member'] };
const moi = { id: 'p-camille' };
const sonProjet = { chefDeProjetId: 'p-camille' };
const autreProjet = { chefDeProjetId: 'p-alice' };

describe('F24 matrice des droits', () => {
  it('F24-C2 cumul des rôles : Admin l emporte, rôle inconnu ou absent = Member', () => {
    expect(rolePrincipal(admin)).toBe('Admin');
    expect(rolePrincipal(chef)).toBe('ProjectManager');
    expect(rolePrincipal({ roles: ['Inconnu'] })).toBe('Member');
    expect(rolePrincipal(null)).toBe('Member');
  });

  it('F24-C1 l Admin peut tout', () => {
    for (const a of ['voir_montants', 'modifier_projet', 'creer_projet', 'saisir_pour_autrui', 'approuver_conges', 'gerer_referentiels', 'acceder_parametres', 'gerer_modeles'] as const) {
      expect(peut(admin, a, { projet: autreProjet, moi: null })).toBe(true);
    }
  });

  it('F24-C3 un chef de projet ne modifie que ses projets', () => {
    expect(peut(chef, 'modifier_projet', { projet: sonProjet, moi })).toBe(true);
    expect(peut(chef, 'modifier_projet', { projet: autreProjet, moi })).toBe(false);
    expect(peut(chef, 'modifier_projet', { projet: sonProjet, moi: null })).toBe(false);
    expect(estChefDe(null, moi)).toBe(false);
  });

  it('F24-C1 un chef de projet voit les montants, crée des projets, approuve les congés, gère les modèles, sans Paramètres ni référentiels', () => {
    expect(peut(chef, 'voir_montants')).toBe(true);
    expect(peut(chef, 'creer_projet')).toBe(true);
    expect(peut(chef, 'approuver_conges')).toBe(true);
    expect(peut(chef, 'gerer_modeles')).toBe(true);
    expect(peut(chef, 'acceder_parametres')).toBe(false);
    expect(peut(chef, 'gerer_referentiels')).toBe(false);
    expect(peut(chef, 'saisir_pour_autrui')).toBe(false);
  });

  it('F24-C4 un membre ne peut rien modifier et ne voit aucun montant, mais saisit pour lui-même', () => {
    for (const a of ['voir_montants', 'modifier_projet', 'creer_projet', 'saisir_pour_autrui', 'approuver_conges', 'gerer_referentiels', 'acceder_parametres', 'gerer_modeles'] as const) {
      expect(peut(membre, a, { projet: sonProjet, moi })).toBe(false);
    }
    expect(peutSaisirPour(membre, moi, 'p-camille')).toBe(true);
    expect(peutSaisirPour(membre, moi, 'p-autre')).toBe(false);
    expect(peutSaisirPour(admin, null, 'p-autre')).toBe(true);
  });

  it('F24-C1 créer une affectation et voir les données de l équipe : Admin et chef de projet, pas le membre', () => {
    for (const a of ['creer_affectation', 'voir_donnees_equipe'] as const) {
      expect(peut(admin, a)).toBe(true);
      expect(peut(chef, a)).toBe(true);
      expect(peut(membre, a)).toBe(false);
    }
  });

  it('F24-C3 seul un chef de projet non administrateur devient chef par défaut à la création', () => {
    expect(devientChefALaCreation(chef)).toBe(true);
    expect(devientChefALaCreation(admin)).toBe(false);
    expect(devientChefALaCreation(membre)).toBe(false);
  });

  it('F24-C3 fiche de l utilisateur rapprochée par e-mail sans tenir compte de la casse', () => {
    const personnes = [{ id: 'x', email: 'Camille.Lefevre@contoso.test' }] as Personne[];
    expect(ficheDe({ email: 'camille.lefevre@contoso.test' }, personnes)?.id).toBe('x');
    expect(ficheDe({ email: 'inconnu@contoso.test' }, personnes)).toBeNull();
    expect(ficheDe(null, personnes)).toBeNull();
  });
});
