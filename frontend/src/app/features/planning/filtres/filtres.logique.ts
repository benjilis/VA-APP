import { ContexteCapacite, StatutCharge, capacitePeriode } from '../../../core/capacity';
import { Id, IsoDate } from '../../../core/domain/commun.model';
import { Personne } from '../../../core/domain/personne.model';
import { normaliser } from '../../../core/utils/texte';
import { DonneesPlanning } from '../planning.model';
import { CriteresPlanning, criteresVides } from './filtres.model';

const STATUTS_CHARGE: readonly StatutCharge[] = ['surallocation', 'sous_utilisation', 'normal'];
const SEPARATEUR = ',';

type ParamsEntree = Record<string, string | string[] | undefined>;

function dansListe(ids: Id[], valeur: Id | null): boolean {
  return ids.length === 0 || (valeur !== null && ids.includes(valeur));
}

function statutPersonne(p: Personne, periode: IsoDate[], ctx: ContexteCapacite): StatutCharge {
  return capacitePeriode(p, periode[0], periode[periode.length - 1], ctx).statut;
}

/**
 * Filtre les personnes et les affectations affichées (F12-C1 à C3).
 * Le statut de charge est évalué sur `periode` avec toutes les affectations (ou `ctx` s'il est fourni).
 */
export function filtrerPlanning(
  donnees: DonneesPlanning,
  criteres: CriteresPlanning,
  periode: IsoDate[],
  ctx?: ContexteCapacite,
  emailUtilisateur?: string,
): DonneesPlanning {
  const recherche = normaliser(criteres.recherche);
  const email = emailUtilisateur?.trim().toLowerCase();
  const contexte: ContexteCapacite = ctx ?? {
    parametres: donnees.parametres,
    joursFeries: donnees.joursFeries,
    conges: donnees.conges,
    affectations: donnees.affectations,
  };
  const debut = periode[0];
  const fin = periode[periode.length - 1];
  const parProjet = criteres.projetIds.length > 0;
  const projets = new Set(criteres.projetIds);

  const affectations = parProjet
    ? donnees.affectations.filter((a) => projets.has(a.projetId) && a.dateDebut <= fin && a.dateFin >= debut)
    : donnees.affectations;
  const avecAffectation = new Set(affectations.map((a) => a.personneId));

  const personnes = donnees.personnes.filter(
    (p) =>
      (recherche === '' || normaliser(p.nom).includes(recherche)) &&
      dansListe(criteres.equipeIds, p.equipeId) &&
      dansListe(criteres.lieuIds, p.lieuId) &&
      dansListe(criteres.profilIds, p.profilId) &&
      (criteres.competenceIds.length === 0 || p.competenceIds.some((c) => criteres.competenceIds.includes(c))) &&
      (!criteres.monPlanning || (!!email && p.email.toLowerCase() === email)) &&
      (!parProjet || avecAffectation.has(p.id)) &&
      (criteres.charges.length === 0 || periode.length === 0 || criteres.charges.includes(statutPersonne(p, periode, contexte))),
  );

  const ids = new Set(personnes.map((p) => p.id));
  const visibles =
    parProjet || personnes.length !== donnees.personnes.length
      ? affectations.filter((a) => ids.has(a.personneId))
      : affectations;
  return { ...donnees, personnes, affectations: visibles };
}

const liste = (valeurs: string[]): string => valeurs.join(SEPARATEUR);

/** Critères vers paramètres d'URL ; les critères vides sont omis (F12-C4). */
export function criteresVersParams(c: CriteresPlanning): Record<string, string> {
  const params: Record<string, string> = {};
  if (c.recherche !== '') params['q'] = c.recherche;
  if (c.projetIds.length) params['projets'] = liste(c.projetIds);
  if (c.equipeIds.length) params['equipes'] = liste(c.equipeIds);
  if (c.lieuIds.length) params['lieux'] = liste(c.lieuIds);
  if (c.profilIds.length) params['profils'] = liste(c.profilIds);
  if (c.competenceIds.length) params['competences'] = liste(c.competenceIds);
  if (c.charges.length) params['charges'] = liste(c.charges);
  if (c.monPlanning) params['moi'] = '1';
  return params;
}

function lireListe(valeur: string | string[] | undefined): string[] {
  const texte = Array.isArray(valeur) ? valeur.join(SEPARATEUR) : (valeur ?? '');
  return texte.split(SEPARATEUR).filter((v) => v !== '');
}

/** Paramètres d'URL vers critères ; valeurs inconnues ignorées (F12-C4). */
export function paramsVersCriteres(p: ParamsEntree): CriteresPlanning {
  const recherche = p['q'];
  return {
    ...criteresVides(),
    recherche: (Array.isArray(recherche) ? recherche[0] : recherche) ?? '',
    projetIds: lireListe(p['projets']),
    equipeIds: lireListe(p['equipes']),
    lieuIds: lireListe(p['lieux']),
    profilIds: lireListe(p['profils']),
    competenceIds: lireListe(p['competences']),
    charges: lireListe(p['charges']).filter((c): c is StatutCharge => STATUTS_CHARGE.includes(c as StatutCharge)),
    monPlanning: p['moi'] === '1',
  };
}
