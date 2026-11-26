import { describe, expect, it } from 'vitest';
import { joursEntre } from '../../../core/utils/dates';
import { Parametres } from '../../../core/domain/parametres.model';
import { Personne } from '../../../core/domain/personne.model';
import { Projet } from '../../../core/domain/projet.model';
import { Affectation } from '../../../core/domain/planning.model';
import { DonneesPlanning } from '../planning.model';
import { CriteresPlanning } from './filtres.model';
import { criteresVersParams, filtrerPlanning, paramsVersCriteres } from './filtres.logique';

// Semaine de référence : lundi 2026-11-23 au vendredi 2026-11-27.
const PERIODE = joursEntre('2026-11-23', '2026-11-27');
const PARAMS: Parametres = { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 };

const VIDE: CriteresPlanning = {
  recherche: '', projetIds: [], equipeIds: [], lieuIds: [], profilIds: [], competenceIds: [], charges: [], monPlanning: false,
};
const criteres = (over: Partial<CriteresPlanning> = {}): CriteresPlanning => ({ ...VIDE, ...over });

function personne(over: Partial<Personne>): Personne {
  return {
    id: 'p', nom: 'X', email: 'x@example.test', profilId: 'pr1', competenceIds: [], equipeId: null, lieuId: null,
    heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false, ...over,
  };
}
function projet(id: string): Projet {
  return {
    id, nom: id, client: 'C', couleur: '#000000', chefDeProjetId: null, statut: 'confirme',
    dateDebut: '2026-01-01', dateFin: '2026-12-31', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
  };
}
let seq = 0;
function affectation(over: Partial<Affectation>): Affectation {
  seq++;
  return {
    id: `a${seq}`, personneId: 'p1', projetId: 'projA', phaseId: null, tacheId: null, libelle: null,
    dateDebut: '2026-11-23', dateFin: '2026-11-27', heuresParJour: 4, statut: 'confirmee', note: '', ...over,
  };
}

/*
 * Jeu : Alice (équipe e1, lieu l1, profil pr1, compétence c1) ; Élodie (e1, l2, pr2, c1+c2) ;
 * Chloé (e2, l1, pr2, c2) ; Dan (e2, l2, pr1, aucune compétence).
 * Charges sur la semaine : Alice 7 h/j toute la semaine sauf mardi 9 h = surallocation ;
 * Élodie 7 h/j toute la semaine = normal ; Chloé 1 h/j = sous-utilisation ; Dan rien = sous-utilisation.
 */
function donnees(): DonneesPlanning {
  const personnes = [
    personne({ id: 'p1', nom: 'Alice Martin', email: 'alice@example.test', equipeId: 'e1', lieuId: 'l1', profilId: 'pr1', competenceIds: ['c1'] }),
    personne({ id: 'p2', nom: 'Élodie Durand', email: 'elodie@example.test', equipeId: 'e1', lieuId: 'l2', profilId: 'pr2', competenceIds: ['c1', 'c2'] }),
    personne({ id: 'p3', nom: 'Chloé Petit', email: 'chloe@example.test', equipeId: 'e2', lieuId: 'l1', profilId: 'pr2', competenceIds: ['c2'] }),
    personne({ id: 'p4', nom: 'Dan Roux', email: 'dan@example.test', equipeId: 'e2', lieuId: 'l2', profilId: 'pr1', competenceIds: [] }),
  ];
  const affectations = [
    affectation({ id: 'aA1', personneId: 'p1', projetId: 'projA', dateDebut: '2026-11-23', dateFin: '2026-11-27', heuresParJour: 7 }),
    affectation({ id: 'aA2', personneId: 'p1', projetId: 'projB', dateDebut: '2026-11-24', dateFin: '2026-11-24', heuresParJour: 2 }),
    affectation({ id: 'aE1', personneId: 'p2', projetId: 'projB', dateDebut: '2026-11-23', dateFin: '2026-11-27', heuresParJour: 7 }),
    affectation({ id: 'aC1', personneId: 'p3', projetId: 'projA', dateDebut: '2026-11-23', dateFin: '2026-11-27', heuresParJour: 1 }),
    // Hors période visible : ne compte pas pour le filtre projet.
    affectation({ id: 'aD1', personneId: 'p4', projetId: 'projA', dateDebut: '2026-12-07', dateFin: '2026-12-11', heuresParJour: 3 }),
  ];
  return {
    personnes, projets: [projet('projA'), projet('projB')], profils: [], competences: [],
    affectations, conges: [], joursFeries: [], parametres: PARAMS,
  };
}
const noms = (d: DonneesPlanning): string[] => d.personnes.map((p) => p.nom);

