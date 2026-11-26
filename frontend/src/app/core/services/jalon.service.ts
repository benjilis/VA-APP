import { Jalon } from '../domain/projet.model';
import { CrudService } from './crud.service';

export abstract class JalonService extends CrudService<Jalon> {}
