import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { Equipe, Profil } from '../../core/domain/referentiel.model';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { AffectationService } from '../../core/services/affectation.service';
import { CongeService } from '../../core/services/conge.service';
import { EquipeService } from '../../core/services/equipe.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProfilService } from '../../core/services/profil.service';
import { ProjetService } from '../../core/services/projet.service';
import { SaisieTempsService } from '../../core/services/saisie-temps.service';
import { RapportsPage } from './rapports';

/*
 * Contrat DOM du rapport « Planifié vs réalisé » (composant RapportRealise, selector app-rapport-realise, affiché par RapportsPage
 * quand ?vue=realise) — imposé :
 *  - période : mêmes contrôles que F20 : <select aria-label="Période"> (semaine/mois/trois_mois/libre), <input type="date"> « Date de début » / « Date de fin ».
 *  - bascule : <select aria-label="Détail"> options projet → « Par projet » (défaut), personne → « Par personne ».
 *  - tableau : table[data-testid="tableau-realise"] ; lignes tr.ligne-realise ; par projet : [data-projet-id="<id>"] ; par personne : [data-personne-id="<id>"].
 *    La ligne « Hors projet planifié » : tr.ligne-realise[data-projet-id="hors-projet"], dernière ligne, td[data-col="nom"] = « Hors projet planifié ».
 *    Cellules td[data-col] ∈ nom, planifie, realise, ecart-heures, ecart-pct (texte = nombre fr ; négatif avec « - » ; « — » si écart % indéfini).
 *    data-alerte="true" sur le tr en alerte ; attribut absent ou "false" sinon.
 *  - regroupement (vue « Par personne » uniquement) : <select aria-label="Regrouper par"> aucun/equipe/profil (défaut aucun) ;
 *    tr.groupe-entete[data-groupe] puis lignes puis tr.groupe-total[data-groupe] (mêmes td[data-col] que les lignes).
 *  - indicateurs : [data-testid="realise-indicateur-<planifie|realise|ecart|taux-realisation|facturable|non-facturable|part-facturable>"] ;
 *    taux-realisation et part-facturable : « — » si indéfini, sinon nombre en % (suffixe « % » toléré).
 *  - [data-testid="realise-vide"] « Aucune saisie de temps sur cette période. » (absent s'il y a des saisies) ;
 *    [data-testid="rapport-vide"] « Aucun jour ouvré sur cette période. » (période sans jour ouvré ; alors realise-vide est absent).
 */

const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const nombre = (s: string): number => parseFloat(s.replace(/−/g, '-').replace(/\s+/g, '').replace(',', '.').replace(/[^0-9.-]/g, ''));
const indic = (nom: string): string => texte(document.querySelector(`[data-testid="realise-indicateur-${nom}"]`));
const lignes = (): HTMLElement[] => Array.from(document.querySelectorAll('tr.ligne-realise'));
const col = (l: Element, c: string): string => texte(l.querySelector(`td[data-col="${c}"]`));
const parProjet = (id: string): HTMLElement => document.querySelector(`tr.ligne-realise[data-projet-id="${id}"]`) as HTMLElement;
const parPersonne = (id: string): HTMLElement => document.querySelector(`tr.ligne-realise[data-personne-id="${id}"]`) as HTMLElement;
const enAlerte = (l: Element): boolean => l.getAttribute('data-alerte') === 'true';
const select = (label: string): HTMLSelectElement => document.querySelector(`select[aria-label="${label}"]`) as HTMLSelectElement;
const champ = (label: string): HTMLInputElement => document.querySelector(`input[type="date"][aria-label="${label}"]`) as HTMLInputElement;

let fixture: ComponentFixture<unknown>;
const ids: Record<string, string> = {};
let equipes: Equipe[];
let profils: Profil[];

const stable = async (): Promise<void> => {
  await fixture.whenStable();
  await new Promise<void>((r) => setTimeout(r, 0));
  await fixture.whenStable();
};
async function choisir(label: string, valeur: string): Promise<void> {
  const s = select(label);
  s.value = valeur;
  s.dispatchEvent(new Event('change', { bubbles: true }));
  await stable();
}
async function dateLibre(label: string, valeur: string): Promise<void> {
  const c = champ(label);
  c.value = valeur;
  c.dispatchEvent(new Event('input', { bubbles: true }));
  c.dispatchEvent(new Event('change', { bubbles: true }));
  await stable();
}

