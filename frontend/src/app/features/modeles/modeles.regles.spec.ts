import { MODELE_NOM_MAX } from '../../core/domain/constantes';
import { Jalon, Phase, Projet, Tache } from '../../core/domain/projet.model';
import { ModeleProjet } from '../../core/domain/modele.model';
import { ajouterJours } from '../../core/utils/dates';
import { modeleDepuisProjet, nomModeleEnDouble, nomModeleValide, projetDepuisModele } from './modeles.regles';

/*
 * API imposée (features/modeles/modeles.regles.ts), fonctions pures :
 *  - modeleDepuisProjet(projet, phases, jalons, taches, nom, description): Omit<ModeleProjet,'id'>
 *      ordre des phases, jalons et tâches conservé ; clés locales uniques générées ; décalage = jours calendaires depuis projet.dateDebut ;
 *      durée = fin − début + 1 ; dureeJours = durée inclusive du projet ; personneId, projetId, ids et dates jamais copiés.
 *  - projetDepuisModele(modele, dateDebut): ProjetGenere
 *      { dateFin, phases: (Omit<Phase,'id'|'projetId'> & { cle })[],
 *        jalons: Omit<Jalon,'id'|'projetId'>[]  (statut 'a_venir'),
 *        taches: { cle, phaseCle, predecesseurCles, nom, personneId: null, dateDebut, dateFin, heuresEstimees, statut: 'a_faire' }[] }
 *      Les clés sont celles du modèle. dateFin = dateDebut + dureeJours − 1.
 *  - nomModeleEnDouble(nom, modeles, idExclu?): boolean ; nomModeleValide(nom): boolean (non vide après trim, ≤ MODELE_NOM_MAX).
 */

const projet: Projet = {
  id: 'p', nom: 'Projet', client: 'C', couleur: '#000000', chefDeProjetId: 'chef', statut: 'confirme',
  dateDebut: '2027-03-01', dateFin: '2027-03-20', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
};
const phases: Phase[] = [
  { id: 'a', projetId: 'p', nom: 'Conception', dateDebut: '2027-03-01', dateFin: '2027-03-10', couleur: '#111111', budgetHeures: 40 },
  { id: 'b', projetId: 'p', nom: 'Réalisation', dateDebut: '2027-03-11', dateFin: '2027-03-20', couleur: '#222222', budgetHeures: null },
];
const jalons: Jalon[] = [
  { id: 'j1', projetId: 'p', nom: 'Validation', date: '2027-03-10', statut: 'atteint' },
  { id: 'j2', projetId: 'p', nom: 'Livraison', date: '2027-03-20', statut: 'a_venir' },
];
const tache = (o: Partial<Tache> & Pick<Tache, 'id' | 'nom' | 'dateDebut' | 'dateFin'>): Tache => ({
  projetId: 'p', phaseId: null, personneId: 'pers-secrete', heuresEstimees: 8, statut: 'terminee', predecesseurIds: [], ...o,
});
const taches: Tache[] = [
  tache({ id: 't1', nom: 'Cadrage', phaseId: 'a', dateDebut: '2027-03-01', dateFin: '2027-03-03', heuresEstimees: 8 }),
  tache({ id: 't2', nom: 'Maquettes', phaseId: 'a', dateDebut: '2027-03-04', dateFin: '2027-03-10', heuresEstimees: 16, predecesseurIds: ['t1'] }),
  tache({ id: 't3', nom: 'Développement', phaseId: 'b', dateDebut: '2027-03-11', dateFin: '2027-03-20', heuresEstimees: 80, predecesseurIds: ['t2'] }),
  tache({ id: 't4', nom: 'Recette', phaseId: null, dateDebut: '2027-03-18', dateFin: '2027-03-20', heuresEstimees: 12, predecesseurIds: ['t3', 't1'] }),
];

