import { normaliser } from './texte';

describe('texte.normaliser (contrat §5)', () => {
  it('F23-C1 passe en minuscules', () => {
    expect(normaliser('Angular')).toBe('angular');
  });
  it('F23-C1 retire les accents', () => {
    expect(normaliser('Développeur')).toBe('developpeur');
    expect(normaliser('Éléphant àçùôîê')).toBe('elephant acuoie');
  });
  it('F23-C1 supprime les espaces de début et de fin', () => {
    expect(normaliser('  Chef de projet \t')).toBe('chef de projet');
  });
  it('F23-C1 conserve les espaces et caractères internes', () => {
    expect(normaliser('HTML / CSS')).toBe('html / css');
    expect(normaliser('.NET / C#')).toBe('.net / c#');
  });
  it('F23-C1 rend équivalents deux noms qui ne diffèrent que par la casse et les accents', () => {
    expect(normaliser('Développeur Front')).toBe(normaliser('developpeur FRONT'));
  });
  it('F23-C1 une chaîne vide ou blanche donne une chaîne vide', () => {
    expect(normaliser('')).toBe('');
    expect(normaliser('   ')).toBe('');
  });
  it('F23-C1 est idempotente', () => {
    const une = normaliser('  Été À Paris ');
    expect(normaliser(une)).toBe(une);
  });
});
