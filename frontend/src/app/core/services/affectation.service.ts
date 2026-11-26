import { Affectation } from '../domain/planning.model';
import { CrudService } from './crud.service';

export abstract class AffectationService extends CrudService<Affectation> {}
