import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../../../core/auth/mock-users';
import { Id } from '../../../../../core/domain/commun.model';
import { Projet } from '../../../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { AffectationService } from '../../../../../core/services/affectation.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProfilService } from '../../../../../core/services/profil.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { SaisieTempsService } from '../../../../../core/services/saisie-temps.service';
import { ProjetFiche } from '../../projet-fiche';
import { ProjetBudget } from './projet-budget';

/*
 * F24-C4 / F24-C3 / F24-C1 sur l'onglet Budget. Sélecteurs de projet-budget.spec.ts : indicateur-budget|planifie|realise|reste
 * (.heures, .montant), taux-manquant, detail-phase / detail-personne avec [data-col="planifie-heures|planifie-montant|..."].
 * Pour un membre : AUCUN .montant, AUCUNE cellule [data-col$="-montant"], pas de « taux manquant », aucun « € » ; heures conservées.
 */
const ALICE = 0;
const BOB = 1;
const CAMILLE = 2;

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const eur = (n: number): string => norm(new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n));

async function creerJeu(chefNom: string | null, over: Partial<Projet> = {}): Promise<Projet> {
  const personnes = TestBed.inject(PersonneService);
  const chef: Id | null = chefNom ? (await firstValueFrom(personnes.list())).find((p) => p.nom === chefNom)!.id : null;
  const profil = (await firstValueFrom(TestBed.inject(ProfilService).list()))[0];
  const base = { profilId: profil.id, competenceIds: [], equipeId: null, lieuId: null, heuresParJour: 7, type: 'salarie' as const, archive: false };
  const alice = await firstValueFrom(personnes.create({ ...base, nom: 'Alice Budget', email: 'alice.budget@example.test', tauxHoraire: 50 }));
  const bob = await firstValueFrom(personnes.create({ ...base, nom: 'Bob Budget', email: 'bob.budget@example.test', tauxHoraire: null }));
  const projet = await firstValueFrom(TestBed.inject(ProjetService).create({
    nom: 'Projet budget droits', client: 'Client', couleur: '#0B7A75', chefDeProjetId: chef, statut: 'confirme',
    dateDebut: '2026-11-02', dateFin: '2026-12-18', typeBudget: 'heures', budget: 100, facturable: true, description: '', ...over,
  }));
  const phases = TestBed.inject(PhaseService);
  const phase = (nom: string, budgetHeures: number | null) =>
    firstValueFrom(phases.create({ projetId: projet.id, nom, dateDebut: '2026-11-02', dateFin: '2026-12-18', couleur: '#0B7A75', budgetHeures }));
  const p1 = await phase('Conception', 60);
  const p2 = await phase('Réalisation', null);
  const affs = TestBed.inject(AffectationService);
  const aff = (personneId: Id, phaseId: Id, dateDebut: string, dateFin: string, heuresParJour: number) =>
    firstValueFrom(affs.create({ personneId, projetId: projet.id, phaseId, tacheId: null, libelle: null, dateDebut, dateFin, heuresParJour, statut: 'confirmee', note: '' }));
  const a1 = await aff(alice.id, p1.id, '2026-11-23', '2026-11-25', 4); // 12 h
  const a2 = await aff(bob.id, p2.id, '2026-11-24', '2026-11-25', 3); // 6 h
  const sais = TestBed.inject(SaisieTempsService);
  const s = (personneId: Id, affectationId: Id | null, date: string, heures: number) =>
    firstValueFrom(sais.create({ personneId, projetId: projet.id, affectationId, date, heures }));
  await s(alice.id, a1.id, '2026-11-24', 4);
  await s(alice.id, null, '2026-11-26', 2);
  await s(bob.id, a2.id, '2026-11-25', 1.5);
  return projet;
}

async function ouvrir(compte: number, chefNom: string | null, over: Partial<Projet> = {}): Promise<HTMLElement> {
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const projet = await creerJeu(chefNom, over);
  const h = await RouterTestingHarness.create();
  await h.navigateByUrl(`/projets/${projet.id}/budget`);
  const el = h.routeNativeElement as HTMLElement;
  await vi.waitFor(() => expect(norm(el.querySelector('[data-testid="indicateur-planifie"] .heures')?.textContent)).toContain('18 h'));
  await vi.waitFor(() => expect(el.querySelectorAll('[data-testid="detail-personne"] tbody tr').length).toBe(2));
  await new Promise<void>((r) => setTimeout(r, 20));
  return el;
}

