import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom, of } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../../../core/auth/mock-users';
import { Id } from '../../../../../core/domain/commun.model';
import { Phase, Projet, Tache } from '../../../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { JalonService } from '../../../../../core/services/jalon.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { formatFr } from '../../../../../core/utils/dates';
import { ProjetFiche } from '../../projet-fiche';
import { TacheFormulaire } from '../taches/tache-formulaire';
import { ProjetGantt } from './projet-gantt';

/*
 * Semaine du 23/11/2026 (lundi). Aujourd'hui figé au jeudi 26/11/2026. Zoom par défaut Semaine = 12 px/jour.
 * Navigation réelle sur /projets/<id>/gantt avec la vraie ProjetFiche (l'id est lu sur la route parente).
 */
const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const MOINS = String.fromCharCode(0x2212);

type Variante = 'normal' | 'retard' | 'cycle' | 'vide' | 'orpheline';
interface Monde {
  projet: Projet; p1: Phase; p2: Phase; zoe: Id;
  a: Tache; b: Tache; c: Tache; e: Tache;
  x?: Tache; y?: Tache; q?: Tache; r?: Tache; orph?: Tache;
}

const tacheDe = (projetId: Id, nom: string, extra: Partial<Omit<Tache, 'id'>>): Omit<Tache, 'id'> => ({
  projetId, phaseId: null, nom, personneId: null, dateDebut: '2026-11-23', dateFin: '2026-11-23',
  heuresEstimees: 8, statut: 'a_faire', predecesseurIds: [], ...extra,
});

async function creerMonde(variante: Variante, chefEmail: string | null = null): Promise<Monde> {
  const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
  const chef = chefEmail ? personnes.find((p) => p.email === chefEmail)!.id : null;
  const projet = await firstValueFrom(TestBed.inject(ProjetService).create({
    nom: 'Projet Gantt', client: 'Client', couleur: '#2563eb', chefDeProjetId: chef, statut: 'confirme',
    dateDebut: '2026-11-23', dateFin: '2026-11-27', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
  }));
  const phases = TestBed.inject(PhaseService);
  // Créée AVANT p1 pour vérifier que les phases sont triées par date de début.
  const p2 = await firstValueFrom(phases.create({ projetId: projet.id, nom: 'Réalisation', dateDebut: '2026-11-26', dateFin: '2026-11-27', couleur: '#16a34a', budgetHeures: null }));
  const p1 = await firstValueFrom(phases.create({ projetId: projet.id, nom: 'Conception', dateDebut: '2026-11-23', dateFin: '2026-11-25', couleur: '#d97706', budgetHeures: null }));
  const zoe = (await firstValueFrom(TestBed.inject(PersonneService).create({
    nom: 'Zoé Testeuse', email: 'zoe.gantt@example.test', profilId: personnes[0].profilId, competenceIds: [], equipeId: null, lieuId: null,
    heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
  }))).id;
  const monde = { projet, p1, p2, zoe } as Monde;
  if (variante === 'vide') return monde;

  const taches = TestBed.inject(TacheService);
  const cree = (t: Omit<Tache, 'id'>) => firstValueFrom(taches.create(t));
  if (variante === 'normal') {
    // E créée avant A : tri par date de début (E le 24 après A le 23).
    monde.e = await cree(tacheDe(projet.id, 'Cadrage', { phaseId: p1.id, dateDebut: '2026-11-24', dateFin: '2026-11-24' }));
    monde.a = await cree(tacheDe(projet.id, 'Analyse', { phaseId: p1.id, personneId: zoe, dateDebut: '2026-11-23', dateFin: '2026-11-25', statut: 'en_cours' }));
    monde.b = await cree(tacheDe(projet.id, 'Build', { phaseId: p2.id, dateDebut: '2026-11-26', dateFin: '2026-11-27', predecesseurIds: [monde.a.id] }));
    monde.c = await cree(tacheDe(projet.id, 'Contrôle', { dateDebut: '2026-11-26', dateFin: '2026-11-26', statut: 'terminee' }));
    await firstValueFrom(TestBed.inject(JalonService).create({ projetId: projet.id, nom: 'Livraison', date: '2026-11-27', statut: 'a_venir' }));
  } else if (variante === 'retard') {
    // X finit le 27 alors que son successeur Y commence le 26 : conflit, marge de X = −2 j ouvrés.
    monde.x = await cree(tacheDe(projet.id, 'Retardée', { dateDebut: '2026-11-25', dateFin: '2026-11-27' }));
    monde.y = await cree(tacheDe(projet.id, 'Suivante', { dateDebut: '2026-11-26', dateFin: '2026-11-27', predecesseurIds: [monde.x.id] }));
  } else if (variante === 'cycle') {
    monde.r = await cree(tacheDe(projet.id, 'Normale', { dateDebut: '2026-11-23', dateFin: '2026-11-27' }));
    const p = await cree(tacheDe(projet.id, 'Boucle P', { dateDebut: '2026-11-23', dateFin: '2026-11-24' }));
    monde.q = await cree(tacheDe(projet.id, 'Boucle Q', { dateDebut: '2026-11-25', dateFin: '2026-11-26', predecesseurIds: [p.id] }));
    await firstValueFrom(taches.update({ ...p, predecesseurIds: [monde.q.id] }));
  } else {
    monde.orph = await cree(tacheDe(projet.id, 'Orpheline', { phaseId: 'phase-supprimee', dateDebut: '2026-11-24', dateFin: '2026-11-25' }));
  }
  return monde;
}

