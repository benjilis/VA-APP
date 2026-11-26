import { Competence } from '../domain/referentiel.model';
import { CrudService } from './crud.service';

export abstract class CompetenceService extends CrudService<Competence> {}
