import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Projet } from '../../../core/domain/projet.model';
import { pourcentageBudgetPlanifie } from '../../../core/capacity';
import { formatFr } from '../../../core/utils/dates';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { AffectationService } from '../../../core/services/affectation.service';
import { CongeService } from '../../../core/services/conge.service';
import { JourFerieService } from '../../../core/services/jour-ferie.service';
import { ParametresService } from '../../../core/services/parametres.service';
import { PersonneService } from '../../../core/services/personne.service';
import { ProjetService } from '../../../core/services/projet.service';
import { ProjetsListe } from './projets-liste';

@Component({ selector: 'app-stub', template: '' })
class Stub {}

// Aides ---------------------------------------------------------------------------------------------
const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const sansEspaces = (s: string | null | undefined): string => (s ?? '').replace(/[\s\u00a0\u202f]+/g, '');
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));

function champ(libelle: string): HTMLElement {
  const parAria = document.querySelector<HTMLElement>(`[aria-label="${libelle}"]`);
  if (parAria) return parAria;
  for (const l of Array.from(document.querySelectorAll('label'))) {
    if (norm(l.textContent).replace(/\s*\*$/, '') !== libelle) continue;
    const cible = l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector<HTMLElement>('input,select,textarea');
    if (cible) return cible;
  }
  throw new Error(`Champ introuvable : « ${libelle} »`);
}

async function choisir(libelle: string, option: string): Promise<void> {
  const el = champ(libelle);
  if (el instanceof HTMLSelectElement) {
    const o = Array.from(el.options).find((x) => norm(x.textContent) === option)!;
    el.value = o.value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    await pause();
    return;
  }
  (el.querySelector<HTMLElement>('.mat-mdc-select-trigger') ?? el).click();
  await vi.waitFor(() => expect(Array.from(document.querySelectorAll('mat-option')).some((o) => norm(o.textContent) === option)).toBe(true));
  Array.from(document.querySelectorAll<HTMLElement>('mat-option')).find((o) => norm(o.textContent) === option)!.click();
  await vi.waitFor(() => expect(document.querySelectorAll('mat-option').length).toBe(0));
}

const lignes = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('[data-testid="projet"]'));
const ligne = (nom: string): HTMLElement => {
  const l = lignes().find((x) => norm(x.textContent).includes(nom));
  if (!l) throw new Error(`Ligne introuvable : ${nom}`);
  return l;
};
const nomsAffiches = (): string[] => lignes().map((l) => norm(l.querySelector('a')?.textContent));

async function creer(avant?: () => Promise<void>): Promise<ComponentFixture<ProjetsListe>> {
  TestBed.configureTestingModule({
    imports: [ProjetsListe],
    providers: [
      provideRouter([{ path: 'projets/:id', component: Stub }, { path: 'projets', component: Stub }]),
      provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
    ],
  });
  if (avant) await avant();
  const fixture = TestBed.createComponent(ProjetsListe);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(lignes().length).toBeGreaterThan(0));
  return fixture;
}

const projets = (): Promise<Projet[]> => firstValueFrom(TestBed.inject(ProjetService).list());

async function ajouterProjetArchive(): Promise<void> {
  const modele: Partial<Projet> = { ...(await projets())[0] };
  delete modele.id;
  await firstValueFrom(
    TestBed.inject(ProjetService).create({ ...(modele as Omit<Projet, 'id'>), nom: 'Ancien projet archivé', statut: 'archive' }),
  );
}

