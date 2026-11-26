import { Personne } from '../domain/personne.model';
import { CrudService } from './crud.service';

export abstract class PersonneService extends CrudService<Personne> {}