describe('filtrerPlanning (F12-C1)', () => {
  it('F12-C1 sans critère : toutes les personnes et toutes les affectations', () => {
    const d = donnees();
    const r = filtrerPlanning(d, criteres(), PERIODE);
    expect(noms(r)).toEqual(noms(d));
    expect(r.affectations).toEqual(d.affectations);
  });

  it('F12-C1 recherche par nom : insensible à la casse et aux accents', () => {
    expect(noms(filtrerPlanning(donnees(), criteres({ recherche: 'ELODIE' }), PERIODE))).toEqual(['Élodie Durand']);
    expect(noms(filtrerPlanning(donnees(), criteres({ recherche: 'chloe' }), PERIODE))).toEqual(['Chloé Petit']);
    expect(noms(filtrerPlanning(donnees(), criteres({ recherche: 'élo' }), PERIODE))).toEqual(['Élodie Durand']);
  });

  it('F12-C1 recherche : sous-chaîne et espaces autour ignorés', () => {
    expect(noms(filtrerPlanning(donnees(), criteres({ recherche: '  mart ' }), PERIODE))).toEqual(['Alice Martin']);
  });

  it('F12-C1 recherche sans résultat : liste vide (erreur)', () => {
    expect(filtrerPlanning(donnees(), criteres({ recherche: 'zzz' }), PERIODE).personnes).toEqual([]);
  });

  it('F12-C1 filtre équipe', () => {
    expect(noms(filtrerPlanning(donnees(), criteres({ equipeIds: ['e2'] }), PERIODE))).toEqual(['Chloé Petit', 'Dan Roux']);
  });

  it('F12-C1 filtre lieu', () => {
    expect(noms(filtrerPlanning(donnees(), criteres({ lieuIds: ['l1'] }), PERIODE))).toEqual(['Alice Martin', 'Chloé Petit']);
  });

  it('F12-C1 filtre profil', () => {
    expect(noms(filtrerPlanning(donnees(), criteres({ profilIds: ['pr2'] }), PERIODE))).toEqual(['Élodie Durand', 'Chloé Petit']);
  });

  it('F12-C1 filtre compétence (F23-C9) : la personne possède au moins une des compétences', () => {
    expect(noms(filtrerPlanning(donnees(), criteres({ competenceIds: ['c2'] }), PERIODE))).toEqual(['Élodie Durand', 'Chloé Petit']);
  });

  it('F12-C1 filtre statut de charge : surallocation', () => {
    expect(noms(filtrerPlanning(donnees(), criteres({ charges: ['surallocation'] }), PERIODE))).toEqual(['Alice Martin']);
  });

  it('F12-C1 filtre statut de charge : sous-utilisation', () => {
    expect(noms(filtrerPlanning(donnees(), criteres({ charges: ['sous_utilisation'] }), PERIODE))).toEqual(['Chloé Petit', 'Dan Roux']);
  });

  it('F12-C1 filtre statut de charge : normal', () => {
    expect(noms(filtrerPlanning(donnees(), criteres({ charges: ['normal'] }), PERIODE))).toEqual(['Élodie Durand']);
  });

  it('F12-C1 le statut de charge est évalué sur la période fournie (hors période : sous-utilisation)', () => {
    const semaineSuivante = joursEntre('2026-11-30', '2026-12-04');
    expect(noms(filtrerPlanning(donnees(), criteres({ charges: ['surallocation'] }), semaineSuivante))).toEqual([]);
  });

  it('F12-C1 un ctx fourni est utilisé pour le calcul de charge', () => {
    const d = donnees();
    const ctx = { parametres: PARAMS, joursFeries: [], conges: [], affectations: [] };
    // Sans affectation dans le contexte, tout le monde est en sous-utilisation.
    expect(filtrerPlanning(d, criteres({ charges: ['sous_utilisation'] }), PERIODE, ctx).personnes).toHaveLength(4);
  });

  it('F12-C1 OU entre valeurs d\'un même filtre', () => {
    expect(noms(filtrerPlanning(donnees(), criteres({ equipeIds: ['e1', 'e2'] }), PERIODE))).toHaveLength(4);
    expect(noms(filtrerPlanning(donnees(), criteres({ charges: ['surallocation', 'normal'] }), PERIODE))).toEqual(['Alice Martin', 'Élodie Durand']);
  });

  it('F12-C1 ET entre filtres de types différents', () => {
    expect(noms(filtrerPlanning(donnees(), criteres({ equipeIds: ['e1'], lieuIds: ['l1'] }), PERIODE))).toEqual(['Alice Martin']);
    expect(noms(filtrerPlanning(donnees(), criteres({ equipeIds: ['e2'], profilIds: ['pr2'], competenceIds: ['c2'] }), PERIODE))).toEqual(['Chloé Petit']);
    expect(noms(filtrerPlanning(donnees(), criteres({ recherche: 'dan', charges: ['surallocation'] }), PERIODE))).toEqual([]);
  });

  it('F12-C1 ne mute pas les données d\'entrée', () => {
    const d = donnees();
    const avant = JSON.stringify(d);
    filtrerPlanning(d, criteres({ projetIds: ['projA'], equipeIds: ['e1'] }), PERIODE);
    expect(JSON.stringify(d)).toBe(avant);
  });
});

