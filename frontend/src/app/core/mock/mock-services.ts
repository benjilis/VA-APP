import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Competence, Profil, Equipe, Lieu, JourFerie } from '../domain/referentiel.model';
import { Personne } from '../domain/personne.model';
import { Projet, Phase, Jalon, Tache, Baseline, RapportHebdo } from '../domain/projet.model';
import { Affectation, Conge, SaisieTemps } from '../domain/planning.model';
import { CompetenceService } from '../services/competence.service';
import { ProfilService } from '../services/profil.service';
import { EquipeService } from '../services/equipe.service';
import { LieuService } from '../services/lieu.service';
import { JourFerieService } from '../services/jour-ferie.service';
import { PersonneService } from '../services/personne.service';
import { ProjetService } from '../services/projet.service';
import { PhaseService } from '../services/phase.service';
import { JalonService } from '../services/jalon.service';
import { TacheService } from '../services/tache.service';
import { BaselineService } from '../services/baseline.service';
import { RapportHebdoService } from '../services/rapport-hebdo.service';
import { AffectationService } from '../services/affectation.service';
import { CongeService } from '../services/conge.service';
import { SaisieTempsService } from '../services/saisie-temps.service';
import { ModeleService } from '../services/modele.service';
import { ModeleProjet } from '../domain/modele.model';
import { MockCrud } from './mock-crud';
import { MockDb } from './mock-db';

@Injectable()
export class CompetenceMockService extends CompetenceService {
  private readonly crud = new MockCrud<Competence>(inject(MockDb), 'competences');

  list(): Observable<Competence[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Competence | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Competence[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Competence, 'id'>): Observable<Competence> {
    return this.crud.create(data);
  }

  update(entity: Competence): Observable<Competence> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class ProfilMockService extends ProfilService {
  private readonly crud = new MockCrud<Profil>(inject(MockDb), 'profils');

  list(): Observable<Profil[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Profil | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Profil[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Profil, 'id'>): Observable<Profil> {
    return this.crud.create(data);
  }

  update(entity: Profil): Observable<Profil> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class EquipeMockService extends EquipeService {
  private readonly crud = new MockCrud<Equipe>(inject(MockDb), 'equipes');

  list(): Observable<Equipe[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Equipe | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Equipe[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Equipe, 'id'>): Observable<Equipe> {
    return this.crud.create(data);
  }

  update(entity: Equipe): Observable<Equipe> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class LieuMockService extends LieuService {
  private readonly crud = new MockCrud<Lieu>(inject(MockDb), 'lieux');

  list(): Observable<Lieu[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Lieu | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Lieu[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Lieu, 'id'>): Observable<Lieu> {
    return this.crud.create(data);
  }

  update(entity: Lieu): Observable<Lieu> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class JourFerieMockService extends JourFerieService {
  private readonly crud = new MockCrud<JourFerie>(inject(MockDb), 'joursFeries');

  list(): Observable<JourFerie[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<JourFerie | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<JourFerie[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<JourFerie, 'id'>): Observable<JourFerie> {
    return this.crud.create(data);
  }

  update(entity: JourFerie): Observable<JourFerie> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class PersonneMockService extends PersonneService {
  private readonly crud = new MockCrud<Personne>(inject(MockDb), 'personnes');

  list(): Observable<Personne[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Personne | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Personne[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Personne, 'id'>): Observable<Personne> {
    return this.crud.create(data);
  }

  update(entity: Personne): Observable<Personne> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class ProjetMockService extends ProjetService {
  private readonly crud = new MockCrud<Projet>(inject(MockDb), 'projets');

  list(): Observable<Projet[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Projet | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Projet[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Projet, 'id'>): Observable<Projet> {
    return this.crud.create(data);
  }

  update(entity: Projet): Observable<Projet> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class PhaseMockService extends PhaseService {
  private readonly crud = new MockCrud<Phase>(inject(MockDb), 'phases');

  list(): Observable<Phase[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Phase | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Phase[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Phase, 'id'>): Observable<Phase> {
    return this.crud.create(data);
  }

  update(entity: Phase): Observable<Phase> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class JalonMockService extends JalonService {
  private readonly crud = new MockCrud<Jalon>(inject(MockDb), 'jalons');

  list(): Observable<Jalon[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Jalon | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Jalon[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Jalon, 'id'>): Observable<Jalon> {
    return this.crud.create(data);
  }

  update(entity: Jalon): Observable<Jalon> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class TacheMockService extends TacheService {
  private readonly crud = new MockCrud<Tache>(inject(MockDb), 'taches');

  list(): Observable<Tache[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Tache | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Tache[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Tache, 'id'>): Observable<Tache> {
    return this.crud.create(data);
  }

  update(entity: Tache): Observable<Tache> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class BaselineMockService extends BaselineService {
  private readonly crud = new MockCrud<Baseline>(inject(MockDb), 'baselines');

  list(): Observable<Baseline[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Baseline | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Baseline[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Baseline, 'id'>): Observable<Baseline> {
    return this.crud.create(data);
  }

  update(entity: Baseline): Observable<Baseline> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class RapportHebdoMockService extends RapportHebdoService {
  private readonly crud = new MockCrud<RapportHebdo>(inject(MockDb), 'rapportsHebdo');

  list(): Observable<RapportHebdo[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<RapportHebdo | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<RapportHebdo[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<RapportHebdo, 'id'>): Observable<RapportHebdo> {
    return this.crud.create(data);
  }

  update(entity: RapportHebdo): Observable<RapportHebdo> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class AffectationMockService extends AffectationService {
  private readonly crud = new MockCrud<Affectation>(inject(MockDb), 'affectations');

  list(): Observable<Affectation[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Affectation | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Affectation[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Affectation, 'id'>): Observable<Affectation> {
    return this.crud.create(data);
  }

  update(entity: Affectation): Observable<Affectation> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class CongeMockService extends CongeService {
  private readonly crud = new MockCrud<Conge>(inject(MockDb), 'conges');

  list(): Observable<Conge[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<Conge | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<Conge[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<Conge, 'id'>): Observable<Conge> {
    return this.crud.create(data);
  }

  update(entity: Conge): Observable<Conge> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class SaisieTempsMockService extends SaisieTempsService {
  private readonly crud = new MockCrud<SaisieTemps>(inject(MockDb), 'saisiesTemps');

  list(): Observable<SaisieTemps[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<SaisieTemps | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<SaisieTemps[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<SaisieTemps, 'id'>): Observable<SaisieTemps> {
    return this.crud.create(data);
  }

  update(entity: SaisieTemps): Observable<SaisieTemps> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}

@Injectable()
export class ModeleMockService extends ModeleService {
  private readonly crud = new MockCrud<ModeleProjet>(inject(MockDb), 'modeles');

  list(): Observable<ModeleProjet[]> {
    return this.crud.list();
  }

  get(id: Id): Observable<ModeleProjet | undefined> {
    return this.crud.get(id);
  }

  watchAll(): Observable<ModeleProjet[]> {
    return this.crud.watchAll();
  }

  create(data: Omit<ModeleProjet, 'id'>): Observable<ModeleProjet> {
    return this.crud.create(data);
  }

  update(entity: ModeleProjet): Observable<ModeleProjet> {
    return this.crud.update(entity);
  }

  delete(id: Id): Observable<void> {
    return this.crud.delete(id);
  }
}
