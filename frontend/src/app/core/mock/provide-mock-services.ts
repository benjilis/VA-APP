import { Provider } from '@angular/core';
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
import { ModeleService } from '../services/modele.service';
import { DonneesDemoMockService } from './donnees-demo.mock-service';
import { MockDb } from './mock-db';
import {
  AffectationMockService, BaselineMockService, CompetenceMockService, CongeMockService, EquipeMockService,
  JalonMockService, JourFerieMockService, LieuMockService, PersonneMockService, PhaseMockService,
  ProfilMockService, ProjetMockService, RapportHebdoMockService, SaisieTempsMockService, TacheMockService, ModeleMockService,
} from './mock-services';
import { ParametresMockService } from './parametres.mock-service';

/** Fournit tous les contrats de service avec leur implémentation mock (une seule base partagée). */
export function provideMockServices(): Provider[] {
  return [
    MockDb,
    { provide: CompetenceService, useClass: CompetenceMockService },
    { provide: ProfilService, useClass: ProfilMockService },
    { provide: EquipeService, useClass: EquipeMockService },
    { provide: LieuService, useClass: LieuMockService },
    { provide: JourFerieService, useClass: JourFerieMockService },
    { provide: PersonneService, useClass: PersonneMockService },
    { provide: ProjetService, useClass: ProjetMockService },
    { provide: PhaseService, useClass: PhaseMockService },
    { provide: JalonService, useClass: JalonMockService },
    { provide: TacheService, useClass: TacheMockService },
    { provide: BaselineService, useClass: BaselineMockService },
    { provide: RapportHebdoService, useClass: RapportHebdoMockService },
    { provide: AffectationService, useClass: AffectationMockService },
    { provide: CongeService, useClass: CongeMockService },
    { provide: SaisieTempsService, useClass: SaisieTempsMockService },
    { provide: ModeleService, useClass: ModeleMockService },
    { provide: ParametresService, useClass: ParametresMockService },
    { provide: DonneesDemoService, useClass: DonneesDemoMockService },
  ];
}
