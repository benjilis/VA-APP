import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { LONGUEUR_NOTE_MAX } from '../../../../../core/domain/constantes';
import { Id } from '../../../../../core/domain/commun.model';
import { Projet } from '../../../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { AffectationService } from '../../../../../core/services/affectation.service';
import { JalonService } from '../../../../../core/services/jalon.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { ProfilService } from '../../../../../core/services/profil.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { RapportHebdoService } from '../../../../../core/services/rapport-hebdo.service';
import { SaisieTempsService } from '../../../../../core/services/saisie-temps.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { formatFr } from '../../../../../core/utils/dates';
import { ProjetFiche } from '../../projet-fiche';
import { ProjetRapport } from './projet-rapport';

/*
 * Sélecteurs imposés (voir rapport du testeur) :
 *  input[type="date"][aria-label="Semaine"] (valeur = lundi, défaut lundi courant), [data-testid="semaine-lundi"] (texte JJ/MM/AAAA)
 *  [data-section="terminees|en-cours|jalons-a-venir|jalons-en-retard"] avec des <li> ; vide → « Rien à signaler. »
 *  [data-testid="budget-consomme|heures-planifiees|heures-realisees"]
 *  textarea[aria-label="Risques"], textarea[aria-label="Actions"], bouton « Enregistrer », bouton « Imprimer » (.no-print)
 */

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const SEMAINE = '2026-11-23'; // lundi de la semaine du 26/11/2026

async function creerProjet(over: Partial<Projet> = {}): Promise<Projet> {
  return firstValueFrom(TestBed.inject(ProjetService).create({
    nom: 'Projet Rapport Test', client: 'Client', couleur: '#0B7A75', chefDeProjetId: null, statut: 'confirme',
    dateDebut: '2026-11-02', dateFin: '2026-12-18', typeBudget: 'heures', budget: 100, facturable: true, description: '', ...over,
  }));
}

async function remplir(projet: Projet): Promise<void> {
  const profil = (await firstValueFrom(TestBed.inject(ProfilService).list()))[0];
  const alice = await firstValueFrom(TestBed.inject(PersonneService).create({
    nom: 'Alice Rapport', email: 'alice.rapport@example.test', profilId: profil.id, competenceIds: [], equipeId: null,
    lieuId: null, heuresParJour: 7, tauxHoraire: 50, type: 'salarie', archive: false,
  }));
  const taches = TestBed.inject(TacheService);
  const t = (nom: string, statut: 'a_faire' | 'en_cours' | 'terminee', dateDebut: string, dateFin: string) =>
    firstValueFrom(taches.create({ projetId: projet.id, phaseId: null, nom, personneId: null, dateDebut, dateFin, heuresEstimees: 8, statut, predecesseurIds: [] }));
  await t('Tâche finie cette semaine', 'terminee', '2026-11-16', '2026-11-24');
  await t('Tâche finie avant', 'terminee', '2026-11-02', '2026-11-10');
  await t('Tâche en cours', 'en_cours', '2026-11-20', '2026-12-04');
  const jalons = TestBed.inject(JalonService);
  const j = (nom: string, date: string, statut: 'a_venir' | 'atteint' | 'manque') =>
    firstValueFrom(jalons.create({ projetId: projet.id, nom, date, statut }));
  await j('Jalon proche', '2026-12-03', 'a_venir');
  await j('Jalon lointain', '2026-12-20', 'a_venir');
  await j('Jalon en retard', '2026-11-20', 'a_venir');
  await j('Jalon atteint', '2026-11-10', 'atteint');
  const affs = TestBed.inject(AffectationService);
  const aff = (personneId: Id, dateDebut: string, dateFin: string, heuresParJour: number, statut: 'confirmee' | 'provisoire') =>
    firstValueFrom(affs.create({ personneId, projetId: projet.id, phaseId: null, tacheId: null, libelle: null, dateDebut, dateFin, heuresParJour, statut, note: '' }));
  await aff(alice.id, '2026-11-23', '2026-11-27', 4, 'confirmee'); // 20 h
  await aff(alice.id, '2026-11-23', '2026-11-23', 5, 'provisoire'); // ignorée
  const sais = TestBed.inject(SaisieTempsService);
  const s = (date: string, heures: number) => firstValueFrom(sais.create({ personneId: alice.id, projetId: projet.id, affectationId: null, date, heures }));
  await s('2026-11-24', 5);
  await s('2026-11-26', 3);
  await s('2026-11-18', 4); // semaine précédente
}

