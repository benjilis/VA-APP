import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { Id } from '../../../../../core/domain/commun.model';
import { Personne } from '../../../../../core/domain/personne.model';
import { Projet } from '../../../../../core/domain/projet.model';
import { AffectationService } from '../../../../../core/services/affectation.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProfilService } from '../../../../../core/services/profil.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { SaisieTempsService } from '../../../../../core/services/saisie-temps.service';
import { ProjetFiche } from '../../projet-fiche';
import { ProjetBudget } from './projet-budget';

/*
 * Sélecteurs imposés (voir rapport du testeur) :
 *  [data-testid="indicateur-budget|planifie|realise|reste"] contenant .heures et .montant
 *  [data-testid="taux-manquant"], [data-testid="aucun-budget"]
 *  table[data-testid="detail-phase|detail-personne"] : tbody tr, 1re cellule = libellé, cellules [data-col="..."]
 */

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const eur = (n: number): string =>
  norm(new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n));

interface Jeu { projet: Projet; alice: Personne; bob: Personne }

async function creerJeu(over: Partial<Projet> = {}): Promise<Jeu> {
  const profil = (await firstValueFrom(TestBed.inject(ProfilService).list()))[0];
  const pers = TestBed.inject(PersonneService);
  const base = { email: '', profilId: profil.id, competenceIds: [], equipeId: null, lieuId: null, heuresParJour: 7, type: 'salarie' as const, archive: false };
  const alice = await firstValueFrom(pers.create({ ...base, nom: 'Alice Budget', email: 'alice.budget@example.test', tauxHoraire: 50 }));
  const bob = await firstValueFrom(pers.create({ ...base, nom: 'Bob Budget', email: 'bob.budget@example.test', tauxHoraire: null }));
  const projet = await firstValueFrom(TestBed.inject(ProjetService).create({
    nom: 'Projet Budget Test', client: 'Client', couleur: '#0B7A75', chefDeProjetId: null, statut: 'confirme',
    dateDebut: '2026-11-02', dateFin: '2026-12-18', typeBudget: 'heures', budget: 100, facturable: true, description: '', ...over,
  }));
  const phases = TestBed.inject(PhaseService);
  const phase = (nom: string, budgetHeures: number | null) =>
    firstValueFrom(phases.create({ projetId: projet.id, nom, dateDebut: '2026-11-02', dateFin: '2026-12-18', couleur: '#0B7A75', budgetHeures }));
  const p1 = await phase('Conception', 60);
  const p2 = await phase('Réalisation', null);
  const affs = TestBed.inject(AffectationService);
  const aff = (personneId: Id, phaseId: Id, dateDebut: string, dateFin: string, heuresParJour: number, statut: 'confirmee' | 'provisoire' = 'confirmee') =>
    firstValueFrom(affs.create({ personneId, projetId: projet.id, phaseId, tacheId: null, libelle: null, dateDebut, dateFin, heuresParJour, statut, note: '' }));
  const a1 = await aff(alice.id, p1.id, '2026-11-23', '2026-11-25', 4); // 12 h
  const a2 = await aff(bob.id, p2.id, '2026-11-24', '2026-11-25', 3); // 6 h
  await aff(alice.id, p1.id, '2026-11-26', '2026-11-27', 5, 'provisoire'); // ignorée
  const sais = TestBed.inject(SaisieTempsService);
  const s = (personneId: Id, affectationId: Id | null, date: string, heures: number) =>
    firstValueFrom(sais.create({ personneId, projetId: projet.id, affectationId, date, heures }));
  await s(alice.id, a1.id, '2026-11-24', 4);
  await s(alice.id, null, '2026-11-26', 2); // aujourd'hui inclus
  await s(alice.id, null, '2026-11-27', 3); // futur exclu
  await s(bob.id, a2.id, '2026-11-25', 1.5);
  return { projet, alice, bob };
}

async function ouvrir(url: string): Promise<RouterTestingHarness> {
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  return harness;
}

function texteDe(el: Element, testid: string): string {
  return norm(el.querySelector(`[data-testid="${testid}"]`)?.textContent);
}

function ligne(table: Element, libelle: string): HTMLElement {
  const tr = Array.from(table.querySelectorAll('tbody tr')).find((r) => norm(r.children[0]?.textContent).includes(libelle));
  expect(tr, `ligne « ${libelle} »`).toBeDefined();
  return tr as HTMLElement;
}
const col = (tr: Element, c: string): string => norm(tr.querySelector(`[data-col="${c}"]`)?.textContent);

