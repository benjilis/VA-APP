import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService, MockEntraIdAuthService } from '../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { ProjetsListe } from './projets-liste';

@Component({ selector: 'app-stub', template: '' })
class Stub {}

/*
 * API imposée (ProjetsListe, F29-C4) : bouton ou lien « Modèles de projet » (texte exact), visible pour tous les rôles
 * (lecture pour tous), qui navigue vers /modeles.
 */
const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s  ]+/g, ' ').trim();
const cible = (): HTMLElement | undefined =>
  Array.from(document.querySelectorAll<HTMLElement>('button, a')).find((b) => norm(b.textContent) === 'Modèles de projet');

async function ouvrir(compte: number): Promise<void> {
  localStorage.clear();
  sessionStorage.clear();
  TestBed.configureTestingModule({
    imports: [ProjetsListe],
    providers: [
      provideRouter([{ path: 'modeles', component: Stub }, { path: 'projets/:id', component: Stub }, { path: 'projets', component: Stub }]),
      provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
      { provide: AuthService, useClass: MockEntraIdAuthService },
    ],
  });
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  const fixture = TestBed.createComponent(ProjetsListe);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(document.querySelectorAll('[data-testid="projet"]').length).toBeGreaterThan(0));
}

describe('ProjetsListe : bouton « Modèles de projet » (F29-C4)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
  });

  it('F29-C4 le bouton « Modèles de projet » navigue vers /modeles', async () => {
    await ouvrir(0);
    expect(cible()).toBeDefined();
    cible()!.click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/modeles'));
  });

  it('F29-C4 cas limite : visible aussi pour Bob (Membre), lecture pour tous', async () => {
    await ouvrir(1);
    expect(cible()).toBeDefined();
    cible()!.click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/modeles'));
  });
});
