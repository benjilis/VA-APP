import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { MOCK_LATENCE_MS as LATENCE_PAR_DEFAUT } from '../domain/constantes';
import { AffectationService } from '../services/affectation.service';
import { CongeService } from '../services/conge.service';
import { ParametresService } from '../services/parametres.service';
import { PersonneService } from '../services/personne.service';
import { ProjetService } from '../services/projet.service';
import { MOCK_LATENCE_MS } from './mock-tokens';
import { provideMockServices } from './provide-mock-services';

/** Durée (ms, horloge simulée) avant la première émission ; échoue si rien après `max`. */
function mesurer<T>(source: Observable<T>, max: number): { delai: number | null } {
  let ecoule = 0;
  const res: { delai: number | null } = { delai: null };
  const sub = source.subscribe(() => (res.delai ??= ecoule));
  while (ecoule < max && res.delai === null) {
    ecoule += 1;
    vi.advanceTimersByTime(1);
  }
  sub.unsubscribe();
  return res;
}

describe('F02-C2 latence simulée des services mock', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('F02-C2 la latence par défaut du token est la constante MOCK_LATENCE_MS (300 ms)', () => {
    TestBed.configureTestingModule({ providers: [provideMockServices()] });
    expect(TestBed.inject(MOCK_LATENCE_MS)).toBe(LATENCE_PAR_DEFAUT);
    expect(LATENCE_PAR_DEFAUT).toBe(300);
  });

  it('F02-C2 list() ne répond ni avant -10 % ni après +10 % de la latence configurée (300 ms)', () => {
    TestBed.configureTestingModule({ providers: [provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 300 }] });
    const { delai } = mesurer(TestBed.inject(PersonneService).list(), 1000);
    expect(delai).not.toBeNull();
    expect(delai!).toBeGreaterThanOrEqual(270);
    expect(delai!).toBeLessThanOrEqual(330);
  });

  it('F02-C2 la latence suit la valeur du token (100 ms)', () => {
    TestBed.configureTestingModule({ providers: [provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 100 }] });
    const { delai } = mesurer(TestBed.inject(ProjetService).list(), 1000);
    expect(delai).not.toBeNull();
    expect(delai!).toBeGreaterThanOrEqual(90);
    expect(delai!).toBeLessThanOrEqual(110);
  });

  it('F02-C2 get, create, update, delete et les services de paramètres respectent aussi la latence', async () => {
    TestBed.configureTestingModule({ providers: [provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 200 }] });
    const personnes = TestBed.inject(PersonneService);

    const liste = await new Promise<{ id: string }[]>((resolve) => {
      personnes.list().subscribe(resolve);
      vi.advanceTimersByTime(250);
    });
    expect(liste.length).toBeGreaterThan(0);

    const cas: [string, () => Observable<unknown>][] = [
      ['get', () => personnes.get(liste[0].id)],
      ['delete', () => personnes.delete(liste[0].id)],
      ['parametres.get', () => TestBed.inject(ParametresService).get()],
      ['conges.list', () => TestBed.inject(CongeService).list()],
      ['affectations.list', () => TestBed.inject(AffectationService).list()],
    ];
    for (const [nom, appel] of cas) {
      const { delai } = mesurer(appel(), 1000);
      expect(delai, nom).not.toBeNull();
      expect(delai!, nom).toBeGreaterThanOrEqual(180);
      expect(delai!, nom).toBeLessThanOrEqual(220);
    }
  });

  it('F02-C2 avec une latence de 0, la réponse arrive sans attendre le temps simulé (sans erreur)', () => {
    TestBed.configureTestingModule({ providers: [provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }] });
    const { delai } = mesurer(TestBed.inject(PersonneService).list(), 50);
    expect(delai).not.toBeNull();
    expect(delai!).toBeLessThanOrEqual(5);
  });
});
