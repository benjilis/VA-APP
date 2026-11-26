import { Conge } from '../domain/planning.model';
import { CrudService } from './crud.service';

export abstract class CongeService extends CrudService<Conge> {}