describe('ProjetBudget (/projets/:id/budget)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'projets/:id',
            component: ProjetFiche,
            children: [
              { path: 'budget', component: ProjetBudget },
            ],
          },
        ]),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
      ],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  async function ouvrirBudget(over: Partial<Projet> = {}): Promise<{ el: HTMLElement; jeu: Jeu }> {
    const jeu = await creerJeu(over);
    const h = await ouvrir(`/projets/${jeu.projet.id}/budget`);
    return { el: h.routeNativeElement as HTMLElement, jeu };
  }

  it('F21-C1 affiche budget, planifié total, réalisé à date et reste à planifier en heures', async () => {
    const { el } = await ouvrirBudget();
    await vi.waitFor(() => expect(texteDe(el, 'indicateur-planifie')).toContain('18 h'));
    expect(norm(el.querySelector('[data-testid="indicateur-budget"] .heures')?.textContent)).toContain('100 h');
    expect(norm(el.querySelector('[data-testid="indicateur-planifie"] .heures')?.textContent)).toContain('18 h');
    expect(norm(el.querySelector('[data-testid="indicateur-realise"] .heures')?.textContent)).toContain('7,5 h');
    expect(norm(el.querySelector('[data-testid="indicateur-reste"] .heures')?.textContent)).toContain('82 h');
  });

  it('F21-C1 affiche planifié et réalisé en DEVISE (heures x taux ; sans taux → 0) avec la mention « taux manquant »', async () => {
    const { el } = await ouvrirBudget();
    await vi.waitFor(() => expect(texteDe(el, 'indicateur-planifie')).toContain('18 h'));
    expect(norm(el.querySelector('[data-testid="indicateur-planifie"] .montant')?.textContent)).toContain(eur(600));
    expect(norm(el.querySelector('[data-testid="indicateur-realise"] .montant')?.textContent)).toContain(eur(300));
    expect(texteDe(el, 'taux-manquant')).toContain('taux manquant');
  });

  it('F21-C1 budget de type montant : budget et reste affichés en DEVISE (1000 - 600 = 400)', async () => {
    const { el } = await ouvrirBudget({ typeBudget: 'montant', budget: 1000 });
    await vi.waitFor(() => expect(texteDe(el, 'indicateur-budget')).toContain(eur(1000)));
    expect(norm(el.querySelector('[data-testid="indicateur-reste"] .montant')?.textContent)).toContain(eur(400));
  });

  it('F21-C1 cas limite : pas de mention « taux manquant » quand tout le monde a un taux', async () => {
    const jeu = await creerJeu();
    const affs = TestBed.inject(AffectationService);
    for (const a of await firstValueFrom(affs.list())) {
      if (a.personneId === jeu.bob.id) await firstValueFrom(affs.delete(a.id));
    }
    for (const s of await firstValueFrom(TestBed.inject(SaisieTempsService).list())) {
      if (s.personneId === jeu.bob.id) await firstValueFrom(TestBed.inject(SaisieTempsService).delete(s.id));
    }
    const h = await ouvrir(`/projets/${jeu.projet.id}/budget`);
    const el = h.routeNativeElement as HTMLElement;
    await vi.waitFor(() => expect(texteDe(el, 'indicateur-planifie')).toContain('12 h'));
    expect(el.querySelector('[data-testid="taux-manquant"]')).toBeNull();
  });

  it('F21-C1 cas limite : budget dépassé → reste négatif marqué en alerte (classe « alerte », data-alerte="true")', async () => {
    const { el } = await ouvrirBudget({ budget: 10 });
    await vi.waitFor(() => expect(texteDe(el, 'indicateur-reste')).toContain('-8'));
    const reste = el.querySelector('[data-testid="indicateur-reste"]')!;
    expect(reste.classList.contains('alerte')).toBe(true);
    expect(reste.getAttribute('data-alerte')).toBe('true');
  });

  it('F21-C1 cas nominal : reste positif sans marque d\'alerte', async () => {
    const { el } = await ouvrirBudget();
    await vi.waitFor(() => expect(texteDe(el, 'indicateur-reste')).toContain('82'));
    const reste = el.querySelector('[data-testid="indicateur-reste"]')!;
    expect(reste.classList.contains('alerte')).toBe(false);
    expect(reste.getAttribute('data-alerte')).not.toBe('true');
  });

  it('F21-C2 tableau par phase : planifié, réalisé et reste en heures et DEVISE', async () => {
    const { el } = await ouvrirBudget();
    await vi.waitFor(() => expect(el.querySelectorAll('[data-testid="detail-phase"] tbody tr').length).toBeGreaterThanOrEqual(2));
    const t = el.querySelector('[data-testid="detail-phase"]')!;
    const conception = ligne(t, 'Conception');
    expect(col(conception, 'planifie-heures')).toContain('12');
    expect(col(conception, 'planifie-montant')).toContain(eur(600));
    expect(col(conception, 'realise-heures')).toContain('4');
    expect(col(conception, 'realise-montant')).toContain(eur(200));
    expect(col(conception, 'reste-heures')).toContain('48');
    const realisation = ligne(t, 'Réalisation');
    expect(col(realisation, 'planifie-heures')).toContain('6');
    expect(col(realisation, 'planifie-montant')).toContain(eur(0));
    expect(norm(realisation.textContent)).toContain('taux manquant');
    expect(norm(ligne(t, 'Sans phase').textContent)).toContain('2');
  });

  it('F21-C2 tableau par personne : mêmes colonnes, « taux manquant » sur la personne sans taux', async () => {
    const { el } = await ouvrirBudget();
    await vi.waitFor(() => expect(el.querySelectorAll('[data-testid="detail-personne"] tbody tr').length).toBe(2));
    const t = el.querySelector('[data-testid="detail-personne"]')!;
    const alice = ligne(t, 'Alice Budget');
    expect(col(alice, 'planifie-heures')).toContain('12');
    expect(col(alice, 'planifie-montant')).toContain(eur(600));
    expect(col(alice, 'realise-heures')).toContain('6');
    expect(col(alice, 'realise-montant')).toContain(eur(300));
    expect(norm(alice.textContent)).not.toContain('taux manquant');
    const bob = ligne(t, 'Bob Budget');
    expect(col(bob, 'planifie-montant')).toContain(eur(0));
    expect(col(bob, 'realise-heures')).toContain('1,5');
    expect(norm(bob.textContent)).toContain('taux manquant');
  });

  it('F21-C4 projet sans budget : « Aucun budget défini. », planifié et réalisé seuls (ni budget ni reste)', async () => {
    const { el } = await ouvrirBudget({ typeBudget: 'aucun', budget: 0 });
    await vi.waitFor(() => expect(texteDe(el, 'aucun-budget')).toBe('Aucun budget défini.'));
    expect(texteDe(el, 'indicateur-planifie')).toContain('18 h');
    expect(texteDe(el, 'indicateur-realise')).toContain('7,5 h');
    expect(el.querySelector('[data-testid="indicateur-budget"]')).toBeNull();
    expect(el.querySelector('[data-testid="indicateur-reste"]')).toBeNull();
  });

  it('F21-C4 cas limite : avec budget, le message « Aucun budget défini. » est absent', async () => {
    const { el } = await ouvrirBudget();
    await vi.waitFor(() => expect(texteDe(el, 'indicateur-planifie')).toContain('18 h'));
    expect(el.querySelector('[data-testid="aucun-budget"]')).toBeNull();
    expect(norm(el.textContent)).not.toContain('Aucun budget défini.');
  });

  it('F21 cas limite : un projet sans affectation ni saisie affiche des zéros (pas d\'erreur)', async () => {
    const projet = await firstValueFrom(TestBed.inject(ProjetService).create({
      nom: 'Projet Vide Budget', client: 'C', couleur: '#0B7A75', chefDeProjetId: null, statut: 'confirme',
      dateDebut: '2026-11-02', dateFin: '2026-12-18', typeBudget: 'heures', budget: 50, facturable: true, description: '',
    }));
    const h = await ouvrir(`/projets/${projet.id}/budget`);
    const el = h.routeNativeElement as HTMLElement;
    await vi.waitFor(() => expect(texteDe(el, 'indicateur-planifie')).toContain('0 h'));
    expect(texteDe(el, 'indicateur-reste')).toContain('50 h');
    expect(texteDe(el, 'indicateur-realise')).toContain('0 h');
  });
});
