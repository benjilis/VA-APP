import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CapacitePeriode, ContexteCapacite, capacitePeriode } from '../../core/capacity';
import { Personne } from '../../core/domain/personne.model';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { AffectationService } from '../../core/services/affectation.service';
import { CongeService } from '../../core/services/conge.service';
import { EquipeService } from '../../core/services/equipe.service';
import { JourFerieService } from '../../core/services/jour-ferie.service';
import { ParametresService } from '../../core/services/parametres.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProfilService } from '../../core/services/profil.service';
import { RapportsPage } from './rapports';

/*
 * Contrat DOM du rapport d'utilisation (RapportsPage) — imposé :
 *  - période : <select aria-label="Période"> avec options (value → libellé) semaine → « Cette semaine », mois → « Ce mois »,
 *    trois_mois → « Les 3 prochains mois », libre → « Dates libres » ; défaut « semaine ».
 *    Deux <input type="date"> toujours visibles, aria-label « Date de début » et « Date de fin », value = bornes de la période ;
 *    modifier l'un (évènement change) bascule le select sur « libre ».
 *  - indicateurs : [data-testid="indicateur-<capacite-brute|capacite-nette|planifie-confirme|planifie-provisoire|taux|conges>"],
 *    texte = nombre au format fr (« 1 234,5 », suffixe « h » ou « % » toléré) ; taux : « — » si capacité brute 0.
 *  - tableau : table[data-testid="tableau-utilisation"] ; lignes tr.ligne-personne ; cellules td[data-col="<colonne>"] avec
 *    colonne ∈ nom, capaciteBrute, capaciteNette, planifieConfirme, planifieProvisoire, tauxUtilisation, heuresConge, statut ;
 *    statut = « Surallocation », « Sous-utilisation » ou « Normal ».
 *  - tri : en-têtes th[data-col="<colonne>"] (clic sur le <button> qu'il contient, ou sur le th) ; aria-sort="ascending"
 *    au premier clic, "descending" au second.
 *  - regroupement : <select aria-label="Regrouper par"> options aucun « Aucun », equipe « Équipe », profil « Profil » (défaut aucun).
 *    Par groupe : tr.groupe-entete[data-groupe="<libellé>"] puis ses tr.ligne-personne puis tr.groupe-total[data-groupe="<libellé>"]
 *    portant les mêmes td[data-col] (sous-totaux). Sans regroupement : aucune ligne groupe-entete.
 *  - période sans jour ouvré : [data-testid="rapport-vide"] « Aucun jour ouvré sur cette période. » (absent sinon).
 */

const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const nombre = (s: string): number => parseFloat(s.replace(/\s+/g, '').replace(',', '.').replace(/[^0-9.-]/g, ''));
const indic = (nom: string): string => texte(document.querySelector(`[data-testid="indicateur-${nom}"]`));
const lignes = (): HTMLElement[] => Array.from(document.querySelectorAll('tr.ligne-personne'));
const col = (l: Element, c: string): string => texte(l.querySelector(`td[data-col="${c}"]`));
const nomsAffiches = (): string[] => lignes().map((l) => col(l, 'nom'));
const select = (label: string): HTMLSelectElement => document.querySelector(`select[aria-label="${label}"]`) as HTMLSelectElement;
const champ = (label: string): HTMLInputElement => document.querySelector(`input[type="date"][aria-label="${label}"]`) as HTMLInputElement;

let fixture: ComponentFixture<RapportsPage>;
let personnes: Personne[];
let ctx: ContexteCapacite;
let equipes: { id: string; nom: string }[];
let profils: { id: string; nom: string }[];

