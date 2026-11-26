import { Equipe } from '../domain/referentiel.model';
import { CrudService } from './crud.service';

export abstract class EquipeService extends CrudService<Equipe> {}
