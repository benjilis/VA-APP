import { ModeleProjet } from '../domain/modele.model';
import { CrudService } from './crud.service';

/** F29 — Modèles de projet. */
export abstract class ModeleService extends CrudService<ModeleProjet> {}