const modele = (o: Partial<ModeleProjet> = {}): ModeleProjet => ({
  id: 'm1', nom: 'Site web', description: 'd', dureeJours: 20,
  phases: [
    { cle: 'ph1', nom: 'Conception', couleur: '#111111', decalageJours: 0, dureeJours: 10, budgetHeures: 40 },
    { cle: 'ph2', nom: 'Réalisation', couleur: '#222222', decalageJours: 10, dureeJours: 10, budgetHeures: null },
  ],
  jalons: [{ nom: 'Validation', decalageJours: 9 }, { nom: 'Livraison', decalageJours: 19 }],
  taches: [
    { cle: 't1', nom: 'Cadrage', phaseCle: 'ph1', decalageJours: 0, dureeJours: 3, heuresEstimees: 8, predecesseurCles: [] },
    { cle: 't2', nom: 'Maquettes', phaseCle: 'ph1', decalageJours: 3, dureeJours: 7, heuresEstimees: 16, predecesseurCles: ['t1'] },
    { cle: 't3', nom: 'Développement', phaseCle: 'ph2', decalageJours: 10, dureeJours: 10, heuresEstimees: 80, predecesseurCles: ['t2'] },
    { cle: 't4', nom: 'Recette', phaseCle: null, decalageJours: 17, dureeJours: 3, heuresEstimees: 12, predecesseurCles: ['t3'] },
  ],
  ...o,
});

describe('MODELE_NOM_MAX', () => {
  it('F29-C1 vaut 200', () => expect(MODELE_NOM_MAX).toBe(200));
});

describe('modeleDepuisProjet', () => {
  const m = modeleDepuisProjet(projet, phases, jalons, taches, 'Mon modèle', 'Une description');

  it('F29-C1 reprend nom et description, sans id', () => {
    expect(m.nom).toBe('Mon modèle');
    expect(m.description).toBe('Une description');
    expect('id' in m).toBe(false);
  });

  it('F29-C2 dureeJours = durée inclusive du projet (20)', () => expect(m.dureeJours).toBe(20));

  it('F29-C2 phases : décalage depuis le début du projet, durée inclusive, couleur et budget conservés', () => {
    expect(m.phases.map((p) => [p.nom, p.decalageJours, p.dureeJours, p.couleur, p.budgetHeures])).toEqual([
      ['Conception', 0, 10, '#111111', 40],
      ['Réalisation', 10, 10, '#222222', null],
    ]);
  });

  it('F29-C2 jalons : décalage en jours', () => {
    expect(m.jalons).toEqual([{ nom: 'Validation', decalageJours: 9 }, { nom: 'Livraison', decalageJours: 19 }]);
  });

  it('F29-C2 tâches : décalage, durée, heures, phase en clé locale', () => {
    expect(m.taches.map((t) => [t.nom, t.decalageJours, t.dureeJours, t.heuresEstimees])).toEqual([
      ['Cadrage', 0, 3, 8], ['Maquettes', 3, 7, 16], ['Développement', 10, 10, 80], ['Recette', 17, 3, 12],
    ]);
    expect(m.taches[0].phaseCle).toBe(m.phases[0].cle);
    expect(m.taches[1].phaseCle).toBe(m.phases[0].cle);
    expect(m.taches[2].phaseCle).toBe(m.phases[1].cle);
    expect(m.taches[3].phaseCle).toBeNull();
  });

  it('F29-C2 dépendances converties en clés locales de tâches', () => {
    const cles = m.taches.map((t) => t.cle);
    expect(new Set(cles).size).toBe(4);
    expect(m.taches[0].predecesseurCles).toEqual([]);
    expect(m.taches[1].predecesseurCles).toEqual([cles[0]]);
    expect(m.taches[2].predecesseurCles).toEqual([cles[1]]);
    expect(m.taches[3].predecesseurCles).toEqual([cles[2], cles[0]]);
  });

  it('F29-C1 clés de phases uniques', () => {
    expect(new Set(m.phases.map((p) => p.cle)).size).toBe(2);
  });

  it('F29-C2 aucune personne, aucun id source, aucune date stockée', () => {
    const json = JSON.stringify(m);
    expect(json).not.toContain('pers-secrete');
    expect(json).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(json).not.toContain('"personneId"');
    expect(json).not.toContain('"projetId"');
  });

  it('F29-C2 cas limite : projet sans phase ni tâche ni jalon donne un modèle vide de durée correcte', () => {
    const v = modeleDepuisProjet({ ...projet, dateFin: '2027-03-01' }, [], [], [], 'Vide', '');
    expect(v.dureeJours).toBe(1);
    expect(v.phases).toEqual([]);
    expect(v.jalons).toEqual([]);
    expect(v.taches).toEqual([]);
  });

  it('F29-C2 cas limite : décalages calendaires à cheval sur un changement de mois', () => {
    const p = { ...projet, dateDebut: '2027-02-25', dateFin: '2027-03-06' };
    const v = modeleDepuisProjet(p, [], [{ ...jalons[0], date: '2027-03-02' }], [], 'x', '');
    expect(v.dureeJours).toBe(10);
    expect(v.jalons[0].decalageJours).toBe(5);
  });
});

