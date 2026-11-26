import { Projet } from '../domain/projet.model';
import { CrudService } from './crud.service';

export abstract class ProjetService extends CrudService<Projet> {}
