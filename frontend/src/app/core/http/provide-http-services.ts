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
import { RapportHebdoHttpService } from './rapport-hebdo.http-service';
import { SaisieTempsHttpService } from './saisie-temps.http-service';
import { TacheHttpService } from './tache.http-service';

/** Fournit tous les contrats de service avec leur implémentation HTTP (mêmes contrats que `provideMockServices()`). */
export function provideHttpServices(): Provider[] {
  return [
    { provide: CompetenceService, useClass: CompetenceHttpService },
    { provide: ProfilService, useClass: ProfilHttpService },
    { provide: EquipeService, useClass: EquipeHttpService },
    { provide: LieuService, useClass: LieuHttpService },
    { provide: JourFerieService, useClass: JourFerieHttpService },
    { provide: PersonneService, useClass: PersonneHttpService },
    { provide: ProjetService, useClass: ProjetHttpService },
    { provide: PhaseService, useClass: PhaseHttpService },
    { provide: JalonService, useClass: JalonHttpService },
    { provide: TacheService, useClass: TacheHttpService },
    { provide: BaselineService, useClass: BaselineHttpService },
    { provide: RapportHebdoService, useClass: RapportHebdoHttpService },
    { provide: AffectationService, useClass: AffectationHttpService },
    { provide: CongeService, useClass: CongeHttpService },
    { provide: SaisieTempsService, useClass: SaisieTempsHttpService },
    { provide: ModeleService, useClass: ModeleHttpService },
    { provide: ParametresService, useClass: ParametresHttpService },
    { provide: DonneesDemoService, useClass: DonneesDemoHttpService },
  ];
}