const stable = async (): Promise<void> => {
  await fixture.whenStable();
  await new Promise<void>((r) => setTimeout(r, 0));
  await fixture.whenStable();
};
async function ouvrir(): Promise<void> {
  TestBed.configureTestingModule({
    imports: [RapportsPage],
    providers: [provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }],
  });
  const [ps, parametres, joursFeries, conges, affectations, es, pfs] = await Promise.all([
    firstValueFrom(TestBed.inject(PersonneService).list()),
    firstValueFrom(TestBed.inject(ParametresService).get()),
    firstValueFrom(TestBed.inject(JourFerieService).list()),
    firstValueFrom(TestBed.inject(CongeService).list()),
    firstValueFrom(TestBed.inject(AffectationService).list()),
    firstValueFrom(TestBed.inject(EquipeService).list()),
    firstValueFrom(TestBed.inject(ProfilService).list()),
  ]);
  personnes = ps.filter((p) => !p.archive);
  equipes = es;
  profils = pfs;
  ctx = { parametres, joursFeries, conges, affectations };
  fixture = TestBed.createComponent(RapportsPage);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(lignes().length).toBeGreaterThan(0));
}
const calcul = (debut: string, fin: string): Map<string, CapacitePeriode> =>
  new Map(personnes.map((p) => [p.nom, capacitePeriode(p, debut, fin, ctx)]));
const somme = (m: Map<string, CapacitePeriode>, f: (c: CapacitePeriode) => number): number => [...m.values()].reduce((s, c) => s + f(c), 0);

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
async function trierPar(c: string): Promise<void> {
  const th = document.querySelector(`th[data-col="${c}"]`) as HTMLElement;
  ((th.querySelector('button') as HTMLElement | null) ?? th).click();
  await stable();
}

