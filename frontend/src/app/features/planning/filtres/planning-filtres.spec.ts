import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RECHERCHE_DEBOUNCE_MS } from '../../../core/domain/constantes';
import { CriteresPlanning } from './filtres.model';
import { PlanningFiltres } from './planning-filtres';

/*
 * Contrat DOM de PlanningFiltres (<app-planning-filtres>) :
 *  - input[aria-label="Rechercher une personne"] (debounce RECHERCHE_DEBOUNCE_MS)
 *  - mat-select multiples : [aria-label="Filtrer par projet|équipe|lieu|profil|compétence|charge"]
 *    (options : noms des référentiels ; charge : « Surallocation », « Sous-utilisation », « Normal »)
 *  - <mat-checkbox> « Mon planning »
 *  - bouton « Effacer les filtres »
 *  - inputs : criteres = model<CriteresPlanning>(), referentiels = input.required<ReferentielsFiltres>() (forme libre :
 *    { projets: Projet[]; equipes: Equipe[]; lieux: Lieu[]; profils: Profil[]; competences: Competence[] }, voir filtres.model.ts)
 */
const VIDE: CriteresPlanning = {
  recherche: '', projetIds: [], equipeIds: [], lieuIds: [], profilIds: [], competenceIds: [], charges: [], monPlanning: false,
};
const REFERENTIELS = {
  projets: [{ id: 'projA', nom: 'Refonte site' }, { id: 'projB', nom: 'Migration cloud' }],
  equipes: [{ id: 'e1', nom: 'Produit' }, { id: 'e2', nom: 'Delivery' }],
  lieux: [{ id: 'l1', nom: 'France' }, { id: 'l2', nom: 'Maroc' }],
  profils: [{ id: 'pr1', nom: 'Développeur' }, { id: 'pr2', nom: 'Designer' }],
  competences: [{ id: 'c1', nom: 'Angular' }, { id: 'c2', nom: 'Figma' }],
};

const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => texte(b) === libelle);
const champRecherche = (): HTMLInputElement => document.querySelector('input[aria-label="Rechercher une personne"]') as HTMLInputElement;

async function creer(criteres: CriteresPlanning = VIDE): Promise<ComponentFixture<PlanningFiltres>> {
  TestBed.configureTestingModule({ imports: [PlanningFiltres] });
  const fixture = TestBed.createComponent(PlanningFiltres);
  fixture.componentRef.setInput('referentiels', REFERENTIELS);
  fixture.componentRef.setInput('criteres', criteres);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  return fixture;
}

