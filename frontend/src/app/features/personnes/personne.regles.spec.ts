import { Personne } from '../../core/domain/personne.model';
import { Competence, Profil } from '../../core/domain/referentiel.model';
import { emailDejaUtilise, filtrerPersonnes, heuresParJourValides, initiales } from './personne.regles';

const profils: Profil[] = [
  { id: 'pf', nom: 'Développeur front', competenceIds: [] },
  { id: 'pc', nom: 'Chef de projet', competenceIds: [] },
];
const competences: Competence[] = [
  { id: 'ang', nom: 'Angular' },
  { id: 'acc', nom: 'Accessibilité' },
  { id: 'pla', nom: 'Planification' },
];
const referentiels = { profils, competences };

const pers = (p: Partial<Personne> & { nom: string }): Personne => ({
  id: p.nom, email: `${p.nom.toLowerCase().replace(/\s/g, '.')}@x.test`, profilId: 'pf', competenceIds: [],
  equipeId: null, lieuId: null, heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false, ...p,
});
const zoe = pers({ nom: 'Zoé Martin', profilId: 'pf', competenceIds: ['ang', 'acc'], equipeId: 'e1', lieuId: 'l1' });
const alice = pers({ nom: 'Alice Durand', profilId: 'pc', competenceIds: ['pla'], equipeId: 'e2', lieuId: 'l1' });
const eric = pers({ nom: 'Éric Noël', profilId: 'pf', competenceIds: ['ang'], equipeId: 'e1', lieuId: 'l2' });
const vieux = pers({ nom: 'Bob Archivé', profilId: 'pf', competenceIds: ['ang'], equipeId: 'e1', lieuId: 'l1', archive: true });
const toutes = [zoe, alice, eric, vieux];
const aucun = { recherche: '', equipeIds: [], lieuIds: [], profilIds: [], competenceIds: [], archives: false };
const noms = (l: Personne[]) => l.map((p) => p.nom);

