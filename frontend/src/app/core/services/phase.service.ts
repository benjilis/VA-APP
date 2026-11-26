import { Phase } from '../domain/projet.model';
import { CrudService } from './crud.service';

export abstract class PhaseService extends CrudService<Phase> {}