describe('RapportsPage — rapport d\'utilisation', () => {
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

  it('F20-C1 par défaut « Cette semaine » (lundi au dimanche) avec les dates affichées', async () => {
    await ouvrir();
    expect(select('Période').value).toBe('semaine');
    expect(champ('Date de début').value).toBe('2026-11-23');
    expect(champ('Date de fin').value).toBe('2026-11-29');
  });

  it('F20-C1 les quatre choix de période sont proposés', async () => {
    await ouvrir();
    const options = Array.from(select('Période').options).map((o) => [o.value, texte(o)]);
    expect(options).toEqual([['semaine', 'Cette semaine'], ['mois', 'Ce mois'], ['trois_mois', 'Les 3 prochains mois'], ['libre', 'Dates libres']]);
  });

  it('F20-C1 « Ce mois » et « Les 3 prochains mois » changent la période et les indicateurs', async () => {
    await ouvrir();
    await choisir('Période', 'mois');
    expect([champ('Date de début').value, champ('Date de fin').value]).toEqual(['2026-11-01', '2026-11-30']);
    expect(nombre(indic('capacite-brute'))).toBeCloseTo(somme(calcul('2026-11-01', '2026-11-30'), (c) => c.capaciteBrute), 1);
    await choisir('Période', 'trois_mois');
    expect([champ('Date de début').value, champ('Date de fin').value]).toEqual(['2026-11-26', '2027-02-25']);
    expect(nombre(indic('capacite-brute'))).toBeCloseTo(somme(calcul('2026-11-26', '2027-02-25'), (c) => c.capaciteBrute), 1);
  });

  it('F20-C1 des dates libres basculent le sélecteur sur « Dates libres » et recalculent', async () => {
    await ouvrir();
    await dateLibre('Date de début', '2026-12-01');
    await dateLibre('Date de fin', '2026-12-11');
    expect(select('Période').value).toBe('libre');
    expect(nombre(indic('planifie-confirme'))).toBeCloseTo(somme(calcul('2026-12-01', '2026-12-11'), (c) => c.planifieConfirme), 1);
  });

  it('F20-C2 les indicateurs globaux égalent la somme des capacités des personnes actives (semaine courante)', async () => {
    await ouvrir();
    const m = calcul('2026-11-23', '2026-11-29');
    expect(nombre(indic('capacite-brute'))).toBeCloseTo(somme(m, (c) => c.capaciteBrute), 1);
    expect(nombre(indic('capacite-nette'))).toBeCloseTo(somme(m, (c) => c.capaciteNette), 1);
    expect(nombre(indic('planifie-confirme'))).toBeCloseTo(somme(m, (c) => c.planifieConfirme), 1);
    expect(nombre(indic('planifie-provisoire'))).toBeCloseTo(somme(m, (c) => c.planifieProvisoire), 1);
    expect(nombre(indic('conges'))).toBeCloseTo(somme(m, (c) => c.heuresConge), 1);
    const brute = somme(m, (c) => c.capaciteBrute);
    expect(nombre(indic('taux'))).toBe(Math.round((somme(m, (c) => c.planifieConfirme) / brute) * 100));
  });

  it('F20-C2 les heures de congés approuvés sont comptées (période contenant le congé de Bob)', async () => {
    await ouvrir();
    await dateLibre('Date de début', '2026-11-01');
    await dateLibre('Date de fin', '2027-01-31');
    const m = calcul('2026-11-01', '2027-01-31');
    expect(somme(m, (c) => c.heuresConge)).toBeGreaterThan(0);
    expect(nombre(indic('conges'))).toBeCloseTo(somme(m, (c) => c.heuresConge), 1);
  });

  it('F20-C3 une ligne par personne active avec les mêmes colonnes et le statut de F08-C5', async () => {
    await ouvrir();
    expect(lignes()).toHaveLength(personnes.length);
    const m = calcul('2026-11-23', '2026-11-29');
    const libelles = { surallocation: 'Surallocation', sous_utilisation: 'Sous-utilisation', normal: 'Normal' } as const;
    for (const l of lignes()) {
      const c = m.get(col(l, 'nom'))!;
      expect(c, col(l, 'nom')).toBeDefined();
      expect(nombre(col(l, 'capaciteBrute'))).toBeCloseTo(c.capaciteBrute, 1);
      expect(nombre(col(l, 'capaciteNette'))).toBeCloseTo(c.capaciteNette, 1);
      expect(nombre(col(l, 'planifieConfirme'))).toBeCloseTo(c.planifieConfirme, 1);
      expect(nombre(col(l, 'planifieProvisoire'))).toBeCloseTo(c.planifieProvisoire, 1);
      expect(nombre(col(l, 'heuresConge'))).toBeCloseTo(c.heuresConge, 1);
      expect(col(l, 'tauxUtilisation')).toContain(c.tauxUtilisation === null ? '—' : String(c.tauxUtilisation));
      expect(col(l, 'statut')).toBe(libelles[c.statut]);
    }
  });

  it('F20-C3 tri par colonne : clic ascendant puis descendant, aria-sort mis à jour', async () => {
    await ouvrir();
    await trierPar('planifieConfirme');
    const valeurs = () => lignes().map((l) => nombre(col(l, 'planifieConfirme')));
    expect(document.querySelector('th[data-col="planifieConfirme"]')!.getAttribute('aria-sort')).toBe('ascending');
    expect(valeurs()).toEqual([...valeurs()].sort((a, b) => a - b));
    await trierPar('planifieConfirme');
    expect(document.querySelector('th[data-col="planifieConfirme"]')!.getAttribute('aria-sort')).toBe('descending');
    expect(valeurs()).toEqual([...valeurs()].sort((a, b) => b - a));
  });

  it('F20-C3 tri par nom (alphabétique) et par statut', async () => {
    await ouvrir();
    await trierPar('nom');
    expect(nomsAffiches()).toEqual([...nomsAffiches()].sort((a, b) => a.localeCompare(b, 'fr')));
    await trierPar('statut');
    const statuts = lignes().map((l) => col(l, 'statut'));
    expect(statuts).toEqual([...statuts].sort((a, b) => a.localeCompare(b, 'fr')));
  });

  it('F20-C3 « Regrouper par » propose Aucun, Équipe, Profil ; par défaut aucun groupe', async () => {
    await ouvrir();
    expect(Array.from(select('Regrouper par').options).map((o) => [o.value, texte(o)])).toEqual([['aucun', 'Aucun'], ['equipe', 'Équipe'], ['profil', 'Profil']]);
    expect(select('Regrouper par').value).toBe('aucun');
    expect(document.querySelectorAll('tr.groupe-entete')).toHaveLength(0);
  });

  it('F20-C3 regroupement par équipe : un groupe par équipe avec ses personnes et des sous-totaux exacts', async () => {
    await ouvrir();
    await choisir('Regrouper par', 'equipe');
    const m = calcul('2026-11-23', '2026-11-29');
    const attendus = new Map<string, Personne[]>();
    for (const p of personnes) {
      const lib = equipes.find((e) => e.id === p.equipeId)?.nom ?? 'Sans équipe';
      attendus.set(lib, [...(attendus.get(lib) ?? []), p]);
    }
    const entetes = Array.from(document.querySelectorAll('tr.groupe-entete')).map((e) => e.getAttribute('data-groupe'));
    expect([...entetes].sort()).toEqual([...attendus.keys()].sort());
    expect(lignes()).toHaveLength(personnes.length);
    for (const [lib, membres] of attendus) {
      const total = document.querySelector(`tr.groupe-total[data-groupe="${lib}"]`)!;
      expect(total, lib).not.toBeNull();
      const f = (c: CapacitePeriode) => c.planifieConfirme;
      expect(nombre(col(total, 'planifieConfirme'))).toBeCloseTo(membres.reduce((s, p) => s + f(m.get(p.nom)!), 0), 1);
      expect(nombre(col(total, 'capaciteBrute'))).toBeCloseTo(membres.reduce((s, p) => s + m.get(p.nom)!.capaciteBrute, 0), 1);
    }
  });

  it('F20-C3 / F23-C9 regroupement par profil', async () => {
    await ouvrir();
    await choisir('Regrouper par', 'profil');
    const attendus = new Set(personnes.map((p) => profils.find((pf) => pf.id === p.profilId)!.nom));
    const entetes = Array.from(document.querySelectorAll('tr.groupe-entete')).map((e) => e.getAttribute('data-groupe'));
    expect([...entetes].sort()).toEqual([...attendus].sort());
    expect(document.querySelectorAll('tr.groupe-total')).toHaveLength(attendus.size);
    await choisir('Regrouper par', 'aucun');
    expect(document.querySelectorAll('tr.groupe-entete')).toHaveLength(0);
  });

  it('F20-C3 le tri s\'applique à l\'intérieur de chaque groupe', async () => {
    await ouvrir();
    await choisir('Regrouper par', 'equipe');
    await trierPar('nom');
    const groupes = new Map<string, string[]>();
    let courant = '';
    for (const tr of Array.from(document.querySelectorAll('tr.groupe-entete, tr.ligne-personne'))) {
      if (tr.classList.contains('groupe-entete')) { courant = tr.getAttribute('data-groupe')!; groupes.set(courant, []); }
      else groupes.get(courant)!.push(col(tr, 'nom'));
    }
    for (const [g, noms] of groupes) expect(noms, g).toEqual([...noms].sort((a, b) => a.localeCompare(b, 'fr')));
  });

  it('F20-cas-limite une période sans jour ouvré affiche « Aucun jour ouvré sur cette période. »', async () => {
    await ouvrir();
    expect(document.querySelector('[data-testid="rapport-vide"]')).toBeNull();
    await dateLibre('Date de début', '2026-11-28');
    await dateLibre('Date de fin', '2026-11-29');
    expect(texte(document.querySelector('[data-testid="rapport-vide"]'))).toBe('Aucun jour ouvré sur cette période.');
  });

  it('F20-cas-limite le message disparaît quand la période contient un jour ouvré', async () => {
    await ouvrir();
    await dateLibre('Date de début', '2026-11-28');
    await dateLibre('Date de fin', '2026-11-29');
    await dateLibre('Date de fin', '2026-11-30');
    expect(document.querySelector('[data-testid="rapport-vide"]')).toBeNull();
  });
});
