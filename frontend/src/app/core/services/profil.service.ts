import { Profil } from '../domain/referentiel.model';
import { CrudService } from './crud.service';

export abstract class ProfilService extends CrudService<Profil> {}