function configurer(compte = 0): void {
  sessionStorage.clear();
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        {
          path: 'projets/:id', component: ProjetFiche,
          children: [{ path: 'gantt', component: ProjetGantt }, { path: 'taches', component: ProjetGantt }],
        },
        { path: 'projets', component: ProjetGantt },
      ]),
      provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
      { provide: AuthService, useClass: MockEntraIdAuthService },
    ],
  });
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
}

async function ouvrir(projetId: Id): Promise<HTMLElement> {
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(`/projets/${projetId}/gantt`);
  const el = harness.routeNativeElement as HTMLElement;
  await vi.waitFor(() => expect(norm(el.textContent)).toContain('Projet Gantt'));
  return el;
}

const q = (el: HTMLElement, sel: string): HTMLElement => el.querySelector<HTMLElement>(sel)!;
const qa = (el: HTMLElement, sel: string): HTMLElement[] => Array.from(el.querySelectorAll<HTMLElement>(sel));
const barre = (el: HTMLElement, id: Id): HTMLElement => q(el, `[data-testid="gantt-barre"][data-tache-id="${id}"]`);
const ligneT = (el: HTMLElement, id: Id): HTMLElement => q(el, `[data-testid="gantt-tache"][data-tache-id="${id}"]`);
const bouton = (el: HTMLElement, libelle: string): HTMLButtonElement | undefined =>
  Array.from(el.querySelectorAll('button')).find((b) => norm(b.getAttribute('aria-label') ?? b.textContent) === libelle);
const attendreLignes = (el: HTMLElement, n: number) => vi.waitFor(() => expect(qa(el, '[data-testid="gantt-tache"]')).toHaveLength(n));
const interrupteur = (el: HTMLElement): HTMLElement => q(el, '[role="switch"]');
const valeurProgression = (l: HTMLElement): string | null => {
  const p = q(l, '[data-testid="gantt-progression"]');
  return p.getAttribute('aria-valuenow') ?? p.querySelector('[aria-valuenow]')?.getAttribute('aria-valuenow') ?? null;
};

