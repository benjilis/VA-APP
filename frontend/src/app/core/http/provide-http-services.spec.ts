import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AffectationService } from '../services/affectation.service';
import { BaselineService } from '../services/baseline.service';
import { CompetenceService } from '../services/competence.service';
import { CongeService } from '../services/conge.service';
import { DonneesDemoService } from '../services/donnees-demo.service';
import { EquipeService } from '../services/equipe.service';
import { JalonService } from '../services/jalon.service';
import { JourFerieService } from '../services/jour-ferie.service';
import { LieuService } from '../services/lieu.service';
import { ModeleService } from '../services/modele.service';
import { ParametresService } from '../services/parametres.service';
import { PersonneService } from '../services/personne.service';
import { PhaseService } from '../services/phase.service';
import { ProfilService } from '../services/profil.service';
import { ProjetService } from '../services/projet.service';
import { RapportHebdoService } from '../services/rapport-hebdo.service';
import { SaisieTempsService } from '../services/saisie-temps.service';
import { TacheService } from '../services/tache.service';
import { AffectationHttpService } from './affectation.http-service';
import { BaselineHttpService } from './baseline.http-service';
import { CompetenceHttpService } from './competence.http-service';
import { CongeHttpService } from './conge.http-service';
import { DonneesDemoHttpService } from './donnees-demo.http-service';
import { EquipeHttpService } from './equipe.http-service';
import { JalonHttpService } from './jalon.http-service';
import { JourFerieHttpService } from './jour-ferie.http-service';
import { LieuHttpService } from './lieu.http-service';
import { ModeleHttpService } from './modele.http-service';
import { ParametresHttpService } from './parametres.http-service';
import { PersonneHttpService } from './personne.http-service';
import { PhaseHttpService } from './phase.http-service';
import { ProfilHttpService } from './profil.http-service';
import { ProjetHttpService } from './projet.http-service';
import { provideHttpServices } from './provide-http-services';
import { RapportHebdoHttpService } from './rapport-hebdo.http-service';
import { SaisieTempsHttpService } from './saisie-temps.http-service';
import { TacheHttpService } from './tache.http-service';

// Les contrats sont abstraits : on les manipule comme des jetons d'injection.
const CORRESPONDANCES: [string, Type<unknown>, Type<unknown>][] = [
  ['CompetenceService', CompetenceService as unknown as Type<unknown>, CompetenceHttpService],
  ['ProfilService', ProfilService as unknown as Type<unknown>, ProfilHttpService],
  ['EquipeService', EquipeService as unknown as Type<unknown>, EquipeHttpService],
  ['LieuService', LieuService as unknown as Type<unknown>, LieuHttpService],
  ['JourFerieService', JourFerieService as unknown as Type<unknown>, JourFerieHttpService],
  ['PersonneService', PersonneService as unknown as Type<unknown>, PersonneHttpService],
  ['ProjetService', ProjetService as unknown as Type<unknown>, ProjetHttpService],
  ['PhaseService', PhaseService as unknown as Type<unknown>, PhaseHttpService],
  ['JalonService', JalonService as unknown as Type<unknown>, JalonHttpService],
  ['TacheService', TacheService as unknown as Type<unknown>, TacheHttpService],
  ['BaselineService', BaselineService as unknown as Type<unknown>, BaselineHttpService],
  ['RapportHebdoService', RapportHebdoService as unknown as Type<unknown>, RapportHebdoHttpService],
  ['AffectationService', AffectationService as unknown as Type<unknown>, AffectationHttpService],
  ['CongeService', CongeService as unknown as Type<unknown>, CongeHttpService],
  ['SaisieTempsService', SaisieTempsService as unknown as Type<unknown>, SaisieTempsHttpService],
  ['ModeleService', ModeleService as unknown as Type<unknown>, ModeleHttpService],
  ['ParametresService', ParametresService as unknown as Type<unknown>, ParametresHttpService],
  ['DonneesDemoService', DonneesDemoService as unknown as Type<unknown>, DonneesDemoHttpService],
];

describe('provideHttpServices (B2-C2)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideHttpServices()],
    });
  });

  it('B2-C2 fournit les 18 contrats de provideMockServices', () => {
    expect(CORRESPONDANCES.length).toBe(18);
  });

  it.each(CORRESPONDANCES)('B2-C2 %s est fourni par sa classe HTTP', (_nom, contrat, implementation) => {
    expect(TestBed.inject(contrat)).toBeInstanceOf(implementation);
  });
});
