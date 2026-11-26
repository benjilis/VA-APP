import { SaisieTemps } from '../domain/planning.model';
import { CrudService } from './crud.service';

export abstract class SaisieTempsService extends CrudService<SaisieTemps> {}