describe('ProjetsListe (page Projets)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('F05-C1 liste les projets du jeu de démo : nom, client, chef de projet, statut, dates, budget, pastille', async () => {
    await creer();
    const tous = await projets();
    const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
    expect(lignes()).toHaveLength(tous.length);

    for (const p of tous) {
      const l = ligne(p.nom);
      const t = norm(l.textContent);
      expect(t, p.nom).toContain(p.client);
      expect(t, p.nom).toContain(personnes.find((x) => x.id === p.chefDeProjetId)!.nom);
      expect(t, p.nom).toContain(formatFr(p.dateDebut));
      expect(t, p.nom).toContain(formatFr(p.dateFin));
      expect(t, p.nom).toContain({ provisoire: 'Provisoire', confirme: 'Confirmé', termine: 'Terminé', archive: 'Archivé' }[p.statut]);
      if (p.typeBudget !== 'aucun') expect(sansEspaces(l.textContent), p.nom).toContain(String(p.budget));
      expect(l.querySelector('[data-testid="pastille"]'), `pastille de ${p.nom}`).not.toBeNull();
      expect(l.querySelector('[data-testid="pourcentage"]'), `colonne % de ${p.nom}`).not.toBeNull();
    }
  });

  it('F05-C2 par défaut les projets archivés sont masqués', async () => {
    await creer(ajouterProjetArchive);
    expect(nomsAffiches()).not.toContain('Ancien projet archivé');
    expect(lignes()).toHaveLength((await projets()).length - 1);
  });

  it('F05-C2 le filtre « Statut » propose Tous, Provisoire, Confirmé, Terminé, Archivé', async () => {
    await creer(ajouterProjetArchive);
    const el = champ('Statut');
    if (el instanceof HTMLSelectElement) {
      expect(Array.from(el.options).map((o) => norm(o.textContent))).toEqual(
        expect.arrayContaining(['Tous', 'Provisoire', 'Confirmé', 'Terminé', 'Archivé']),
      );
    } else {
      (el.querySelector<HTMLElement>('.mat-mdc-select-trigger') ?? el).click();
      await vi.waitFor(() => expect(document.querySelectorAll('mat-option').length).toBeGreaterThan(0));
      expect(Array.from(document.querySelectorAll('mat-option')).map((o) => norm(o.textContent))).toEqual(
        expect.arrayContaining(['Tous', 'Provisoire', 'Confirmé', 'Terminé', 'Archivé']),
      );
    }
  });

  it('F05-C2 filtrer sur « Archivé » n\'affiche que les archivés', async () => {
    await creer(ajouterProjetArchive);
    await choisir('Statut', 'Archivé');
    await vi.waitFor(() => expect(nomsAffiches()).toEqual(['Ancien projet archivé']));
  });

  it('F05-C2 filtrer sur « Provisoire » et « Confirmé » ne garde que ce statut', async () => {
    await creer(ajouterProjetArchive);
    const tous = await projets();
    await choisir('Statut', 'Provisoire');
    await vi.waitFor(() => expect(lignes()).toHaveLength(tous.filter((p) => p.statut === 'provisoire').length));
    expect(lignes().every((l) => norm(l.textContent).includes('Provisoire'))).toBe(true);
    await choisir('Statut', 'Confirmé');
    await vi.waitFor(() => expect(lignes()).toHaveLength(tous.filter((p) => p.statut === 'confirme').length));
  });

  it('F05-C2 limite : le filtre « Tous » affiche aussi les archivés', async () => {
    await creer(ajouterProjetArchive);
    await choisir('Statut', 'Tous');
    await vi.waitFor(() => expect(nomsAffiches()).toContain('Ancien projet archivé'));
    expect(lignes()).toHaveLength((await projets()).length);
  });

  it('F05-C4 type de budget « Aucun » : la colonne % affiche « — »', async () => {
    await creer();
    const sansBudget = (await projets()).find((p) => p.typeBudget === 'aucun')!;
    const cellule = ligne(sansBudget.nom).querySelector('[data-testid="pourcentage"]')!;
    expect(norm(cellule.textContent)).toBe('—');
  });

  it('F05-C4 projet budgété : la colonne % affiche la valeur de pourcentageBudgetPlanifie suivie de « % » (rouge tant que le calcul F08 n\'est pas fusionné)', async () => {
    await creer();
    const [parametres, joursFeries, conges, affectations, personnes, tous] = await Promise.all([
      firstValueFrom(TestBed.inject(ParametresService).get()),
      firstValueFrom(TestBed.inject(JourFerieService).list()),
      firstValueFrom(TestBed.inject(CongeService).list()),
      firstValueFrom(TestBed.inject(AffectationService).list()),
      firstValueFrom(TestBed.inject(PersonneService).list()),
      projets(),
    ]);
    const ctx = { parametres, joursFeries, conges, affectations };
    for (const type of ['heures', 'montant'] as const) {
      const p = tous.find((x) => x.typeBudget === type)!;
      const attendu = pourcentageBudgetPlanifie(p, personnes, ctx);
      expect(attendu).not.toBeNull();
      const cellule = ligne(p.nom).querySelector('[data-testid="pourcentage"]')!;
      expect(sansEspaces(cellule.textContent)).toContain(`${attendu}%`);
    }
  });

  it('F05-C6 cliquer le nom d\'un projet (lien) ouvre /projets/:id', async () => {
    await creer();
    const p = (await projets())[0];
    ligne(p.nom).querySelector<HTMLAnchorElement>('a')!.click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(`/projets/${p.id}`));
  });

  it('F05-C1 bouton « Nouveau projet » ouvre le formulaire (dialogue avec « Enregistrer »)', async () => {
    await creer();
    const b = Array.from(document.querySelectorAll('button')).find((x) => norm(x.textContent).includes('Nouveau projet'));
    expect(b).toBeDefined();
    b!.click();
    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container, .mat-mdc-dialog-container')).not.toBeNull());
    expect(Array.from(document.querySelectorAll('button')).some((x) => norm(x.textContent) === 'Enregistrer')).toBe(true);
  });

  it('F05-C1 un nouveau projet créé via le service apparaît dans la liste sans recharger', async () => {
    await creer();
    const modele: Partial<Projet> = { ...(await projets())[0] };
    delete modele.id;
    await firstValueFrom(TestBed.inject(ProjetService).create({ ...(modele as Omit<Projet, 'id'>), nom: 'Projet ajouté en direct' }));
    await vi.waitFor(() => expect(nomsAffiches()).toContain('Projet ajouté en direct'));
  });
});
