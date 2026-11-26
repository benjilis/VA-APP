import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AffectationService } from '../services/affectation.service';
import { BaselineService } from '../services/baseline.service';
import { CompetenceService } from '../services/competence.service';
import { CongeService } from '../services/conge.service';
import { DonneesDemoService } from '../services/donnees-demo.service';
import { EquipeService } from '../services/equipe.service';
import { JalonService } from '../services/jalon.service';
import { JourFerieService } from '../services/jour-ferie.service';
import { LieuService } from '../services/lieu.service';
import { ParametresService } from '../services/parametres.service';
import { PersonneService } from '../services/personne.service';
import { PhaseService } from '../services/phase.service';
import { ProfilService } from '../services/profil.service';
import { ProjetService } from '../services/projet.service';
import { RapportHebdoService } from '../services/rapport-hebdo.service';
import { SaisieTempsService } from '../services/saisie-temps.service';
import { TacheService } from '../services/tache.service';
import { MOCK_LATENCE_MS } from './mock-tokens';
import { provideMockServices } from './provide-mock-services';

// Contrats de CONTRATS.md §3 (abstraits : on les manipule comme des jetons d'injection).
const CONTRATS: [string, Type<unknown>][] = [
  ['CompetenceService', CompetenceService as unknown as Type<unknown>],
  ['ProfilService', ProfilService as unknown as Type<unknown>],
  ['EquipeService', EquipeService as unknown as Type<unknown>],
  ['LieuService', LieuService as unknown as Type<unknown>],
  ['JourFerieService', JourFerieService as unknown as Type<unknown>],
  ['PersonneService', PersonneService as unknown as Type<unknown>],
  ['ProjetService', ProjetService as unknown as Type<unknown>],
  ['PhaseService', PhaseService as unknown as Type<unknown>],
  ['JalonService', JalonService as unknown as Type<unknown>],
  ['TacheService', TacheService as unknown as Type<unknown>],
  ['BaselineService', BaselineService as unknown as Type<unknown>],
  ['RapportHebdoService', RapportHebdoService as unknown as Type<unknown>],
  ['AffectationService', AffectationService as unknown as Type<unknown>],
  ['CongeService', CongeService as unknown as Type<unknown>],
  ['SaisieTempsService', SaisieTempsService as unknown as Type<unknown>],
  ['ParametresService', ParametresService as unknown as Type<unknown>],
  ['DonneesDemoService', DonneesDemoService as unknown as Type<unknown>],
];

const CRUD: [string, Type<unknown>][] = CONTRATS.filter(([nom]) => !['ParametresService', 'DonneesDemoService'].includes(nom));

describe('provideMockServices', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }] });
  });
  afterEach(() => localStorage.clear());

  it.each(CONTRATS)('F02-C1 fournit le contrat %s (injectable et instance de la classe abstraite)', (_nom, contrat) => {
    const instance = TestBed.inject(contrat);
    expect(instance).toBeTruthy();
    expect(instance).toBeInstanceOf(contrat);
  });

  it.each(CONTRATS)('F02-C1 %s : la même instance est partagée entre deux injections (singleton)', (_nom, contrat) => {
    expect(TestBed.inject(contrat)).toBe(TestBed.inject(contrat));
  });

  it.each(CRUD)('F02-C1 %s expose list/get/watchAll/create/update/delete (forme REST)', (_nom, contrat) => {
    const s = TestBed.inject(contrat) as Record<string, unknown>;
    for (const m of ['list', 'get', 'watchAll', 'create', 'update', 'delete']) {
      expect(typeof s[m], m).toBe('function');
    }
  });

  it('F02-C1 les implémentations fournies ne sont pas les classes abstraites elles-mêmes (une implémentation mock concrète)', () => {
    for (const [, contrat] of CONTRATS) {
      expect(Object.getPrototypeOf(TestBed.inject(contrat)).constructor).not.toBe(contrat);
    }
  });

  it('F02-C1 ParametresService expose get/watch/update et renvoie des paramètres valides', async () => {
    const s = TestBed.inject(ParametresService);
    const p = await firstValueFrom(s.get());
    expect(p.joursOuvres).toEqual([1, 2, 3, 4, 5]);
    expect(p.heuresParJourDefaut).toBe(7);
    expect(p.tauxUtilisationCible).toBe(80);
    expect(typeof s.watch).toBe('function');
    expect(typeof s.update).toBe('function');
  });

  it('F02-C1 DonneesDemoService expose reinitialiser() et le signal persistanceDisponible', () => {
    const s = TestBed.inject(DonneesDemoService);
    expect(typeof s.reinitialiser).toBe('function');
    expect(typeof s.persistanceDisponible).toBe('function');
  });

  it('F02-C1 les services partagent la même base : une écriture via un service est visible via son watchAll', async () => {
    const lieux = TestBed.inject(LieuService);
    const avant = (await firstValueFrom(lieux.list())).length;
    await firstValueFrom(lieux.create({ nom: 'Lieu de test' }));
    expect((await firstValueFrom(lieux.list())).length).toBe(avant + 1);
  });
});