describe('ProjetRapport (/projets/:id/rapport)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'projets/:id', component: ProjetFiche, children: [{ path: 'rapport', component: ProjetRapport }] },
        ]),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
      ],
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  async function ouvrirRapport(over: Partial<Projet> = {}, avecDonnees = true): Promise<{ el: HTMLElement; projet: Projet }> {
    const projet = await creerProjet(over);
    if (avecDonnees) await remplir(projet);
    const h = await RouterTestingHarness.create();
    await h.navigateByUrl(`/projets/${projet.id}/rapport`);
    return { el: h.routeNativeElement as HTMLElement, projet };
  }
  const section = (el: HTMLElement, nom: string): HTMLElement => el.querySelector(`[data-section="${nom}"]`) as HTMLElement;
  const items = (el: HTMLElement, nom: string): string[] => Array.from(section(el, nom)?.querySelectorAll('li') ?? []).map((li) => norm(li.textContent));
  const testid = (el: HTMLElement, id: string): string => norm(el.querySelector(`[data-testid="${id}"]`)?.textContent);
  const champ = (el: HTMLElement, nom: string): HTMLTextAreaElement => el.querySelector(`textarea[aria-label="${nom}"]`) as HTMLTextAreaElement;
  const bouton = (el: HTMLElement, libelle: string): HTMLButtonElement =>
    Array.from(el.querySelectorAll('button')).find((b) => norm(b.textContent) === libelle) as HTMLButtonElement;
  async function saisir(el: HTMLElement, nom: string, valeur: string): Promise<void> {
    const c = champ(el, nom);
    c.value = valeur;
    c.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise<void>((r) => setTimeout(r, 0));
  }
  async function changerSemaine(el: HTMLElement, iso: string): Promise<void> {
    const i = el.querySelector('input[type="date"][aria-label="Semaine"]') as HTMLInputElement;
    i.value = iso;
    i.dispatchEvent(new Event('input', { bubbles: true }));
    i.dispatchEvent(new Event('change', { bubbles: true }));
  }

  it('F22-C1 la semaine par défaut est la semaine courante (lundi 23/11/2026)', async () => {
    const { el } = await ouvrirRapport();
    await vi.waitFor(() => expect(testid(el, 'semaine-lundi')).toContain(formatFr(SEMAINE)));
    const i = el.querySelector('input[type="date"][aria-label="Semaine"]') as HTMLInputElement;
    expect(i.value).toBe(SEMAINE);
  });

  it('F22-C1 liste les tâches terminées et les tâches en cours de la semaine', async () => {
    const { el } = await ouvrirRapport();
    await vi.waitFor(() => expect(items(el, 'terminees')).toEqual([expect.stringContaining('Tâche finie cette semaine')]));
    expect(items(el, 'en-cours')).toEqual([expect.stringContaining('Tâche en cours')]);
  });

  it('F22-C1 liste les jalons des 14 prochains jours et les jalons en retard', async () => {
    const { el } = await ouvrirRapport();
    await vi.waitFor(() => expect(items(el, 'jalons-a-venir')).toEqual([expect.stringContaining('Jalon proche')]));
    expect(items(el, 'jalons-en-retard')).toEqual([expect.stringContaining('Jalon en retard')]);
  });

  it('F22-C1 affiche le % du budget consommé (12 h réalisées / 100 h = 12 %)', async () => {
    const { el } = await ouvrirRapport();
    await vi.waitFor(() => expect(testid(el, 'budget-consomme')).toContain('12 %'));
  });

  it('F22-C1 affiche les heures planifiées (20 h) vs réalisées (8 h) de la semaine', async () => {
    const { el } = await ouvrirRapport();
    await vi.waitFor(() => expect(testid(el, 'heures-planifiees')).toContain('20 h'));
    expect(testid(el, 'heures-realisees')).toContain('8 h');
  });

  it('F22-C1 changer de semaine recalcule le rapport (semaine du 16/11 : 4 h réalisées, plus de tâche terminée listée)', async () => {
    const { el } = await ouvrirRapport();
    await vi.waitFor(() => expect(testid(el, 'heures-realisees')).toContain('8 h'));
    await changerSemaine(el, '2026-11-18'); // un mercredi → lundi 16/11
    await vi.waitFor(() => expect(testid(el, 'semaine-lundi')).toContain(formatFr('2026-11-16')));
    await vi.waitFor(() => expect(testid(el, 'heures-realisees')).toContain('4 h'));
    expect(testid(el, 'heures-planifiees')).toContain('0 h');
    expect(items(el, 'terminees').join(' ')).not.toContain('Tâche finie cette semaine');
  });

  it('F22 cas limite : semaine sans activité → sections vides avec « Rien à signaler. »', async () => {
    const { el } = await ouvrirRapport({}, false);
    await vi.waitFor(() => expect(section(el, 'terminees')).toBeTruthy());
    for (const nom of ['terminees', 'en-cours', 'jalons-a-venir', 'jalons-en-retard']) {
      expect(norm(section(el, nom).textContent), nom).toContain('Rien à signaler.');
      expect(section(el, nom).querySelectorAll('li').length, nom).toBe(0);
    }
  });

  it('F22 cas limite : une section renseignée n\'affiche pas « Rien à signaler. »', async () => {
    const { el } = await ouvrirRapport();
    await vi.waitFor(() => expect(items(el, 'terminees').length).toBe(1));
    expect(norm(section(el, 'terminees').textContent)).not.toContain('Rien à signaler.');
  });

  it('F22-C2 enregistre « Risques » et « Actions » avec le rapport de la semaine (un rapport par projet et par lundi)', async () => {
    const { el, projet } = await ouvrirRapport();
    await vi.waitFor(() => expect(champ(el, 'Risques')).toBeTruthy());
    await saisir(el, 'Risques', 'Retard fournisseur');
    await saisir(el, 'Actions', 'Relancer lundi');
    bouton(el, 'Enregistrer').click();
    await vi.waitFor(async () => {
      const l = (await firstValueFrom(TestBed.inject(RapportHebdoService).list())).filter((r) => r.projetId === projet.id);
      expect(l).toHaveLength(1);
      expect(l[0]).toMatchObject({ semaine: SEMAINE, risques: 'Retard fournisseur', actions: 'Relancer lundi' });
    });
  });

  it('F22-C2 un nouvel enregistrement la même semaine met à jour le rapport existant (pas de doublon)', async () => {
    const { el, projet } = await ouvrirRapport();
    await vi.waitFor(() => expect(champ(el, 'Risques')).toBeTruthy());
    await saisir(el, 'Risques', 'V1');
    bouton(el, 'Enregistrer').click();
    await vi.waitFor(async () =>
      expect((await firstValueFrom(TestBed.inject(RapportHebdoService).list())).filter((r) => r.projetId === projet.id)).toHaveLength(1));
    await saisir(el, 'Risques', 'V2');
    bouton(el, 'Enregistrer').click();
    await vi.waitFor(async () => {
      const l = (await firstValueFrom(TestBed.inject(RapportHebdoService).list())).filter((r) => r.projetId === projet.id);
      expect(l).toHaveLength(1);
      expect(l[0].risques).toBe('V2');
    });
  });

  it('F22-C2 relit un rapport existant à l\'ouverture et au retour sur la semaine', async () => {
    const projet = await creerProjet();
    await firstValueFrom(TestBed.inject(RapportHebdoService).create({ projetId: projet.id, semaine: SEMAINE, risques: 'Risque connu', actions: 'Action connue' }));
    const h = await RouterTestingHarness.create();
    await h.navigateByUrl(`/projets/${projet.id}/rapport`);
    const el = h.routeNativeElement as HTMLElement;
    await vi.waitFor(() => expect(champ(el, 'Risques')?.value).toBe('Risque connu'));
    expect(champ(el, 'Actions').value).toBe('Action connue');
    await changerSemaine(el, '2026-11-16');
    await vi.waitFor(() => expect(champ(el, 'Risques').value).toBe(''));
    expect(champ(el, 'Actions').value).toBe('');
    await changerSemaine(el, SEMAINE);
    await vi.waitFor(() => expect(champ(el, 'Risques').value).toBe('Risque connu'));
    expect(champ(el, 'Actions').value).toBe('Action connue');
  });

  it('F22-C2 cas limite : texte de LONGUEUR_NOTE_MAX caractères accepté, au-delà l\'enregistrement est désactivé et rien n\'est écrit', async () => {
    const { el, projet } = await ouvrirRapport();
    await vi.waitFor(() => expect(champ(el, 'Risques')).toBeTruthy());
    await saisir(el, 'Risques', 'x'.repeat(LONGUEUR_NOTE_MAX + 1));
    await vi.waitFor(() => expect(bouton(el, 'Enregistrer').disabled).toBe(true));
    bouton(el, 'Enregistrer').click();
    expect((await firstValueFrom(TestBed.inject(RapportHebdoService).list())).filter((r) => r.projetId === projet.id)).toHaveLength(0);
    await saisir(el, 'Risques', 'x'.repeat(LONGUEUR_NOTE_MAX));
    await vi.waitFor(() => expect(bouton(el, 'Enregistrer').disabled).toBe(false));
  });

  it('F22-C2 cas limite : le champ « Actions » est aussi limité à LONGUEUR_NOTE_MAX', async () => {
    const { el } = await ouvrirRapport();
    await vi.waitFor(() => expect(champ(el, 'Actions')).toBeTruthy());
    await saisir(el, 'Actions', 'y'.repeat(LONGUEUR_NOTE_MAX + 1));
    await vi.waitFor(() => expect(bouton(el, 'Enregistrer').disabled).toBe(true));
  });

  it('F22-C3 le bouton « Imprimer » appelle window.print', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const { el } = await ouvrirRapport();
    await vi.waitFor(() => expect(bouton(el, 'Imprimer')).toBeTruthy());
    bouton(el, 'Imprimer').click();
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('F22-C3 les commandes (Imprimer, Enregistrer, sélecteur de semaine) portent la classe « no-print » et une règle @media print masque la barre latérale', async () => {
    const { el } = await ouvrirRapport();
    await vi.waitFor(() => expect(bouton(el, 'Imprimer')).toBeTruthy());
    expect(bouton(el, 'Imprimer').closest('.no-print')).not.toBeNull();
    expect(bouton(el, 'Enregistrer').closest('.no-print')).not.toBeNull();
    expect(el.querySelector('input[aria-label="Semaine"]')!.closest('.no-print')).not.toBeNull();
    expect(el.querySelector('.rapport-imprimable')).not.toBeNull();
    const css = Array.from(document.querySelectorAll('style')).map((s) => s.textContent ?? '').join('\n');
    expect(css).toMatch(/@media\s+print/);
    expect(css).toMatch(/no-print/);
  });
});
