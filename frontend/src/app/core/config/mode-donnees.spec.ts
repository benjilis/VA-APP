import { MODE_DONNEES } from './mode-donnees';

describe('MODE_DONNEES (B2-C1)', () => {
  it('B2-C1 vaut \'mocks\' dans la configuration par défaut (tests, npm start, GitHub Pages)', () => {
    expect(MODE_DONNEES).toBe('mocks');
  });
});
