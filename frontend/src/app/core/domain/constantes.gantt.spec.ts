import { GANTT_LARGEUR_JOUR_PX, GANTT_ZOOMS } from './constantes';

describe('Constantes du Gantt (section 4 du CDC)', () => {
  it('F25-C5 GANTT_ZOOMS vaut Jour, Semaine, Mois (dans cet ordre)', () => {
    expect([...GANTT_ZOOMS]).toEqual(['Jour', 'Semaine', 'Mois']);
  });

  it('F25-C5 GANTT_LARGEUR_JOUR_PX vaut 32 / 12 / 4 px, aligné par index sur GANTT_ZOOMS', () => {
    expect([...GANTT_LARGEUR_JOUR_PX]).toEqual([32, 12, 4]);
    expect(GANTT_LARGEUR_JOUR_PX).toHaveLength(GANTT_ZOOMS.length);
  });

  it('F25-C5 cas limite : la largeur par jour décroît avec le niveau de zoom et reste strictement positive', () => {
    const l = [...GANTT_LARGEUR_JOUR_PX];
    expect(l.every((x) => x > 0)).toBe(true);
    expect(l).toEqual([...l].sort((a, b) => b - a));
  });
});