async function choisir(libelle: string, valeurs: string[]): Promise<void> {
  const select = document.querySelector(`mat-select[aria-label="${libelle}"]`) as HTMLElement;
  expect(select, libelle).not.toBeNull();
  (select.querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
  await vi.waitFor(() => expect(document.querySelector('mat-option')).not.toBeNull());
  for (const v of valeurs) {
    const option = Array.from(document.querySelectorAll('mat-option')).find((o) => texte(o) === v) as HTMLElement;
    expect(option, `option « ${v} »`).toBeDefined();
    option.click();
  }
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  (document.querySelector('.cdk-overlay-backdrop') as HTMLElement | null)?.click();
  await vi.waitFor(() => expect(document.querySelector('mat-option')).toBeNull());
}

describe('PlanningFiltres (F12-C1, F12-C3, F12-C4)', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('F12-C1 affiche la recherche, les six filtres, « Mon planning » et « Effacer les filtres »', async () => {
    await creer();
    expect(champRecherche()).not.toBeNull();
    for (const l of ['projet', 'équipe', 'lieu', 'profil', 'compétence', 'charge']) {
      expect(document.querySelector(`mat-select[aria-label="Filtrer par ${l}"]`), l).not.toBeNull();
    }
    expect(texte(document.querySelector('mat-checkbox'))).toContain('Mon planning');
    expect(bouton('Effacer les filtres')).toBeDefined();
  });

  it('F12-C1 la recherche n\'est appliquée qu\'après RECHERCHE_DEBOUNCE_MS', async () => {
    const fixture = await creer();
    vi.useFakeTimers();
    champRecherche().value = 'ali';
    champRecherche().dispatchEvent(new Event('input', { bubbles: true }));
    vi.advanceTimersByTime(RECHERCHE_DEBOUNCE_MS - 1);
    expect(fixture.componentInstance.criteres().recherche).toBe('');
    vi.advanceTimersByTime(1);
    expect(fixture.componentInstance.criteres().recherche).toBe('ali');
  });

  it('F12-C1 une frappe rapprochée ne déclenche qu\'une mise à jour avec la dernière valeur', async () => {
    const fixture = await creer();
    vi.useFakeTimers();
    for (const v of ['a', 'al', 'ali']) {
      champRecherche().value = v;
      champRecherche().dispatchEvent(new Event('input', { bubbles: true }));
      vi.advanceTimersByTime(RECHERCHE_DEBOUNCE_MS - 50);
    }
    expect(fixture.componentInstance.criteres().recherche).toBe('');
    vi.advanceTimersByTime(RECHERCHE_DEBOUNCE_MS);
    expect(fixture.componentInstance.criteres().recherche).toBe('ali');
  });

  it.each([
    ['projet', 'Refonte site', 'projetIds', 'projA'],
    ['équipe', 'Delivery', 'equipeIds', 'e2'],
    ['lieu', 'Maroc', 'lieuIds', 'l2'],
    ['profil', 'Designer', 'profilIds', 'pr2'],
    ['compétence', 'Figma', 'competenceIds', 'c2'],
  ] as const)('F12-C1 le filtre « %s » met à jour les critères', async (filtre, option, cle, id) => {
    const fixture = await creer();
    await choisir(`Filtrer par ${filtre}`, [option]);
    expect(fixture.componentInstance.criteres()[cle]).toEqual([id]);
  });

  it('F12-C1 sélection multiple dans un même filtre', async () => {
    const fixture = await creer();
    await choisir('Filtrer par équipe', ['Produit', 'Delivery']);
    expect([...fixture.componentInstance.criteres().equipeIds].sort()).toEqual(['e1', 'e2']);
  });

  it('F12-C1 le filtre « charge » propose Surallocation, Sous-utilisation, Normal', async () => {
    const fixture = await creer();
    await choisir('Filtrer par charge', ['Surallocation', 'Sous-utilisation']);
    expect([...fixture.componentInstance.criteres().charges].sort()).toEqual(['sous_utilisation', 'surallocation']);
    await choisir('Filtrer par charge', ['Normal']);
    expect(fixture.componentInstance.criteres().charges).toContain('normal');
  });

  it('F12-C3 la case « Mon planning » active monPlanning', async () => {
    const fixture = await creer();
    (document.querySelector('mat-checkbox input') as HTMLInputElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.criteres().monPlanning).toBe(true);
    (document.querySelector('mat-checkbox input') as HTMLInputElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.criteres().monPlanning).toBe(false);
  });

  it('F12-C4 les critères fournis (restaurés depuis l\'URL) sont reflétés dans les champs', async () => {
    await creer({ ...VIDE, recherche: 'élodie', monPlanning: true, equipeIds: ['e2'] });
    expect(champRecherche().value).toBe('élodie');
    expect((document.querySelector('mat-checkbox input') as HTMLInputElement).checked).toBe(true);
    expect(texte(document.querySelector('mat-select[aria-label="Filtrer par équipe"]'))).toContain('Delivery');
  });

  it('F12 « Effacer les filtres » remet tous les critères à vide', async () => {
    const fixture = await creer({
      recherche: 'ali', projetIds: ['projA'], equipeIds: ['e1'], lieuIds: ['l1'], profilIds: ['pr1'],
      competenceIds: ['c1'], charges: ['normal'], monPlanning: true,
    });
    bouton('Effacer les filtres')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.criteres()).toEqual(VIDE);
    expect(champRecherche().value).toBe('');
  });
});