describe('projetDepuisModele', () => {
  it('F29-C3 dateFin = dateDebut + dureeJours − 1', () => {
    expect(projetDepuisModele(modele(), '2027-03-01').dateFin).toBe('2027-03-20');
    expect(projetDepuisModele(modele(), '2027-03-01').dateFin).toBe(ajouterJours('2027-03-01', 19));
  });

  it('F29-C3 phases : dates = début + décalage, fin inclusive, clés du modèle, couleur et budget conservés', () => {
    const r = projetDepuisModele(modele(), '2027-03-01');
    expect(r.phases.map((p) => [p.cle, p.nom, p.dateDebut, p.dateFin, p.couleur, p.budgetHeures])).toEqual([
      ['ph1', 'Conception', '2027-03-01', '2027-03-10', '#111111', 40],
      ['ph2', 'Réalisation', '2027-03-11', '2027-03-20', '#222222', null],
    ]);
  });

  it('F29-C3 jalons : date = début + décalage, statut « a_venir »', () => {
    const r = projetDepuisModele(modele(), '2027-03-01');
    expect(r.jalons).toEqual([
      { nom: 'Validation', date: '2027-03-10', statut: 'a_venir' },
      { nom: 'Livraison', date: '2027-03-20', statut: 'a_venir' },
    ]);
  });

  it('F29-C3 tâches : dates calculées, statut « a_faire », sans personne, phase et prédécesseurs en clés', () => {
    const r = projetDepuisModele(modele(), '2027-03-01');
    expect(r.taches.map((t) => [t.cle, t.nom, t.dateDebut, t.dateFin, t.heuresEstimees])).toEqual([
      ['t1', 'Cadrage', '2027-03-01', '2027-03-03', 8],
      ['t2', 'Maquettes', '2027-03-04', '2027-03-10', 16],
      ['t3', 'Développement', '2027-03-11', '2027-03-20', 80],
      ['t4', 'Recette', '2027-03-18', '2027-03-20', 12],
    ]);
    expect(r.taches.every((t) => t.statut === 'a_faire' && t.personneId === null)).toBe(true);
    expect(r.taches.map((t) => t.phaseCle)).toEqual(['ph1', 'ph1', 'ph2', null]);
    expect(r.taches.map((t) => t.predecesseurCles)).toEqual([[], ['t1'], ['t2'], ['t3']]);
  });

  it('F29-C3 cas limite : date de début un samedi, dates calendaires sans ajustement', () => {
    const r = projetDepuisModele(modele(), '2027-03-06'); // samedi
    expect(r.phases[0].dateDebut).toBe('2027-03-06');
    expect(r.phases[0].dateFin).toBe('2027-03-15');
    expect(r.taches[1].dateDebut).toBe('2027-03-09');
    expect(r.dateFin).toBe('2027-03-25');
  });

  it("F29-C3 cas limite : à cheval sur un changement d'année", () => {
    const r = projetDepuisModele(modele(), '2026-12-25');
    expect(r.jalons[0].date).toBe('2027-01-03');
    expect(r.dateFin).toBe('2027-01-13');
  });

  it('F29-C1 cas limite : modèle sans tâche accepté (phases et jalons seuls)', () => {
    const r = projetDepuisModele(modele({ taches: [] }), '2027-03-01');
    expect(r.taches).toEqual([]);
    expect(r.phases.length).toBe(2);
    expect(r.jalons.length).toBe(2);
  });

  it('F29-C1 cas limite : modèle entièrement vide', () => {
    const r = projetDepuisModele(modele({ phases: [], jalons: [], taches: [], dureeJours: 1 }), '2027-03-01');
    expect(r).toEqual({ dateFin: '2027-03-01', phases: [], jalons: [], taches: [] });
  });
});

