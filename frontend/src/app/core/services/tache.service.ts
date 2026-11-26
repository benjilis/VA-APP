import { Tache } from '../domain/projet.model';
import { CrudService } from './crud.service';

export abstract class TacheService extends CrudService<Tache> {}