describe('filtrerPlanning, filtre projet (F12-C2)', () => {
  it('F12-C2 ne garde que les personnes ayant au moins une affectation du projet dans la période', () => {
    const r = filtrerPlanning(donnees(), criteres({ projetIds: ['projA'] }), PERIODE);
    // Dan n'a une affectation projA qu'en décembre : exclu.
    expect(noms(r)).toEqual(['Alice Martin', 'Chloé Petit']);
  });

  it('F12-C2 ne montre que les affectations de ce projet', () => {
    const r = filtrerPlanning(donnees(), criteres({ projetIds: ['projA'] }), PERIODE);
    expect(r.affectations.every((a) => a.projetId === 'projA')).toBe(true);
    expect(r.affectations.map((a) => a.id)).toContain('aA1');
    expect(r.affectations.map((a) => a.id)).toContain('aC1');
    expect(r.affectations.map((a) => a.id)).not.toContain('aA2');
    expect(r.affectations.map((a) => a.id)).not.toContain('aE1');
  });

  it('F12-C2 plusieurs projets : OU entre projets', () => {
    const r = filtrerPlanning(donnees(), criteres({ projetIds: ['projA', 'projB'] }), PERIODE);
    expect(noms(r)).toEqual(['Alice Martin', 'Élodie Durand', 'Chloé Petit']);
  });

  it('F12-C2 projet sans affectation dans la période : aucune personne (erreur)', () => {
    const r = filtrerPlanning(donnees(), criteres({ projetIds: ['inconnu'] }), PERIODE);
    expect(r.personnes).toEqual([]);
    expect(r.affectations).toEqual([]);
  });

  it('F12-C2 une affectation à cheval sur la période compte (limite : fin = premier jour)', () => {
    const d = donnees();
    d.affectations.push(affectation({ id: 'aD2', personneId: 'p4', projetId: 'projA', dateDebut: '2026-11-16', dateFin: '2026-11-23' }));
    expect(noms(filtrerPlanning(d, criteres({ projetIds: ['projA'] }), PERIODE))).toContain('Dan Roux');
  });

  it('F12-C2 se combine en ET avec les autres filtres', () => {
    const r = filtrerPlanning(donnees(), criteres({ projetIds: ['projA'], equipeIds: ['e2'] }), PERIODE);
    expect(noms(r)).toEqual(['Chloé Petit']);
  });
});