describe('aller-retour projet → modèle → projet', () => {
  it('F29-C2 F29-C3 redonne les mêmes dates et la même structure de dépendances', () => {
    const m = modeleDepuisProjet(projet, phases, jalons, taches, 'RT', '');
    const r = projetDepuisModele({ ...m, id: 'x' }, projet.dateDebut);
    expect(r.dateFin).toBe(projet.dateFin);
    expect(r.phases.map((p) => [p.nom, p.dateDebut, p.dateFin])).toEqual(phases.map((p) => [p.nom, p.dateDebut, p.dateFin]));
    expect(r.jalons.map((j) => [j.nom, j.date])).toEqual(jalons.map((j) => [j.nom, j.date]));
    expect(r.taches.map((t) => [t.nom, t.dateDebut, t.dateFin, t.heuresEstimees])).toEqual(
      taches.map((t) => [t.nom, t.dateDebut, t.dateFin, t.heuresEstimees]),
    );
    const nomDeCle = new Map(r.taches.map((t) => [t.cle, t.nom]));
    expect(r.taches.map((t) => t.predecesseurCles.map((c) => nomDeCle.get(c)))).toEqual(
      taches.map((t) => t.predecesseurIds.map((id) => taches.find((x) => x.id === id)!.nom)),
    );
    const nomPhase = new Map(r.phases.map((p) => [p.cle, p.nom]));
    expect(r.taches.map((t) => (t.phaseCle ? nomPhase.get(t.phaseCle) : null))).toEqual(['Conception', 'Conception', 'Réalisation', null]);
  });

  it("F29-C3 le même modèle appliqué à une autre date décale tout d'autant", () => {
    const m = modeleDepuisProjet(projet, phases, jalons, taches, 'RT', '');
    const r = projetDepuisModele({ ...m, id: 'x' }, '2027-06-14');
    expect(r.phases[0].dateDebut).toBe('2027-06-14');
    expect(r.dateFin).toBe('2027-07-03');
  });
});

describe('nomModeleEnDouble', () => {
  const liste = [modele({ id: 'a', nom: 'Site web' }), modele({ id: 'b', nom: 'Application mobile' })];

  it('F29-C6 détecte un doublon exact', () => expect(nomModeleEnDouble('Site web', liste)).toBe(true));
  it('F29-C6 insensible à la casse, aux accents et aux espaces de bord', () => {
    expect(nomModeleEnDouble('  SITE WEB ', liste)).toBe(true);
    expect(nomModeleEnDouble('application MÓBILE', liste)).toBe(true);
  });
  it('F29-C6 nom inédit : pas de doublon', () => expect(nomModeleEnDouble('Refonte', liste)).toBe(false));
  it('F29-C6 le modèle exclu (renommage) ne compte pas', () => {
    expect(nomModeleEnDouble('Site web', liste, 'a')).toBe(false);
    expect(nomModeleEnDouble('Site web', liste, 'b')).toBe(true);
  });
  it('F29-C6 liste vide : pas de doublon', () => expect(nomModeleEnDouble('x', [])).toBe(false));
});

describe('nomModeleValide', () => {
  it('F29-C1 accepte un nom normal et la longueur maximale', () => {
    expect(nomModeleValide('Site web')).toBe(true);
    expect(nomModeleValide('a'.repeat(MODELE_NOM_MAX))).toBe(true);
  });
  it('F29-C1 refuse un nom vide ou blanc', () => {
    expect(nomModeleValide('')).toBe(false);
    expect(nomModeleValide('   ')).toBe(false);
  });
  it('F29-C1 refuse un nom de plus de MODELE_NOM_MAX caractères', () => {
    expect(nomModeleValide('a'.repeat(MODELE_NOM_MAX + 1))).toBe(false);
  });
});