describe('personne.regles : filtrerPersonnes', () => {
  it('F04-C1 exclut les archivés par défaut et trie par nom croissant (accents ignorés au tri)', () => {
    expect(noms(filtrerPersonnes(toutes, aucun, referentiels))).toEqual(['Alice Durand', 'Éric Noël', 'Zoé Martin']);
  });
  it('F04-C6 archives: true fait réapparaître les archivés', () => {
    expect(noms(filtrerPersonnes(toutes, { ...aucun, archives: true }, referentiels))).toEqual([
      'Alice Durand', 'Bob Archivé', 'Éric Noël', 'Zoé Martin',
    ]);
  });
  it("F04-C1 ne modifie pas le tableau d'entrée", () => {
    const copie = [...toutes];
    filtrerPersonnes(toutes, aucun, referentiels);
    expect(toutes).toEqual(copie);
  });
  it('F04-C2 la recherche porte sur le nom, insensible casse et accents', () => {
    expect(noms(filtrerPersonnes(toutes, { ...aucun, recherche: 'ZOE' }, referentiels))).toEqual(['Zoé Martin']);
    expect(noms(filtrerPersonnes(toutes, { ...aucun, recherche: 'eric noel' }, referentiels))).toEqual(['Éric Noël']);
  });
  it('F04-C2 la recherche porte sur le nom du profil (F23-C9)', () => {
    expect(noms(filtrerPersonnes(toutes, { ...aucun, recherche: 'chef de projet' }, referentiels))).toEqual(['Alice Durand']);
    expect(noms(filtrerPersonnes(toutes, { ...aucun, recherche: 'DEVELOPPEUR' }, referentiels))).toEqual(['Éric Noël', 'Zoé Martin']);
  });
  it('F04-C2 la recherche porte sur le nom des compétences (F23-C9)', () => {
    expect(noms(filtrerPersonnes(toutes, { ...aucun, recherche: 'accessibilite' }, referentiels))).toEqual(['Zoé Martin']);
    expect(noms(filtrerPersonnes(toutes, { ...aucun, recherche: 'planif' }, referentiels))).toEqual(['Alice Durand']);
  });
  it('F04-C2 recherche sans résultat : liste vide', () => {
    expect(filtrerPersonnes(toutes, { ...aucun, recherche: 'zzz' }, referentiels)).toEqual([]);
  });
  it("F04-C2 la recherche ne porte pas sur l'e-mail", () => {
    expect(filtrerPersonnes(toutes, { ...aucun, recherche: '@x.test' }, referentiels)).toEqual([]);
  });
  it("F04-C3 OU entre valeurs d'un même filtre", () => {
    expect(noms(filtrerPersonnes(toutes, { ...aucun, equipeIds: ['e1', 'e2'] }, referentiels))).toEqual(['Alice Durand', 'Éric Noël', 'Zoé Martin']);
    expect(noms(filtrerPersonnes(toutes, { ...aucun, competenceIds: ['acc', 'pla'] }, referentiels))).toEqual(['Alice Durand', 'Zoé Martin']);
  });
  it('F04-C3 ET entre filtres de types différents', () => {
    expect(noms(filtrerPersonnes(toutes, { ...aucun, equipeIds: ['e1'], lieuIds: ['l2'] }, referentiels))).toEqual(['Éric Noël']);
    expect(noms(filtrerPersonnes(toutes, { ...aucun, equipeIds: ['e1'], competenceIds: ['ang'], lieuIds: ['l1'] }, referentiels))).toEqual(['Zoé Martin']);
  });
  it('F23-C9 filtre par profil, combinable avec une compétence', () => {
    expect(noms(filtrerPersonnes(toutes, { ...aucun, profilIds: ['pf'] }, referentiels))).toEqual(['Éric Noël', 'Zoé Martin']);
    expect(noms(filtrerPersonnes(toutes, { ...aucun, profilIds: ['pf'], competenceIds: ['acc'] }, referentiels))).toEqual(['Zoé Martin']);
  });
  it('F04-C3 une personne sans équipe ni lieu ne correspond à aucun filtre équipe/lieu non vide', () => {
    const libre = pers({ nom: 'Sans Equipe' });
    expect(filtrerPersonnes([libre], { ...aucun, equipeIds: ['e1'] }, referentiels)).toEqual([]);
    expect(filtrerPersonnes([libre], { ...aucun, lieuIds: ['l1'] }, referentiels)).toEqual([]);
  });
  it('F04-C3 recherche et filtres se cumulent', () => {
    expect(noms(filtrerPersonnes(toutes, { ...aucun, recherche: 'angular', lieuIds: ['l1'] }, referentiels))).toEqual(['Zoé Martin']);
  });
  it('F04-C7 aucun résultat : tableau vide', () => {
    expect(filtrerPersonnes(toutes, { ...aucun, equipeIds: ['e2'], lieuIds: ['l2'] }, referentiels)).toEqual([]);
  });
});

describe('personne.regles : emailDejaUtilise (F04-C4, F04-C5)', () => {
  it('F04-C5 détecte un e-mail déjà pris, sans tenir compte de la casse ni des espaces', () => {
    expect(emailDejaUtilise(`  ${alice.email.toUpperCase()} `, toutes)).toBe(true);
  });
  it('F04-C5 un e-mail inédit est accepté', () => {
    expect(emailDejaUtilise('nouveau@x.test', toutes)).toBe(false);
  });
  it("F04-C5 en modification, l'e-mail de la personne elle-même est accepté (idIgnore)", () => {
    expect(emailDejaUtilise(alice.email, toutes, alice.id)).toBe(false);
    expect(emailDejaUtilise(alice.email, toutes, zoe.id)).toBe(true);
  });
  it('F04-C5 les personnes archivées comptent', () => {
    expect(emailDejaUtilise(vieux.email, toutes)).toBe(true);
  });
});

describe('personne.regles : heuresParJourValides (F04-C4)', () => {
  it.each([0.5, 1, 7, 24])('F04-C4 %s h/jour est valide', (h) => expect(heuresParJourValides(h)).toBe(true));
  it.each([0, 0.4, -1, 24.5, 25, Number.NaN])('F04-C4 %s h/jour est refusé', (h) => expect(heuresParJourValides(h)).toBe(false));
});

describe('personne.regles : initiales (F04-C1)', () => {
  it('F04-C1 initiales du prénom et du nom en majuscules', () => {
    expect(initiales('Alice Admin')).toBe('AA');
    expect(initiales('inès moreau')).toBe('IM');
  });
  it('F04-C1 nom en un seul mot : une initiale', () => {
    expect(initiales('Alice')).toBe('A');
  });
  it('F04-C1 au plus deux initiales', () => {
    expect(initiales('Jean Pierre Dupont')).toBe('JP');
  });
});