describe('filtrerPlanning, Mon planning (F12-C3)', () => {
  it('F12-C3 ne garde que la personne dont l\'e-mail est celui de l\'utilisateur connecté', () => {
    const r = filtrerPlanning(donnees(), criteres({ monPlanning: true }), PERIODE, undefined, 'chloe@example.test');
    expect(noms(r)).toEqual(['Chloé Petit']);
  });

  it('F12-C3 le rapprochement ignore la casse de l\'e-mail', () => {
    const r = filtrerPlanning(donnees(), criteres({ monPlanning: true }), PERIODE, undefined, 'Chloe@Example.TEST');
    expect(noms(r)).toEqual(['Chloé Petit']);
  });

  it('F12-C3 aucune personne ne correspond à l\'e-mail : liste vide (erreur)', () => {
    expect(filtrerPlanning(donnees(), criteres({ monPlanning: true }), PERIODE, undefined, 'inconnu@example.test').personnes).toEqual([]);
  });

  it('F12-C3 sans utilisateur connecté : liste vide', () => {
    expect(filtrerPlanning(donnees(), criteres({ monPlanning: true }), PERIODE).personnes).toEqual([]);
  });

  it('F12-C3 monPlanning désactivé : l\'e-mail est ignoré', () => {
    expect(filtrerPlanning(donnees(), criteres(), PERIODE, undefined, 'chloe@example.test').personnes).toHaveLength(4);
  });

  it('F12-C3 se combine en ET avec les autres filtres', () => {
    const r = filtrerPlanning(donnees(), criteres({ monPlanning: true, equipeIds: ['e1'] }), PERIODE, undefined, 'chloe@example.test');
    expect(r.personnes).toEqual([]);
  });
});

describe('criteresVersParams / paramsVersCriteres (F12-C4)', () => {
  it('F12-C4 critères vides : aucun paramètre (critères vides omis)', () => {
    expect(criteresVersParams(VIDE)).toEqual({});
  });

  it('F12-C4 listes en valeurs séparées par des virgules, clés q, projets, equipes, lieux, profils, competences, charges, moi', () => {
    const p = criteresVersParams(criteres({
      recherche: 'ali', projetIds: ['p1', 'p2'], equipeIds: ['e1'], lieuIds: ['l1', 'l2'], profilIds: ['pr1'],
      competenceIds: ['c1', 'c2', 'c3'], charges: ['surallocation', 'normal'], monPlanning: true,
    }));
    expect(p).toEqual({
      q: 'ali', projets: 'p1,p2', equipes: 'e1', lieux: 'l1,l2', profils: 'pr1',
      competences: 'c1,c2,c3', charges: 'surallocation,normal', moi: '1',
    });
  });

  it('F12-C4 seuls les critères renseignés sont écrits', () => {
    expect(criteresVersParams(criteres({ equipeIds: ['e1'] }))).toEqual({ equipes: 'e1' });
    expect(criteresVersParams(criteres({ monPlanning: true }))).toEqual({ moi: '1' });
  });

  it('F12-C4 paramsVersCriteres sans paramètre : critères vides', () => {
    expect(paramsVersCriteres({})).toEqual(VIDE);
  });

  it('F12-C4 aller-retour sans perte', () => {
    const c = criteres({
      recherche: 'élodie d', projetIds: ['p1', 'p2'], equipeIds: ['e1'], lieuIds: ['l1', 'l2'], profilIds: ['pr1'],
      competenceIds: ['c1', 'c2'], charges: ['sous_utilisation', 'normal'], monPlanning: true,
    });
    expect(paramsVersCriteres(criteresVersParams(c))).toEqual(c);
    expect(paramsVersCriteres(criteresVersParams(VIDE))).toEqual(VIDE);
  });

  it('F12-C4 aller-retour : recherche contenant virgule et espaces conservée', () => {
    const c = criteres({ recherche: 'Durand, Élodie' });
    expect(paramsVersCriteres(criteresVersParams(c))).toEqual(c);
  });

  it('F12-C4 valeurs de charge inconnues ignorées au rechargement (erreur)', () => {
    expect(paramsVersCriteres({ charges: 'normal,bidon' }).charges).toEqual(['normal']);
  });

  it('F12-C4 paramètres inconnus ignorés, moi différent de 1 : faux', () => {
    const c = paramsVersCriteres({ truc: 'x', moi: '0' });
    expect(c).toEqual(VIDE);
  });
});
