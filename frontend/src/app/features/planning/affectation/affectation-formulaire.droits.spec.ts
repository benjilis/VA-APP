import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ApplicationRef, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../core/auth/mock-users';
import { Id } from '../../../core/domain/commun.model';
import { Projet } from '../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { PersonneService } from '../../../core/services/personne.service';
import { ProjetService } from '../../../core/services/projet.service';
import {
  AffectationFormulaire,
  DonneesFormulaireAffectation,
  ResultatFormulaireAffectation,
} from './affectation-formulaire';

registerLocaleData(localeFr);

// F24 : liste « Projet » du dialogue d'affectation filtrée par les droits (Camille ne voit que ses projets non archivés).

const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const formulaire = (): HTMLElement => document.querySelector('mat-dialog-container') as HTMLElement;

async function stabiliser(): Promise<void> {
  for (let i = 0; i < 2; i++) {
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
    await new Promise((r) => setTimeout(r, 0));
  }
}

function champProjet(): HTMLSelectElement {
  const racine = formulaire();
  const parAria = racine.querySelector('[aria-label="Projet"]');
  if (parAria) return parAria as HTMLSelectElement;
  for (const l of Array.from(racine.querySelectorAll('label'))) {
    if (texte(l).replace(/\s*\*$/, '') === 'Projet') {
      const id = l.getAttribute('for');
      const cible = id ? racine.querySelector(`#${CSS.escape(id)}`) : l.querySelector('select');
      if (cible) return cible as HTMLSelectElement;
    }
  }
  throw new Error('Champ « Projet » introuvable');
}

const optionsProjet = (): { nom: string; id: string }[] =>
  Array.from(champProjet().options).filter((o) => o.value !== '').map((o) => ({ nom: texte(o), id: o.value }));

async function ouvrir(data: DonneesFormulaireAffectation): Promise<void> {
  TestBed.inject(MatDialog).open<AffectationFormulaire, DonneesFormulaireAffectation, ResultatFormulaireAffectation>(
    AffectationFormulaire,
    { data },
  );
  await vi.waitFor(() => expect(document.querySelector('mat-dialog-container form, mat-dialog-container select')).not.toBeNull());
  await stabiliser();
}

describe('AffectationFormulaire : droits (F24)', () => {
  let personneId: Id;
  let camilleId: Id;
  let projets: Projet[];

  async function preparer(indexUtilisateur: number): Promise<void> {
    TestBed.inject(AuthService).login(MOCK_USERS[indexUtilisateur].objectId);
    const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
    personneId = personnes[0].id;
    camilleId = personnes.find((p) => p.email === MOCK_USERS[2].email)!.id;
    const service = TestBed.inject(ProjetService);
    const base = {
      client: 'Client test', couleur: '#2F5FD0', typeBudget: 'aucun' as const, budget: 0, facturable: false, description: '',
      dateDebut: '2026-01-05', dateFin: '2026-12-31',
    };
    await firstValueFrom(service.create({ ...base, nom: 'Camille actif test', chefDeProjetId: camilleId, statut: 'confirme' }));
    await firstValueFrom(service.create({ ...base, nom: 'Camille archivé test', chefDeProjetId: camilleId, statut: 'archive' }));
    await firstValueFrom(service.create({ ...base, nom: 'Autre chef test', chefDeProjetId: personneId, statut: 'confirme' }));
    projets = await firstValueFrom(service.list());
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: AuthService, useClass: MockEntraIdAuthService },
        { provide: LOCALE_ID, useValue: 'fr-FR' },
      ],
    });
  });

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
  });

  it('F24-C3 la liste « Projet » du dialogue de création ne propose que les projets non archivés dont Camille est cheffe', async () => {
    await preparer(2);
    const attendus = projets.filter((p) => p.chefDeProjetId === camilleId && p.statut !== 'archive');
    expect(attendus.length).toBeGreaterThan(1);
    await ouvrir({ affectation: null, personneId, date: '2026-11-27' });
    const ids = optionsProjet().map((o) => o.id).sort();
    expect(ids).toEqual(attendus.map((p) => p.id).sort());
  });

  it('F24-C3 (cas limite) la liste de Camille exclut ses projets archivés et les projets des autres chefs', async () => {
    await preparer(2);
    await ouvrir({ affectation: null, personneId, date: '2026-11-27' });
    const noms = optionsProjet().map((o) => o.nom);
    expect(noms).toContain('Camille actif test');
    expect(noms).not.toContain('Camille archivé test');
    expect(noms).not.toContain('Autre chef test');
    const autres = projets.filter((p) => p.chefDeProjetId !== camilleId).map((p) => p.nom);
    for (const nom of autres) expect(noms, nom).not.toContain(nom);
  });

  it('F24-C1 l\'Admin retrouve la liste de projets complète (tous les projets non archivés, quel que soit le chef)', async () => {
    await preparer(0);
    await ouvrir({ affectation: null, personneId, date: '2026-11-27' });
    const attendus = projets.filter((p) => p.statut !== 'archive').map((p) => p.id).sort();
    expect(optionsProjet().map((o) => o.id).sort()).toEqual(attendus);
    const noms = optionsProjet().map((o) => o.nom);
    expect(noms).toContain('Autre chef test');
    expect(noms).not.toContain('Camille archivé test');
  });
});
