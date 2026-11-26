import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { ProjetService } from '../../../core/services/projet.service';
import { formatFr } from '../../../core/utils/dates';
import { ProjetFiche } from './projet-fiche';

@Component({ selector: 'app-stub', template: '<p>onglet</p>' })
class Stub {}

const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();

async function ouvrir(url: string): Promise<RouterTestingHarness> {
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
      { provide: MOCK_LATENCE_MS, useValue: 0 },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  return harness;
}

describe('ProjetFiche (/projets/:id)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('F05-C6 affiche l\'en-tête du projet : nom, client, statut, dates de début et de fin', async () => {
    const h = await ouvrir('/projets/inconnu');
    const projet = (await firstValueFrom(TestBed.inject(ProjetService).list())).find((x) => x.statut === 'confirme')!;
    await h.navigateByUrl(`/projets/${projet.id}`);
    const el: HTMLElement = h.routeNativeElement as HTMLElement;
    await vi.waitFor(() => expect(norm(el.textContent)).toContain(projet.nom));
    const t = norm(el.textContent);
    expect(t).toContain(projet.client);
    expect(t).toContain('Confirmé');
    expect(t).toContain(formatFr(projet.dateDebut));
    expect(t).toContain(formatFr(projet.dateFin));
  });

  it('F05-C6 propose les onglets « Plan », « Tâches », « Budget », « Baseline », « Rapport » vers /projets/:id/<onglet>', async () => {
    const h = await ouvrir('/projets/inconnu');
    const projet = (await firstValueFrom(TestBed.inject(ProjetService).list()))[0];
    await h.navigateByUrl(`/projets/${projet.id}`);
    const el: HTMLElement = h.routeNativeElement as HTMLElement;
    const attendus: [string, string][] = [['Plan', 'plan'], ['Tâches', 'taches'], ['Budget', 'budget'], ['Baseline', 'baseline'], ['Rapport', 'rapport']];
    await vi.waitFor(() => expect(el.querySelectorAll('a').length).toBeGreaterThanOrEqual(attendus.length));
    for (const [libelle, chemin] of attendus) {
      const lien = Array.from(el.querySelectorAll('a')).find((a) => norm(a.textContent) === libelle);
      expect(lien, libelle).toBeDefined();
      expect(lien!.getAttribute('href')).toBe(`/projets/${projet.id}/${chemin}`);
    }
  });

  it('F05-C6 cas limite : « Plan » est l\'onglet actif sur /projets/:id', async () => {
    const h = await ouvrir('/projets/inconnu');
    const projet = (await firstValueFrom(TestBed.inject(ProjetService).list()))[0];
    await h.navigateByUrl(`/projets/${projet.id}`);
    const el: HTMLElement = h.routeNativeElement as HTMLElement;
    await vi.waitFor(() => {
      const actif = el.querySelector('a[aria-current="page"]');
      expect(norm(actif?.textContent)).toBe('Plan');
    });
  });

  it('F05-C6 /projets/:id/budget active l\'onglet « Budget »', async () => {
    const h = await ouvrir('/projets/inconnu');
    const projet = (await firstValueFrom(TestBed.inject(ProjetService).list()))[0];
    await h.navigateByUrl(`/projets/${projet.id}/budget`);
    const el: HTMLElement = h.routeNativeElement as HTMLElement;
    await vi.waitFor(() => expect(norm(el.querySelector('a[aria-current="page"]')?.textContent)).toBe('Budget'));
  });

  it('F05 erreur : projet inconnu → « Ce projet n\'existe pas ou a été archivé. » et lien vers la liste /projets', async () => {
    const h = await ouvrir('/projets/00000000-inconnu');
    const el: HTMLElement = h.routeNativeElement as HTMLElement;
    await vi.waitFor(() => expect(norm(el.textContent)).toContain("Ce projet n'existe pas ou a été archivé."));
    const lien = Array.from(el.querySelectorAll('a')).find((a) => a.getAttribute('href') === '/projets');
    expect(lien, 'lien vers /projets').toBeDefined();
  });

  it('F05 erreur : projet inconnu → pas d\'en-tête de projet ni d\'onglets', async () => {
    const h = await ouvrir('/projets/00000000-inconnu');
    const el: HTMLElement = h.routeNativeElement as HTMLElement;
    await vi.waitFor(() => expect(norm(el.textContent)).toContain("Ce projet n'existe pas"));
    expect(Array.from(el.querySelectorAll('a')).some((a) => norm(a.textContent) === 'Baseline')).toBe(false);
  });
});
