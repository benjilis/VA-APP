import { creerJeuDemo } from './jeu-demo';

describe('Jeu de démo : modèles de projet (F29-C5)', () => {
  const modeles = creerJeuDemo(new Date(2026, 10, 26)).modeles;

  it('F29-C5 contient les modèles « Site web » et « Application mobile »', () => {
    expect(modeles.map((m) => m.nom)).toEqual(expect.arrayContaining(['Site web', 'Application mobile']));
    expect(modeles.length).toBeGreaterThanOrEqual(2);
  });

  for (const nom of ['Site web', 'Application mobile']) {
    describe(nom, () => {
      const m = () => modeles.find((x) => x.nom === nom)!;

      it('F29-C5 au moins 4 phases, 2 jalons, 6 tâches', () => {
        expect(m().phases.length).toBeGreaterThanOrEqual(4);
        expect(m().jalons.length).toBeGreaterThanOrEqual(2);
        expect(m().taches.length).toBeGreaterThanOrEqual(6);
      });

      it('F29-C5 au moins une tâche avec prédécesseur', () => {
        expect(m().taches.some((t) => t.predecesseurCles.length > 0)).toBe(true);
      });

      it('F29-C5 clés de phase et de prédécesseur cohérentes et uniques', () => {
        const phases = new Set(m().phases.map((p) => p.cle));
        const taches = new Set(m().taches.map((t) => t.cle));
        expect(phases.size).toBe(m().phases.length);
        expect(taches.size).toBe(m().taches.length);
        for (const t of m().taches) {
          if (t.phaseCle !== null) expect(phases.has(t.phaseCle), `${t.nom} phase`).toBe(true);
          for (const c of t.predecesseurCles) {
            expect(taches.has(c), `${t.nom} prédécesseur`).toBe(true);
            expect(c).not.toBe(t.cle);
          }
        }
      });

      it('F29-C1 décalages et durées dans la durée du modèle, sans date stockée', () => {
        const d = m().dureeJours;
        expect(d).toBeGreaterThanOrEqual(1);
        for (const p of m().phases) {
          expect(p.dureeJours).toBeGreaterThanOrEqual(1);
          expect(p.decalageJours).toBeGreaterThanOrEqual(0);
          expect(p.decalageJours + p.dureeJours).toBeLessThanOrEqual(d);
        }
        for (const t of m().taches) expect(t.decalageJours + t.dureeJours).toBeLessThanOrEqual(d);
        for (const j of m().jalons) expect(j.decalageJours).toBeLessThan(d);
        expect(JSON.stringify(m())).not.toMatch(/\d{4}-\d{2}-\d{2}/);
      });
    });
  }

  it('F29-C5 ids uniques', () => {
    expect(new Set(modeles.map((m) => m.id)).size).toBe(modeles.length);
  });
});
