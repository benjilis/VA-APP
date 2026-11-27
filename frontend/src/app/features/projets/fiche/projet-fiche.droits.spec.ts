import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../core/auth/mock-users';
import { Projet } from '../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { ProjetService } from '../../../core/services/projet.service';
import { ProjetFiche } from './projet-fiche';

@Component({ selector: 'app-stub', template: '<p>onglet</p>' })
class Stub {}

/* F24 sur l'en-tête de la fiche : bouton « Modifier » (texte ou aria-label commençant par « Modifier »). */
const ALICE = 0;
const BOB = 1;
const CAMILLE = 2;
const P_DELORME = 'Refonte du site e-commerce Delorme'; // chef : Alice
const P_MOBILE = 'Application mobile de suivi de livraisons'; // chef : Camille

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const aBoutonModifier = (el: HTMLElement): boolean =>
  Array.from(el.querySelectorAll('button, a')).some((b) => norm(b.getAttribute('aria-label') ?? b.textContent).startsWith('Modifier'));

async function ouvrir(compte: number, nomProjet: string): Promise<HTMLElement> {
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const projet: Projet = (await firstValueFrom(TestBed.inject(ProjetService).list())).find((p) => p.nom === nomProjet)!;
  const h = await RouterTestingHarness.create();
  await h.navigateByUrl(`/projets/${projet.id}/plan`);
  const el = h.routeNativeElement as HTMLElement;
  await vi.waitFor(() => expect(norm(el.textContent)).toContain(projet.nom));
  await vi.waitFor(() => expect(Array.from(el.querySelectorAll('a')).some((a) => norm(a.textContent) === 'Baseline')).toBe(true));
  await new Promise<void>((r) => setTimeout(r, 20));
  return el;
}

describe('ProjetFiche : droits F24', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'projets/:id',
            component: ProjetFiche,
            children: ['', 'plan', 'taches', 'budget', 'baseline', 'rapport'].map((path) => ({ path, component: Stub })),
          },
          { path: 'projets', component: Stub },
        ]),
        provideMockServices(),
        { provide: AuthService, useClass: MockEntraIdAuthService },
        { provide: MOCK_LATENCE_MS, useValue: 0 },
      ],
    });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.clear();
  });

  it('F24-C4 Membre : pas de bouton « Modifier » sur la fiche (les onglets restent visibles)', async () => {
    const el = await ouvrir(BOB, P_MOBILE);
    expect(aBoutonModifier(el)).toBe(false);
  });

  it('F24-C3 Cheffe sur SON projet (« Application mobile… ») : le bouton « Modifier » est présent', async () => {
    const el = await ouvrir(CAMILLE, P_MOBILE);
    expect(aBoutonModifier(el)).toBe(true);
  });

  it('F24-C3 Cheffe sur un projet qui n\'est pas le sien (« Refonte du site e-commerce Delorme ») : pas de « Modifier »', async () => {
    const el = await ouvrir(CAMILLE, P_DELORME);
    expect(aBoutonModifier(el)).toBe(false);
  });

  it('F24-C1 Admin : le bouton « Modifier » est présent sur un projet dont il est chef', async () => {
    expect(aBoutonModifier(await ouvrir(ALICE, P_DELORME))).toBe(true);
  });

  it('F24-C1 Admin : le bouton « Modifier » est présent sur un projet dont il n\'est pas chef', async () => {
    expect(aBoutonModifier(await ouvrir(ALICE, P_MOBILE))).toBe(true);
  });
});