describe('ProjetBudget : droits F24', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'projets/:id', component: ProjetFiche, children: [{ path: 'budget', component: ProjetBudget }] }]),
        provideMockServices(),
        { provide: AuthService, useClass: MockEntraIdAuthService },
        { provide: MOCK_LATENCE_MS, useValue: 0 },
      ],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('F24-C4 Membre : aucun montant dans l\'onglet Budget (pas de .montant, pas de colonne *-montant, pas de « € », pas de « taux manquant »)', async () => {
    const el = await ouvrir(BOB, 'Camille Lefèvre');
    expect(el.querySelectorAll('.montant')).toHaveLength(0);
    expect(el.querySelectorAll('[data-col$="-montant"]')).toHaveLength(0);
    expect(el.querySelector('[data-testid="taux-manquant"]')).toBeNull();
    expect(norm(el.textContent)).not.toContain('taux manquant');
    expect(norm(el.textContent)).not.toContain('€');
  });

  it('F24-C4 Membre : les heures restent affichées (budget, planifié, réalisé, reste, tableaux par phase et par personne)', async () => {
    const el = await ouvrir(BOB, 'Camille Lefèvre');
    const heures = (id: string): string => norm(el.querySelector(`[data-testid="${id}"] .heures`)?.textContent);
    expect(heures('indicateur-budget')).toContain('100 h');
    expect(heures('indicateur-planifie')).toContain('18 h');
    expect(heures('indicateur-realise')).toContain('7,5 h');
    expect(heures('indicateur-reste')).toContain('82 h');
    const phase = Array.from(el.querySelectorAll('[data-testid="detail-phase"] tbody tr')).find((r) => norm(r.textContent).includes('Conception'))!;
    expect(norm(phase.querySelector('[data-col="planifie-heures"]')?.textContent)).toContain('12');
    expect(el.querySelectorAll('[data-testid="detail-personne"] tbody tr')).toHaveLength(2);
  });

  it('F24-C4 Membre sur un budget de type montant : aucune valeur en devise (ni 1000 €, ni mention du budget montant)', async () => {
    const el = await ouvrir(BOB, 'Camille Lefèvre', { typeBudget: 'montant', budget: 1000 });
    expect(el.querySelectorAll('.montant')).toHaveLength(0);
    expect(norm(el.textContent)).not.toContain(eur(1000));
    expect(norm(el.textContent)).not.toContain('€');
  });

  it('F24-C3 Cheffe sur un projet qui n\'est PAS le sien : les montants restent visibles (F24-C4 ne vise que les membres)', async () => {
    const el = await ouvrir(CAMILLE, 'Alice Admin');
    expect(norm(el.querySelector('[data-testid="indicateur-planifie"] .montant')?.textContent)).toContain(eur(600));
    expect(norm(el.querySelector('[data-testid="indicateur-realise"] .montant')?.textContent)).toContain(eur(300));
    expect(el.querySelector('[data-testid="taux-manquant"]')).not.toBeNull();
    const t = el.querySelector('[data-testid="detail-personne"]')!;
    expect(t.querySelectorAll('[data-col="planifie-montant"]').length).toBeGreaterThan(0);
  });

  it('F24-C3 Cheffe sur SON projet : les montants sont visibles', async () => {
    const el = await ouvrir(CAMILLE, 'Camille Lefèvre');
    expect(norm(el.querySelector('[data-testid="indicateur-planifie"] .montant')?.textContent)).toContain(eur(600));
    expect(el.querySelector('[data-testid="taux-manquant"]')).not.toBeNull();
  });

  it('F24-C1 Admin : les montants sont visibles sur un projet dont il n\'est pas chef', async () => {
    const el = await ouvrir(ALICE, 'Camille Lefèvre');
    expect(norm(el.querySelector('[data-testid="indicateur-planifie"] .montant')?.textContent)).toContain(eur(600));
    expect(norm(el.querySelector('[data-testid="indicateur-realise"] .montant')?.textContent)).toContain(eur(300));
    expect(el.querySelectorAll('[data-col$="-montant"]').length).toBeGreaterThan(0);
  });
});