/** Remplace le jeu de démo par des données maîtrisées (semaine du 23/11/2026, jours ouvrés lundi-vendredi). */
async function creerDonnees(): Promise<void> {
  const effacer = async <T extends { id: string }>(s: { list(): Observable<T[]>; delete(id: string): Observable<void> }) => {
    for (const e of await firstValueFrom(s.list())) await firstValueFrom(s.delete(e.id));
  };
  await effacer(TestBed.inject(AffectationService));
  await effacer(TestBed.inject(SaisieTempsService));
  await effacer(TestBed.inject(CongeService));
  await effacer(TestBed.inject(ProjetService));
  await effacer(TestBed.inject(PersonneService));
  equipes = await firstValueFrom(TestBed.inject(EquipeService).list());
  profils = await firstValueFrom(TestBed.inject(ProfilService).list());
  const personnes = TestBed.inject(PersonneService);
  const projets = TestBed.inject(ProjetService);
  const affs = TestBed.inject(AffectationService);
  const saisies = TestBed.inject(SaisieTempsService);

  const p = async (cle: string, nom: string, email: string, i: number) => {
    ids[cle] = (await firstValueFrom(personnes.create({
      nom, email, profilId: profils[i].id, competenceIds: [], equipeId: equipes[i].id, lieuId: null,
      heuresParJour: 8, tauxHoraire: null, type: 'salarie', archive: false,
    }))).id;
  };
  await p('alice', 'Alice Admin', 'alice.admin@contoso.test', 0);
  await p('bob', 'Bob Membre', 'bob.membre@contoso.test', 0);
  await p('camille', 'Camille Lefèvre', 'camille.lefevre@contoso.test', 1);

  const pr = async (cle: string, nom: string, facturable: boolean) => {
    ids[cle] = (await firstValueFrom(projets.create({
      nom, client: 'C', couleur: '#1565C0', chefDeProjetId: null, statut: 'confirme', dateDebut: '2026-01-01', dateFin: '2026-12-31',
      typeBudget: 'aucun', budget: 0, facturable, description: '',
    }))).id;
  };
  await pr('alpha', 'Alpha', true);
  await pr('beta', 'Beta', false);
  await pr('gamma', 'Gamma', true);
  await pr('delta', 'Delta', true);

  const a = (pers: string, proj: string, debut: string, fin: string, h: number, statut: 'confirmee' | 'provisoire' = 'confirmee') =>
    firstValueFrom(affs.create({
      personneId: ids[pers], projetId: ids[proj], phaseId: null, tacheId: null, libelle: null, dateDebut: debut, dateFin: fin, heuresParJour: h, statut, note: '',
    }));
  await a('alice', 'alpha', '2026-11-23', '2026-11-27', 4); // 20
  await a('bob', 'alpha', '2026-11-23', '2026-11-25', 8); // 24
  await a('bob', 'beta', '2026-11-23', '2026-11-24', 4); // 8
  await a('camille', 'alpha', '2026-11-26', '2026-11-29', 5); // 10 (week-end exclu)
  await a('alice', 'beta', '2026-11-23', '2026-11-27', 2, 'provisoire');
  await a('bob', 'delta', '2026-11-23', '2026-11-27', 2, 'provisoire');

  const s = (pers: string, proj: string, date: string, heures: number) =>
    firstValueFrom(saisies.create({ personneId: ids[pers], projetId: ids[proj], affectationId: null, date, heures }));
  await s('alice', 'alpha', '2026-11-23', 8); await s('alice', 'alpha', '2026-11-24', 8);
  await s('alice', 'gamma', '2026-11-25', 3);
  await s('alice', 'alpha', '2026-12-01', 8);
  await s('bob', 'alpha', '2026-11-23', 8); await s('bob', 'alpha', '2026-11-24', 8); await s('bob', 'alpha', '2026-11-25', 8);
  await s('bob', 'beta', '2026-11-23', 6); await s('bob', 'beta', '2026-11-24', 6);
  await s('bob', 'delta', '2026-11-26', 2);
  await s('camille', 'alpha', '2026-11-26', 5); await s('camille', 'alpha', '2026-11-27', 5);
  // Totaux semaine 23-29/11 : planifié 62, réalisé 67 ; alpha 54/50, beta 8/12 ; hors projet 5 ;
  // alice 20/19, bob 32/38, camille 10/10 ; facturable 55, non facturable 12.
}