describe('ProjetGantt (/projets/:id/gantt)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    configurer(0);
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    vi.useRealTimers();
    sessionStorage.clear();
    localStorage.clear();
  });

  describe('F25-C1 onglet', () => {
    it('F25-C1 la fiche projet propose l\'onglet « Gantt » entre « Tâches » et « Budget », vers /projets/:id/gantt', async () => {
      const m = await creerMonde('vide');
      const el = await ouvrir(m.projet.id);
      await vi.waitFor(() => expect(qa(el, 'a').some((a) => norm(a.textContent) === 'Gantt')).toBe(true));
      const liens = qa(el, 'a').map((a) => norm(a.textContent));
      expect(liens.indexOf('Tâches')).toBeGreaterThanOrEqual(0);
      expect(liens.indexOf('Gantt')).toBe(liens.indexOf('Tâches') + 1);
      expect(liens.indexOf('Budget')).toBe(liens.indexOf('Gantt') + 1);
      const lien = qa(el, 'a').find((a) => norm(a.textContent) === 'Gantt')!;
      expect(lien.getAttribute('href')).toBe(`/projets/${m.projet.id}/gantt`);
    });
  });

  describe('F25-C2 ordre des lignes', () => {
    it('F25-C2 phase puis ses tâches triées par date de début ; « Sans phase » en dernier', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      const ordre = qa(el, '[data-testid="gantt-phase"], [data-testid="gantt-tache"]').map((l) =>
        l.dataset['testid'] === 'gantt-phase' ? `phase:${l.dataset['phaseId']}` : `tache:${l.dataset['tacheId']}`);
      expect(ordre).toEqual([
        `phase:${m.p1.id}`, `tache:${m.a.id}`, `tache:${m.e.id}`,
        `phase:${m.p2.id}`, `tache:${m.b.id}`,
        'phase:sans-phase', `tache:${m.c.id}`,
      ]);
    });

    it('F25-C2 les lignes de phase affichent le nom de la phase, la ligne « Sans phase » son libellé', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(norm(q(el, `[data-testid="gantt-phase"][data-phase-id="${m.p1.id}"]`).textContent)).toContain('Conception');
      expect(norm(q(el, `[data-testid="gantt-phase"][data-phase-id="${m.p2.id}"]`).textContent)).toContain('Réalisation');
      expect(norm(q(el, '[data-testid="gantt-phase"][data-phase-id="sans-phase"]').textContent)).toContain('Sans phase');
    });

    it('F25-C2 la phase a une barre de synthèse de sa date de début à sa date de fin (Conception : 23→25 = 0 px, 36 px)', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      const b = q(el, `[data-testid="gantt-barre-phase"][data-phase-id="${m.p1.id}"]`);
      expect(b.style.left).toBe('0px');
      expect(b.style.width).toBe('36px');
    });

    it('F25-C2 cas limite : une tâche dont la phase n\'existe plus est rangée sous « Sans phase »', async () => {
      const m = await creerMonde('orpheline');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 1);
      const ordre = qa(el, '[data-testid="gantt-phase"], [data-testid="gantt-tache"]')
        .map((l) => l.dataset['phaseId'] ?? l.dataset['tacheId'])
        .filter((x) => x === 'sans-phase' || x === m.orph!.id);
      expect(ordre).toEqual(['sans-phase', m.orph!.id]);
    });
  });

  describe('F25-C3 barres, jalons, aujourd\'hui', () => {
    it('F25-C3 barres de tâche : left/width = jours depuis le 23/11 × 12 px (zoom Semaine par défaut)', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      const attendu: [Tache, string, string][] = [[m.a, '0px', '36px'], [m.e, '12px', '12px'], [m.b, '36px', '24px'], [m.c, '36px', '12px']];
      for (const [t, gauche, largeur] of attendu) {
        expect(barre(el, t.id).style.left, t.nom).toBe(gauche);
        expect(barre(el, t.id).style.width, t.nom).toBe(largeur);
      }
    });

    it('F25-C3 jalon : losange à sa date (data-date), left = jours depuis le début × largeur', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await vi.waitFor(() => expect(qa(el, '[data-testid="gantt-jalon"]')).toHaveLength(1));
      const j = q(el, '[data-testid="gantt-jalon"][data-date="2026-11-27"]');
      expect(j.style.left).toBe('48px');
      expect(norm(j.textContent) + (j.getAttribute('aria-label') ?? '') + (j.getAttribute('title') ?? '')).toContain('Livraison');
    });

    it('F25-C3 la ligne « aujourd\'hui » (26/11) est placée à 36 px', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(q(el, '[data-testid="gantt-aujourdhui"]').style.left).toBe('36px');
    });

    it('F25-C3 cas limite : aujourd\'hui hors de l\'échelle → pas de ligne', async () => {
      vi.setSystemTime(new Date(2027, 2, 1));
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(el.querySelector('[data-testid="gantt-aujourdhui"]')).toBeNull();
    });

    it('F25-C3 cas limite : une tâche qui dépasse la fin du projet élargit l\'échelle (barre à sa vraie position)', async () => {
      const m = await creerMonde('vide');
      await firstValueFrom(TestBed.inject(TacheService).create(tacheDe(m.projet.id, 'Tardive', { dateDebut: '2026-12-01', dateFin: '2026-12-02' })));
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 1);
      const b = q(el, '[data-testid="gantt-barre"]');
      expect(b.style.left).toBe('96px'); // 8 jours depuis le 23/11
      expect(b.style.width).toBe('24px');
    });
  });

  describe('F25-C4 dépendances', () => {
    it('F25-C4 une flèche par dépendance fin → début (data-de = prédécesseur, data-vers = successeur)', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      const fleches = qa(el, '[data-testid="gantt-dependance"]');
      expect(fleches).toHaveLength(1);
      expect(fleches[0].dataset['de']).toBe(m.a.id);
      expect(fleches[0].dataset['vers']).toBe(m.b.id);
    });

    it('F25-C4 sans conflit, la flèche n\'est pas marquée data-conflit="true"', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(q(el, '[data-testid="gantt-dependance"]').getAttribute('data-conflit')).not.toBe('true');
    });

    it('F25-C4 dépendance en conflit (F14-C3) : data-conflit="true"', async () => {
      const m = await creerMonde('retard');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 2);
      const f = q(el, `[data-testid="gantt-dependance"][data-de="${m.x!.id}"][data-vers="${m.y!.id}"]`);
      expect(f.getAttribute('data-conflit')).toBe('true');
    });

    it('F25-C4 cas limite : aucune dépendance → aucune flèche', async () => {
      const m = await creerMonde('orpheline');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 1);
      expect(qa(el, '[data-testid="gantt-dependance"]')).toHaveLength(0);
    });
  });

  describe('F25-C5 zoom et « Aujourd\'hui »', () => {
    it('F25-C5 boutons « Jour », « Semaine », « Mois » ; Semaine pressé par défaut', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(bouton(el, 'Jour')!.getAttribute('aria-pressed')).toBe('false');
      expect(bouton(el, 'Semaine')!.getAttribute('aria-pressed')).toBe('true');
      expect(bouton(el, 'Mois')!.getAttribute('aria-pressed')).toBe('false');
    });

    it('F25-C5 zoom « Jour » : 32 px par jour (Build : left 96, width 64) et aria-pressed suit', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      bouton(el, 'Jour')!.click();
      await vi.waitFor(() => expect(barre(el, m.b.id).style.left).toBe('96px'));
      expect(barre(el, m.b.id).style.width).toBe('64px');
      expect(barre(el, m.a.id).style.width).toBe('96px');
      expect(bouton(el, 'Jour')!.getAttribute('aria-pressed')).toBe('true');
      expect(bouton(el, 'Semaine')!.getAttribute('aria-pressed')).toBe('false');
    });

    it('F25-C5 zoom « Mois » : 4 px par jour (Build : left 12, width 8)', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      bouton(el, 'Mois')!.click();
      await vi.waitFor(() => expect(barre(el, m.b.id).style.left).toBe('12px'));
      expect(barre(el, m.b.id).style.width).toBe('8px');
    });

    it('F25-C5 retour à « Semaine » : 12 px par jour', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      bouton(el, 'Mois')!.click();
      await vi.waitFor(() => expect(barre(el, m.b.id).style.left).toBe('12px'));
      bouton(el, 'Semaine')!.click();
      await vi.waitFor(() => expect(barre(el, m.b.id).style.left).toBe('36px'));
    });

    it('F25-C5 le bouton « Aujourd\'hui » existe et son clic ne casse pas l\'affichage', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      const b = bouton(el, 'Aujourd\'hui');
      expect(b).toBeDefined();
      b!.click();
      await vi.waitFor(() => expect(qa(el, '[data-testid="gantt-tache"]')).toHaveLength(4));
    });
  });

  describe('F25-C6 colonne gauche', () => {
    it('F25-C6 une tâche affiche nom, personne assignée et dates JJ/MM/AAAA', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      const t = norm(ligneT(el, m.a.id).textContent);
      expect(t).toContain('Analyse');
      expect(t).toContain('Zoé Testeuse');
      expect(t).toContain(formatFr('2026-11-23'));
      expect(t).toContain(formatFr('2026-11-25'));
    });

    it('F25-C6 progression : À faire 0, En cours 50, Terminée 100 (aria-valuenow)', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(valeurProgression(ligneT(el, m.b.id))).toBe('0');
      expect(valeurProgression(ligneT(el, m.a.id))).toBe('50');
      expect(valeurProgression(ligneT(el, m.c.id))).toBe('100');
    });

    it('F25-C6 cas limite : une tâche sans personne n\'affiche aucun nom de personne', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(norm(ligneT(el, m.b.id).textContent)).not.toContain('Zoé Testeuse');
    });
  });

  describe('F25-C7 clic sur une barre', () => {
    async function cliquer(compte: number, chefEmail: string | null) {
      TestBed.resetTestingModule();
      configurer(compte);
      const m = await creerMonde('normal', chefEmail);
      const ouvre = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({ afterClosed: () => of(undefined) } as never);
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      barre(el, m.b.id).click();
      await new Promise((r) => setTimeout(r, 20));
      return { ouvre, m };
    }

    it('F25-C7 Alice (Admin) : ouvre TacheFormulaire en modification avec { tache, projetId }', async () => {
      const { ouvre, m } = await cliquer(0, null);
      expect(ouvre).toHaveBeenCalledTimes(1);
      const [composant, config] = ouvre.mock.calls[0] as unknown as [unknown, { data: { tache: Tache; projetId: Id } }];
      expect(composant).toBe(TacheFormulaire);
      expect(config.data.projetId).toBe(m.projet.id);
      expect(config.data.tache.id).toBe(m.b.id);
    });

    it('F25-C7 Camille cheffe de CE projet : ouvre le dialogue', async () => {
      const { ouvre } = await cliquer(2, MOCK_USERS[2].email);
      expect(ouvre).toHaveBeenCalledTimes(1);
    });

    it('F25-C7 Bob (Membre) : rien ne s\'ouvre', async () => {
      const { ouvre } = await cliquer(1, null);
      expect(ouvre).not.toHaveBeenCalled();
    });

    it('F25-C7 Camille sur le projet d\'une AUTRE cheffe (Alice) : rien ne s\'ouvre', async () => {
      const { ouvre } = await cliquer(2, MOCK_USERS[0].email);
      expect(ouvre).not.toHaveBeenCalled();
    });
  });

  describe('F25 cas limite : projet sans tâche', () => {
    it('F25 affiche « Aucune tâche à afficher. Ajoutez des tâches dans l\'onglet Tâches. » et aucune ligne de tâche', async () => {
      const m = await creerMonde('vide');
      const el = await ouvrir(m.projet.id);
      await vi.waitFor(() => expect(norm(el.textContent)).toContain('Aucune tâche à afficher. Ajoutez des tâches dans l\'onglet Tâches.'));
      expect(qa(el, '[data-testid="gantt-tache"]')).toHaveLength(0);
    });

    it('F25 cas limite : avec des tâches, le message d\'état vide est absent', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(norm(el.textContent)).not.toContain('Aucune tâche à afficher.');
    });
  });

  describe('F26-C4 interrupteur « Chemin critique »', () => {
    it('F26-C4 l\'interrupteur est présent, libellé « Chemin critique », désactivé par défaut', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(norm(el.textContent)).toContain('Chemin critique');
      expect(interrupteur(el).getAttribute('aria-checked')).toBe('false');
    });

    it('F26-C4 désactivé : aucune barre n\'est marquée data-critique="true"', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(qa(el, '[data-testid="gantt-barre"]').some((b) => b.dataset['critique'] === 'true')).toBe(false);
    });

    it('F26-C4 activé : Analyse et Build critiques (true), Cadrage et Contrôle non (false)', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      interrupteur(el).click();
      await vi.waitFor(() => expect(barre(el, m.a.id).dataset['critique']).toBe('true'));
      expect(interrupteur(el).getAttribute('aria-checked')).toBe('true');
      expect(barre(el, m.b.id).dataset['critique']).toBe('true');
      expect(barre(el, m.e.id).dataset['critique']).toBe('false');
      expect(barre(el, m.c.id).dataset['critique']).toBe('false');
    });

    it('F26-C4 activé : la flèche entre deux tâches critiques porte data-critique="true"', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      interrupteur(el).click();
      await vi.waitFor(() => expect(q(el, '[data-testid="gantt-dependance"]').dataset['critique']).toBe('true'));
    });

    it('F26-C4 cas limite : flèche vers une tâche non critique → data-critique="false"', async () => {
      const m = await creerMonde('normal');
      await firstValueFrom(TestBed.inject(TacheService).create(tacheDe(m.projet.id, 'Annexe', {
        dateDebut: '2026-11-25', dateFin: '2026-11-25', predecesseurIds: [m.e.id],
      })));
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 5);
      interrupteur(el).click();
      await vi.waitFor(() => expect(barre(el, m.a.id).dataset['critique']).toBe('true'));
      expect(q(el, `[data-testid="gantt-dependance"][data-de="${m.e.id}"]`).dataset['critique']).toBe('false');
    });
  });

  describe('F26-C5 colonne « Marge »', () => {
    it('F26-C5 marges en jours ouvrés : Analyse 0 j, Build 0 j, Contrôle 1 j, Cadrage 3 j', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      const marge = (t: Tache) => norm(q(ligneT(el, t.id), '[data-testid="gantt-marge"]').textContent);
      expect(marge(m.a)).toBe('0 j');
      expect(marge(m.b)).toBe('0 j');
      expect(marge(m.c)).toBe('1 j');
      expect(marge(m.e)).toBe('3 j');
    });

    it('F26-C5 la colonne a l\'en-tête « Marge »', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(norm(el.textContent)).toContain('Marge');
    });

    it('F26-C5 marge négative : « −2 j » (signe moins typographique U+2212) et data-alerte="true"', async () => {
      const m = await creerMonde('retard');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 2);
      const cell = q(ligneT(el, m.x!.id), '[data-testid="gantt-marge"]');
      expect(norm(cell.textContent)).toBe(`${MOINS}2 j`);
      expect(cell.getAttribute('data-alerte')).toBe('true');
    });

    it('F26-C5 marge positive ou nulle : pas de data-alerte="true"', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(q(ligneT(el, m.a.id), '[data-testid="gantt-marge"]').getAttribute('data-alerte')).not.toBe('true');
      expect(q(ligneT(el, m.e.id), '[data-testid="gantt-marge"]').getAttribute('data-alerte')).not.toBe('true');
    });
  });

  describe('F26-C6 dépendances circulaires', () => {
    it('F26-C6 un cycle n\'empêche pas l\'affichage et affiche le message d\'avertissement', async () => {
      const m = await creerMonde('cycle');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 3);
      expect(norm(el.textContent)).toContain('Le calcul du chemin critique ignore des dépendances circulaires.');
      expect(barre(el, m.r!.id)).not.toBeNull();
    });

    it('F26-C6 cas limite : sans cycle, le message est absent', async () => {
      const m = await creerMonde('normal');
      const el = await ouvrir(m.projet.id);
      await attendreLignes(el, 4);
      expect(norm(el.textContent)).not.toContain('dépendances circulaires');
    });
  });
});
