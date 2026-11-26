import { ajouterJours, formatFr, joursEntre, lundiDe, parseIso, versIso } from './dates';

describe('dates (utilitaires purs, contrat §5)', () => {
  describe('parseIso / versIso', () => {
    it('F02-C6 parseIso puis versIso redonne la date ISO (aller-retour)', () => {
      for (const d of ['2026-03-05', '2028-02-29', '2026-12-31', '2027-01-01']) {
        expect(versIso(parseIso(d))).toBe(d);
      }
    });

    it('F02-C6 versIso formate une date locale en AAAA-MM-JJ avec zéros de tête', () => {
      expect(versIso(new Date(2026, 2, 5))).toBe('2026-03-05');
      expect(versIso(new Date(2026, 11, 31))).toBe('2026-12-31');
    });

    it("F02-C6 versIso ne dépend pas de l'heure du jour (début et fin de journée locale)", () => {
      expect(versIso(new Date(2026, 2, 5, 23, 59, 59))).toBe('2026-03-05');
      expect(versIso(new Date(2026, 2, 5, 0, 0, 0))).toBe('2026-03-05');
    });
  });

  describe('ajouterJours', () => {
    it('F02-C6 ajoute des jours dans le mois', () => {
      expect(ajouterJours('2026-03-05', 3)).toBe('2026-03-08');
    });
    it('F02-C6 zéro jour renvoie la même date', () => {
      expect(ajouterJours('2026-03-05', 0)).toBe('2026-03-05');
    });
    it('F02-C6 change de mois', () => {
      expect(ajouterJours('2026-01-31', 1)).toBe('2026-02-01');
      expect(ajouterJours('2026-04-30', 1)).toBe('2026-05-01');
    });
    it("F02-C6 change d'année", () => {
      expect(ajouterJours('2026-12-31', 1)).toBe('2027-01-01');
      expect(ajouterJours('2027-01-01', -1)).toBe('2026-12-31');
    });
    it('F02-C6 gère les années bissextiles', () => {
      expect(ajouterJours('2028-02-28', 1)).toBe('2028-02-29');
      expect(ajouterJours('2028-02-29', 1)).toBe('2028-03-01');
      expect(ajouterJours('2027-02-28', 1)).toBe('2027-03-01');
    });
    it('F02-C6 accepte un nombre négatif', () => {
      expect(ajouterJours('2026-03-01', -1)).toBe('2026-02-28');
    });
    it("F02-C6 traverse les changements d'heure sans décalage de jour", () => {
      expect(ajouterJours('2026-03-28', 2)).toBe('2026-03-30');
      expect(ajouterJours('2026-10-24', 2)).toBe('2026-10-26');
    });
    it('F02-C6 ajoute une année entière (365 / 366 jours)', () => {
      expect(ajouterJours('2026-01-01', 365)).toBe('2027-01-01');
      expect(ajouterJours('2028-01-01', 366)).toBe('2029-01-01');
    });
  });

  describe('joursEntre (inclusif)', () => {
    it('F02-C6 liste tous les jours bornes comprises', () => {
      expect(joursEntre('2026-03-05', '2026-03-08')).toEqual(['2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08']);
    });
    it('F02-C6 une seule date quand début = fin', () => {
      expect(joursEntre('2026-03-05', '2026-03-05')).toEqual(['2026-03-05']);
    });
    it("F02-C6 traverse la fin d'année et le 29 février", () => {
      expect(joursEntre('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
      expect(joursEntre('2028-02-28', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
    });
    it('F02-C6 renvoie une liste vide si début > fin', () => {
      expect(joursEntre('2026-03-08', '2026-03-05')).toEqual([]);
    });
    it('F02-C6 compte 366 jours sur une année bissextile et 365 sinon', () => {
      expect(joursEntre('2028-01-01', '2028-12-31')).toHaveLength(366);
      expect(joursEntre('2027-01-01', '2027-12-31')).toHaveLength(365);
    });
  });

  describe('lundiDe', () => {
    it('F02-C6 un lundi renvoie lui-même', () => {
      expect(lundiDe('2026-11-23')).toBe('2026-11-23');
    });
    it('F02-C6 un jeudi renvoie le lundi de la semaine', () => {
      expect(lundiDe('2026-11-26')).toBe('2026-11-23');
    });
    it('F02-C6 samedi et dimanche renvoient le lundi précédent (semaine commençant le lundi)', () => {
      expect(lundiDe('2026-11-28')).toBe('2026-11-23');
      expect(lundiDe('2026-11-29')).toBe('2026-11-23');
    });
    it("F02-C6 change d'année : vendredi 2027-01-01 donne le lundi 2026-12-28", () => {
      expect(lundiDe('2027-01-01')).toBe('2026-12-28');
    });
    it('F02-C6 change de mois et gère le 29 février (mardi 2028-02-29 donne le lundi 2028-02-28)', () => {
      expect(lundiDe('2028-02-29')).toBe('2028-02-28');
      expect(lundiDe('2026-03-01')).toBe('2026-02-23');
    });
  });

  describe('formatFr', () => {
    it('F02-C6 formate en JJ/MM/AAAA', () => {
      expect(formatFr('2026-03-05')).toBe('05/03/2026');
      expect(formatFr('2028-02-29')).toBe('29/02/2028');
      expect(formatFr('2026-12-31')).toBe('31/12/2026');
    });
  });
});
