import { Competence, Profil } from '../../../core/domain/referentiel.model';
import { Personne } from '../../../core/domain/personne.model';
import {
  nbPersonnesAvecCompetence, nbPersonnesDuProfil, nbProfilsAvecCompetence, nomEnDouble, repartirCompetences,
} from './profils.regles';

const profils: Profil[] = [
  { id: 'p1', nom: 'Développeur front', competenceIds: ['c1', 'c2'] },
  { id: 'p2', nom: 'Chef de projet', competenceIds: ['c2', 'c3'] },
];
const competences: Competence[] = [
  { id: 'c1', nom: 'Angular' },
  { id: 'c2', nom: 'Accessibilité' },
  { id: 'c3', nom: 'Planification' },
];
const personne = (id: string, profilId: string, competenceIds: string[]): Personne => ({
  id, nom: id, email: `${id}@x.test`, profilId, competenceIds, equipeId: null, lieuId: null,
  heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
});
const personnes = [personne('a', 'p1', ['c1', 'c2']), personne('b', 'p1', ['c2']), personne('c', 'p2', [])];

describe('profils.regles : nomEnDouble (F23-C1, F23-C7)', () => {
  it('F23-C7 détecte un doublon exact', () => {
    expect(nomEnDouble('Chef de projet', profils)).toBe(true);
  });
  it('F23-C1 ignore la casse et les accents', () => {
    expect(nomEnDouble('DEVELOPPEUR FRONT', profils)).toBe(true);
    expect(nomEnDouble('accessibilite', competences)).toBe(true);
  });
  it('F23-C1 ignore les espaces de début et de fin', () => {
    expect(nomEnDouble('  Angular  ', competences)).toBe(true);
  });
  it("F23-C1 un nom nouveau n'est pas un doublon", () => {
    expect(nomEnDouble('Testeur QA', profils)).toBe(false);
  });
  it("F23-C1 le renommage ignore l'élément lui-même (idIgnore)", () => {
    expect(nomEnDouble('developpeur front', profils, 'p1')).toBe(false);
    expect(nomEnDouble('Chef de projet', profils, 'p1')).toBe(true);
  });
  it('F23-C1 liste vide : jamais de doublon', () => {
    expect(nomEnDouble('Angular', [])).toBe(false);
  });
});

describe('profils.regles : repartirCompetences (F23-C4, F23-C5)', () => {
  it('F23-C4 sépare les compétences du profil et les autres', () => {
    expect(repartirCompetences(profils[0], ['c1', 'c3'])).toEqual({ duProfil: ['c1'], autres: ['c3'] });
  });
  it("F23-C5 changement de profil : les compétences hors du nouveau profil passent dans « autres », rien n'est perdu", () => {
    const r = repartirCompetences(profils[1], ['c1', 'c2', 'c3']);
    expect(r.duProfil).toEqual(['c2', 'c3']);
    expect(r.autres).toEqual(['c1']);
    expect([...r.duProfil, ...r.autres].sort()).toEqual(['c1', 'c2', 'c3']);
  });
  it('F23-C5 sans profil (undefined) : tout est dans « autres »', () => {
    expect(repartirCompetences(undefined, ['c1'])).toEqual({ duProfil: [], autres: ['c1'] });
  });
  it('F23-C4 profil sans compétence : tout est dans « autres »', () => {
    const vide: Profil = { id: 'p3', nom: 'Vide', competenceIds: [] };
    expect(repartirCompetences(vide, ['c1'])).toEqual({ duProfil: [], autres: ['c1'] });
  });
  it('F23-C4 aucune compétence attribuée : deux listes vides', () => {
    expect(repartirCompetences(profils[0], [])).toEqual({ duProfil: [], autres: [] });
  });
});

describe('profils.regles : comptages (F23-C6)', () => {
  it('F23-C6 nbPersonnesDuProfil compte les personnes portant le profil', () => {
    expect(nbPersonnesDuProfil('p1', personnes)).toBe(2);
    expect(nbPersonnesDuProfil('p2', personnes)).toBe(1);
    expect(nbPersonnesDuProfil('inconnu', personnes)).toBe(0);
  });
  it('F23-C6 nbPersonnesAvecCompetence compte les personnes ayant la compétence', () => {
    expect(nbPersonnesAvecCompetence('c2', personnes)).toBe(2);
    expect(nbPersonnesAvecCompetence('c3', personnes)).toBe(0);
  });
  it('F23-C6 nbProfilsAvecCompetence compte les profils liés à la compétence', () => {
    expect(nbProfilsAvecCompetence('c2', profils)).toBe(2);
    expect(nbProfilsAvecCompetence('c1', profils)).toBe(1);
    expect(nbProfilsAvecCompetence('inconnu', profils)).toBe(0);
  });
});