async function ouvrir(compte: number | null = null): Promise<void> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'rapports', component: RapportsPage }]),
      provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
      ...(compte === null ? [] : [{ provide: AuthService, useClass: MockEntraIdAuthService }]),
    ],
  });
  if (compte !== null) TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  await creerDonnees();
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/rapports?vue=realise');
  fixture = harness.fixture;
  document.body.appendChild(fixture.nativeElement);
  await stable();
  await vi.waitFor(() => expect(document.querySelector('[data-testid="tableau-realise"], [data-testid="realise-vide"], [data-testid="rapport-vide"]')).not.toBeNull());
}

describe('RapportRealise — planifié vs réalisé (F28)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    fixture?.nativeElement.remove();
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  describe('F28-C2 période', () => {
    it('F28-C2 même sélecteur que F20 : « Cette semaine » par défaut, quatre choix, dates affichées', async () => {
      await ouvrir();
      expect(select('Période').value).toBe('semaine');
      expect(Array.from(select('Période').options).map((o) => [o.value, texte(o)])).toEqual([
        ['semaine', 'Cette semaine'], ['mois', 'Ce mois'], ['trois_mois', 'Les 3 prochains mois'], ['libre', 'Dates libres'],
      ]);
      expect([champ('Date de début').value, champ('Date de fin').value]).toEqual(['2026-11-23', '2026-11-29']);
    });

    it('F28-C2 des dates libres basculent sur « Dates libres » et recalculent planifié et réalisé', async () => {
      await ouvrir();
      await dateLibre('Date de début', '2026-11-23');
      await dateLibre('Date de fin', '2026-12-01');
      expect(select('Période').value).toBe('libre');
      expect(nombre(indic('planifie'))).toBeCloseTo(62, 1);
      expect(nombre(indic('realise'))).toBeCloseTo(75, 1); // + saisie d'Alice du 01/12
    });

    it('F28-C2 « Ce mois » englobe toute la semaine de test', async () => {
      await ouvrir();
      await choisir('Période', 'mois');
      expect(nombre(indic('planifie'))).toBeCloseTo(62, 1);
      expect(nombre(indic('realise'))).toBeCloseTo(67, 1);
    });
  });

  describe('F28-C3 tableau par projet', () => {
    it('F28-C3 planifié (confirmé, jours travaillés), réalisé, écart h et % par projet', async () => {
      await ouvrir();
      expect(document.querySelector('table[data-testid="tableau-realise"]')).not.toBeNull();
      const alpha = parProjet(ids['alpha']);
      expect(col(alpha, 'nom')).toBe('Alpha');
      expect(nombre(col(alpha, 'planifie'))).toBeCloseTo(54, 1);
      expect(nombre(col(alpha, 'realise'))).toBeCloseTo(50, 1);
      expect(nombre(col(alpha, 'ecart-heures'))).toBeCloseTo(-4, 1);
      expect(nombre(col(alpha, 'ecart-pct'))).toBeCloseTo(-7.4, 0);
      const beta = parProjet(ids['beta']);
      expect(nombre(col(beta, 'planifie'))).toBeCloseTo(8, 1);
      expect(nombre(col(beta, 'realise'))).toBeCloseTo(12, 1);
      expect(nombre(col(beta, 'ecart-heures'))).toBeCloseTo(4, 1);
      expect(nombre(col(beta, 'ecart-pct'))).toBeCloseTo(50, 0);
    });

    it('F28-C3 seuls les projets planifiés ont leur ligne ; les autres saisies vont dans « Hors projet planifié »', async () => {
      await ouvrir();
      expect(parProjet(ids['gamma'])).toBeNull();
      expect(parProjet(ids['delta'])).toBeNull(); // affectation provisoire seulement
      const l = lignes();
      expect(l).toHaveLength(3);
      const hors = l[l.length - 1];
      expect(col(hors, 'nom')).toBe('Hors projet planifié');
      expect(hors.getAttribute('data-projet-id')).toBe('hors-projet');
      expect(nombre(col(hors, 'planifie'))).toBeCloseTo(0, 1);
      expect(nombre(col(hors, 'realise'))).toBeCloseTo(5, 1);
      expect(nombre(col(hors, 'ecart-heures'))).toBeCloseTo(5, 1);
      expect(col(hors, 'ecart-pct')).toBe('—');
      expect(enAlerte(hors)).toBe(false);
    });

    it('F28-C3 alerte (data-alerte="true") seulement si |écart %| > 10 : Beta oui, Alpha (−7,4 %) non', async () => {
      await ouvrir();
      expect(enAlerte(parProjet(ids['beta']))).toBe(true);
      expect(enAlerte(parProjet(ids['alpha']))).toBe(false);
    });
  });

  describe('F28-C4 vue par personne', () => {
    it('F28-C4 la bascule propose « Par projet » (défaut) et « Par personne »', async () => {
      await ouvrir();
      expect(select('Détail').value).toBe('projet');
      expect(Array.from(select('Détail').options).map((o) => [o.value, texte(o)])).toEqual([['projet', 'Par projet'], ['personne', 'Par personne']]);
    });

    it('F28-C4 par personne : mêmes colonnes, une ligne par personne, alertes selon le seuil', async () => {
      await ouvrir();
      await choisir('Détail', 'personne');
      expect(lignes()).toHaveLength(3);
      const alice = parPersonne(ids['alice']);
      expect(col(alice, 'nom')).toBe('Alice Admin');
      expect(nombre(col(alice, 'planifie'))).toBeCloseTo(20, 1);
      expect(nombre(col(alice, 'realise'))).toBeCloseTo(19, 1);
      expect(nombre(col(alice, 'ecart-heures'))).toBeCloseTo(-1, 1);
      expect(nombre(col(alice, 'ecart-pct'))).toBeCloseTo(-5, 0);
      expect(enAlerte(alice)).toBe(false);
      const bob = parPersonne(ids['bob']);
      expect(nombre(col(bob, 'planifie'))).toBeCloseTo(32, 1);
      expect(nombre(col(bob, 'realise'))).toBeCloseTo(38, 1);
      expect(nombre(col(bob, 'ecart-heures'))).toBeCloseTo(6, 1);
      expect(nombre(col(bob, 'ecart-pct'))).toBeCloseTo(18.75, 0);
      expect(enAlerte(bob)).toBe(true);
      expect(enAlerte(parPersonne(ids['camille']))).toBe(false);
    });

    it('F28-C4 par personne : pas de ligne « Hors projet planifié »', async () => {
      await ouvrir();
      await choisir('Détail', 'personne');
      expect(lignes().map((l) => col(l, 'nom'))).not.toContain('Hors projet planifié');
    });

    it('F28-C4 « Regrouper par » : Aucun, Équipe, Profil (défaut Aucun) ; aucun groupe par défaut', async () => {
      await ouvrir();
      await choisir('Détail', 'personne');
      expect(Array.from(select('Regrouper par').options).map((o) => [o.value, texte(o)])).toEqual([['aucun', 'Aucun'], ['equipe', 'Équipe'], ['profil', 'Profil']]);
      expect(select('Regrouper par').value).toBe('aucun');
      expect(document.querySelectorAll('tr.groupe-entete')).toHaveLength(0);
    });

    it('F28-C4 regroupement par équipe : un groupe par équipe avec sous-totaux planifié/réalisé/écart', async () => {
      await ouvrir();
      await choisir('Détail', 'personne');
      await choisir('Regrouper par', 'equipe');
      const entetes = Array.from(document.querySelectorAll('tr.groupe-entete')).map((e) => e.getAttribute('data-groupe'));
      expect([...entetes].sort()).toEqual([equipes[0].nom, equipes[1].nom].sort());
      expect(lignes()).toHaveLength(3);
      const t0 = document.querySelector(`tr.groupe-total[data-groupe="${equipes[0].nom}"]`)!;
      expect(nombre(col(t0, 'planifie'))).toBeCloseTo(52, 1); // alice + bob
      expect(nombre(col(t0, 'realise'))).toBeCloseTo(57, 1);
      expect(nombre(col(t0, 'ecart-heures'))).toBeCloseTo(5, 1);
      const t1 = document.querySelector(`tr.groupe-total[data-groupe="${equipes[1].nom}"]`)!;
      expect(nombre(col(t1, 'planifie'))).toBeCloseTo(10, 1);
      expect(nombre(col(t1, 'realise'))).toBeCloseTo(10, 1);
    });

    it('F28-C4 regroupement par profil puis retour à Aucun', async () => {
      await ouvrir();
      await choisir('Détail', 'personne');
      await choisir('Regrouper par', 'profil');
      const entetes = Array.from(document.querySelectorAll('tr.groupe-entete')).map((e) => e.getAttribute('data-groupe'));
      expect([...entetes].sort()).toEqual([profils[0].nom, profils[1].nom].sort());
      expect(document.querySelectorAll('tr.groupe-total')).toHaveLength(2);
      await choisir('Regrouper par', 'aucun');
      expect(document.querySelectorAll('tr.groupe-entete')).toHaveLength(0);
    });
  });

  describe('F28-C5 indicateurs globaux', () => {
    it('F28-C5 planifié, réalisé, écart', async () => {
      await ouvrir();
      expect(nombre(indic('planifie'))).toBeCloseTo(62, 1);
      expect(nombre(indic('realise'))).toBeCloseTo(67, 1);
      expect(nombre(indic('ecart'))).toBeCloseTo(5, 1);
    });

    it('F28-C5 taux de réalisation, heures facturables, non facturables, part facturable', async () => {
      await ouvrir();
      expect(nombre(indic('taux-realisation'))).toBeCloseTo(108, 0);
      expect(nombre(indic('facturable'))).toBeCloseTo(55, 1);
      expect(nombre(indic('non-facturable'))).toBeCloseTo(12, 1);
      expect(nombre(indic('part-facturable'))).toBeCloseTo(82, 0);
    });

    it('F28-C5 sans planifié le taux de réalisation affiche « — »', async () => {
      await ouvrir();
      await dateLibre('Date de début', '2026-12-01');
      await dateLibre('Date de fin', '2026-12-01');
      expect(nombre(indic('realise'))).toBeCloseTo(8, 1);
      expect(indic('taux-realisation')).toBe('—');
      expect(nombre(indic('part-facturable'))).toBeCloseTo(100, 0);
    });
  });

  describe('F28-C6 droits d\'un membre', () => {
    it('F28-C6 Bob (Membre) ne voit que sa ligne en vue par personne', async () => {
      await ouvrir(1);
      await choisir('Détail', 'personne');
      expect(lignes().map((l) => l.getAttribute('data-personne-id'))).toEqual([ids['bob']]);
      expect(nombre(col(parPersonne(ids['bob']), 'planifie'))).toBeCloseTo(32, 1);
      expect(nombre(col(parPersonne(ids['bob']), 'realise'))).toBeCloseTo(38, 1);
    });

    it('F28-C6 Bob ne voit que les projets où il a du planifié ou du réalisé, avec ses seules heures', async () => {
      await ouvrir(1);
      expect(parProjet(ids['gamma'])).toBeNull(); // saisie d'Alice uniquement
      const alpha = parProjet(ids['alpha']);
      expect(nombre(col(alpha, 'planifie'))).toBeCloseTo(24, 1);
      expect(nombre(col(alpha, 'realise'))).toBeCloseTo(24, 1);
      const beta = parProjet(ids['beta']);
      expect(nombre(col(beta, 'planifie'))).toBeCloseTo(8, 1);
      expect(nombre(col(beta, 'realise'))).toBeCloseTo(12, 1);
      const hors = lignes().find((l) => col(l, 'nom') === 'Hors projet planifié')!;
      expect(nombre(col(hors, 'realise'))).toBeCloseTo(2, 1); // delta seulement (gamma est à Alice)
    });

    it('F28-C6 Camille (cheffe de projet) et Alice (Admin) voient toutes les personnes', async () => {
      await ouvrir(2);
      await choisir('Détail', 'personne');
      expect(lignes()).toHaveLength(3);
    });
  });

  describe('cas limites', () => {
    it('F28-cas-limite période sans saisie : réalisé 0 et « Aucune saisie de temps sur cette période. »', async () => {
      await ouvrir();
      expect(document.querySelector('[data-testid="realise-vide"]')).toBeNull();
      await dateLibre('Date de début', '2026-11-02');
      await dateLibre('Date de fin', '2026-11-06');
      expect(texte(document.querySelector('[data-testid="realise-vide"]'))).toBe('Aucune saisie de temps sur cette période.');
      expect(nombre(indic('realise'))).toBe(0);
      expect(document.querySelector('[data-testid="rapport-vide"]')).toBeNull();
    });

    it('F28-cas-limite période sans jour ouvré : « Aucun jour ouvré sur cette période. »', async () => {
      await ouvrir();
      expect(document.querySelector('[data-testid="rapport-vide"]')).toBeNull();
      await dateLibre('Date de début', '2026-11-28');
      await dateLibre('Date de fin', '2026-11-29');
      expect(texte(document.querySelector('[data-testid="rapport-vide"]'))).toBe('Aucun jour ouvré sur cette période.');
      expect(document.querySelector('[data-testid="realise-vide"]')).toBeNull();
    });

    it('F28-cas-limite le message disparaît dès qu\'un jour ouvré avec saisies est inclus', async () => {
      await ouvrir();
      await dateLibre('Date de début', '2026-11-28');
      await dateLibre('Date de fin', '2026-11-29');
      await dateLibre('Date de fin', '2026-12-01');
      expect(document.querySelector('[data-testid="rapport-vide"]')).toBeNull();
    });
  });
});
