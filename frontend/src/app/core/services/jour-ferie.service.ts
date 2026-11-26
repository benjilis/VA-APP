import { JourFerie } from '../domain/referentiel.model';
import { CrudService } from './crud.service';

export abstract class JourFerieService extends CrudService<JourFerie> {}
