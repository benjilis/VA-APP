import { creerJeuDemo } from '../../../core/mock/seed/jeu-demo';

const SEED_PROFILS: Record<string, string[]> = {
  'Chef de projet': ['Gestion de projet', 'Agile / Scrum', 'Planification', 'Suivi budgétaire', 'Communication'],
  'Développeur front': ['Angular', 'TypeScript', 'HTML / CSS', 'Accessibilité', 'Tests front'],
  'Développeur back': ['.NET / C#', 'SQL', 'API REST', 'Entity Framework', 'Tests back'],
  'Développeur full stack': ['Angular', 'TypeScript', '.NET / C#', 'SQL', 'API REST'],
};

describe('F23-C3 jeu de démonstration (profils et compétences)', () => {
  const etat = creerJeuDemo(new Date(2026, 10, 26));
  const nomCompetence = (id: string) => etat.competences.find((c) => c.id === id)?.nom;

  it('F23-C3 contient les profils de SEED_PROFILS avec leurs compétences', () => {
    for (const [nom, attendues] of Object.entries(SEED_PROFILS)) {
      const profil = etat.profils.find((p) => p.nom === nom);
      expect(profil, nom).toBeDefined();
      expect(profil!.competenceIds.map(nomCompetence)).toEqual(expect.arrayContaining(attendues));
    }
  });

  it('F23-C3 une compétence commune est une seule entrée du catalogue', () => {
    expect(etat.competences.filter((c) => c.nom === 'Angular')).toHaveLength(1);
    expect(etat.competences.filter((c) => c.nom === 'SQL')).toHaveLength(1);
  });

  it('F23-C3 chaque personne a un profil existant et au moins 2 compétences existantes', () => {
    for (const p of etat.personnes) {
      expect(etat.profils.some((pr) => pr.id === p.profilId), p.nom).toBe(true);
      expect(p.competenceIds.length, p.nom).toBeGreaterThanOrEqual(2);
      for (const id of p.competenceIds) expect(nomCompetence(id), p.nom).toBeDefined();
    }
  });

  it('F23-C3 chaque profil est porté par au moins une personne', () => {
    for (const profil of etat.profils) {
      expect(etat.personnes.some((p) => p.profilId === profil.id), profil.nom).toBe(true);
    }
  });
});
