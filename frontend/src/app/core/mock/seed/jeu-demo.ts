import { HEURES_JOUR_DEFAUT, JOURS_OUVRES, PALETTE_PROJETS, TAUX_UTILISATION_CIBLE } from '../../domain/constantes';
import { Id, IsoDate } from '../../domain/commun.model';
import { Personne, TypePersonne } from '../../domain/personne.model';
import { Affectation, Conge, SaisieTemps, StatutAffectation, StatutConge, TypeConge } from '../../domain/planning.model';
import { Baseline, Jalon, Phase, Projet, RapportHebdo, StatutJalon, StatutProjet, StatutTache, Tache, TypeBudget } from '../../domain/projet.model';
import { ModeleProjet } from '../../domain/modele.model';
import { Competence, Equipe, JourFerie, Lieu, Profil } from '../../domain/referentiel.model';
import { ajouterJours, joursEntre, lundiDe, versIso } from '../../utils/dates';
import { nouvelId } from '../../utils/uuid';
import type { EtatDb } from '../mock-db';

// --- Référentiels ----------------------------------------------------------------------------

const PROFILS_SEED: Record<string, string[]> = {
  'Chef de projet': ['Gestion de projet', 'Agile / Scrum', 'Planification', 'Suivi budgétaire', 'Communication'],
  'Développeur front': ['Angular', 'TypeScript', 'HTML / CSS', 'Accessibilité', 'Tests front'],
  'Développeur back': ['.NET / C#', 'SQL', 'API REST', 'Entity Framework', 'Tests back'],
  'Développeur full stack': ['Angular', 'TypeScript', '.NET / C#', 'SQL', 'API REST'],
};
const COMPETENCES_SUPPLEMENTAIRES = ['CI/CD', 'Sécurité applicative', "UX / Design d'interface"];

interface DefPersonne {
  cle: string;
  nom: string;
  profil: string;
  equipe: string;
  lieu: string;
  heures: number;
  taux: number;
  type: TypePersonne;
  competences: string[];
}

// Alice Admin et Bob Membre correspondent aux comptes de connexion simulés (MOCK_USERS).
const PERSONNES_SEED: DefPersonne[] = [
  { cle: 'alice', nom: 'Alice Admin', profil: 'Chef de projet', equipe: 'Produit', lieu: 'France', heures: 7, taux: 72, type: 'salarie', competences: ['Gestion de projet', 'Planification', 'Suivi budgétaire', 'Communication'] },
  { cle: 'camille', nom: 'Camille Lefèvre', profil: 'Chef de projet', equipe: 'Produit', lieu: 'France', heures: 7, taux: 66, type: 'salarie', competences: ['Gestion de projet', 'Agile / Scrum', 'Planification', 'Communication'] },
  { cle: 'bob', nom: 'Bob Membre', profil: 'Développeur full stack', equipe: 'Delivery', lieu: 'France', heures: 7, taux: 58, type: 'salarie', competences: ['Angular', 'TypeScript', '.NET / C#', 'SQL', 'API REST'] },
  { cle: 'ines', nom: 'Inès Moreau', profil: 'Développeur front', equipe: 'Delivery', lieu: 'France', heures: 7, taux: 54, type: 'salarie', competences: ['Angular', 'TypeScript', 'HTML / CSS', 'Accessibilité'] },
  { cle: 'hugo', nom: 'Hugo Marchand', profil: 'Développeur front', equipe: 'Delivery', lieu: 'France', heures: 7, taux: 50, type: 'salarie', competences: ['Angular', 'HTML / CSS', 'Tests front', "UX / Design d'interface"] },
  { cle: 'nadia', nom: 'Nadia Benali', profil: 'Développeur front', equipe: 'Delivery', lieu: 'Belgique', heures: 4, taux: 52, type: 'salarie', competences: ['TypeScript', 'HTML / CSS', 'Accessibilité'] },
  { cle: 'mathieu', nom: 'Mathieu Garnier', profil: 'Développeur back', equipe: 'Plateforme', lieu: 'France', heures: 7, taux: 60, type: 'salarie', competences: ['.NET / C#', 'SQL', 'API REST', 'Entity Framework', 'Tests back'] },
  { cle: 'sofia', nom: 'Sofia Rossi', profil: 'Développeur back', equipe: 'Plateforme', lieu: 'France', heures: 7, taux: 62, type: 'salarie', competences: ['.NET / C#', 'API REST', 'Entity Framework', 'Sécurité applicative'] },
  { cle: 'thomas', nom: 'Thomas Vandenberghe', profil: 'Développeur back', equipe: 'Plateforme', lieu: 'Belgique', heures: 7, taux: 57, type: 'salarie', competences: ['.NET / C#', 'SQL', 'Tests back', 'CI/CD'] },
  { cle: 'yanis', nom: 'Yanis Haddad', profil: 'Développeur full stack', equipe: 'Delivery', lieu: 'France', heures: 7, taux: 61, type: 'salarie', competences: ['Angular', 'TypeScript', '.NET / C#', 'SQL'] },
  { cle: 'julien', nom: 'Julien Perret', profil: 'Développeur full stack', equipe: 'Delivery', lieu: 'France', heures: 7, taux: 88, type: 'freelance', competences: ['Angular', '.NET / C#', 'API REST', 'SQL'] },
  { cle: 'maelle', nom: 'Maëlle Roux', profil: 'Développeur full stack', equipe: 'Plateforme', lieu: 'France', heures: 7, taux: 96, type: 'freelance', competences: ['.NET / C#', 'SQL', 'API REST', 'CI/CD'] },
];

const COULEURS = {
  cobalt: '#2F5FD0',
  sarcelle: '#0B7A75',
  ocre: '#996300',
  prune: '#B8337A',
  brique: '#C2410C',
  lavande: '#B9A0F0',
};

// --- Jours fériés ----------------------------------------------------------------------------

/** Dimanche de Pâques (algorithme de Meeus / Jones / Butcher). */
function paques(an: number): Date {
  const a = an % 19;
  const b = Math.floor(an / 100);
  const c = an % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(an, mois - 1, jour);
}

function apresPaques(an: number, jours: number): IsoDate {
  const d = paques(an);
  d.setDate(d.getDate() + jours);
  return versIso(d);
}

function feriesFrance(an: number): [IsoDate, string][] {
  return [
    [`${an}-01-01`, "Jour de l'An"],
    [apresPaques(an, 1), 'Lundi de Pâques'],
    [`${an}-05-01`, 'Fête du Travail'],
    [`${an}-05-08`, 'Victoire 1945'],
    [apresPaques(an, 39), 'Ascension'],
    [apresPaques(an, 50), 'Lundi de Pentecôte'],
    [`${an}-07-14`, 'Fête nationale'],
    [`${an}-08-15`, 'Assomption'],
    [`${an}-11-01`, 'Toussaint'],
    [`${an}-11-11`, 'Armistice 1918'],
    [`${an}-12-25`, 'Noël'],
  ];
}

function feriesBelgique(an: number): [IsoDate, string][] {
  return [
    [`${an}-01-01`, "Nouvel An"],
    [apresPaques(an, 1), 'Lundi de Pâques'],
    [`${an}-05-01`, 'Fête du Travail'],
    [apresPaques(an, 39), 'Ascension'],
    [apresPaques(an, 50), 'Lundi de Pentecôte'],
    [`${an}-07-21`, 'Fête nationale belge'],
    [`${an}-08-15`, 'Assomption'],
    [`${an}-11-01`, 'Toussaint'],
    [`${an}-11-11`, "Armistice"],
    [`${an}-12-25`, 'Noël'],
  ];
}

// --- Fabrique --------------------------------------------------------------------------------

/**
 * Jeu de démonstration (entreprise fictive de services numériques), relatif à `aujourdhui` :
 * les semaines sont désignées par leur décalage `w` par rapport au lundi de la semaine courante.
 */
export function creerJeuDemo(aujourdhui: Date): EtatDb {
  const lundi0 = lundiDe(versIso(aujourdhui));
  const lun = (w: number): IsoDate => ajouterJours(lundi0, 7 * w);
  const ven = (w: number): IsoDate => ajouterJours(lundi0, 7 * w + 4);

  // Compétences, profils
  const competences: Competence[] = [];
  const competenceId = new Map<string, Id>();
  for (const nom of [...new Set([...Object.values(PROFILS_SEED).flat(), ...COMPETENCES_SUPPLEMENTAIRES])]) {
    const c: Competence = { id: nouvelId(), nom };
    competences.push(c);
    competenceId.set(nom, c.id);
  }
  const profils: Profil[] = Object.entries(PROFILS_SEED).map(([nom, liste]) => ({
    id: nouvelId(),
    nom,
    competenceIds: liste.map((n) => competenceId.get(n)!),
  }));
  const profilId = new Map(profils.map((p) => [p.nom, p.id]));

  const equipes: Equipe[] = ['Produit', 'Delivery', 'Plateforme'].map((nom) => ({ id: nouvelId(), nom }));
  const equipeId = new Map(equipes.map((e) => [e.nom, e.id]));

  const lieux: Lieu[] = ['France', 'Belgique'].map((nom) => ({ id: nouvelId(), nom }));
  const lieuId = new Map(lieux.map((l) => [l.nom, l.id]));

  const joursFeries: JourFerie[] = [];
  for (const an of [aujourdhui.getFullYear(), aujourdhui.getFullYear() + 1]) {
    for (const [date, libelle] of feriesFrance(an)) joursFeries.push({ id: nouvelId(), lieuId: lieuId.get('France')!, date, libelle });
    for (const [date, libelle] of feriesBelgique(an)) joursFeries.push({ id: nouvelId(), lieuId: lieuId.get('Belgique')!, date, libelle });
  }

  // Personnes
  const personnes: Personne[] = PERSONNES_SEED.map((d) => ({
    id: nouvelId(),
    nom: d.nom,
    email: `${d.nom.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, '.')}@contoso.test`,
    profilId: profilId.get(d.profil)!,
    competenceIds: d.competences.map((n) => competenceId.get(n)!),
    equipeId: equipeId.get(d.equipe)!,
    lieuId: lieuId.get(d.lieu)!,
    heuresParJour: d.heures,
    tauxHoraire: d.taux,
    type: d.type,
    archive: false,
  }));
  const personneId = new Map(PERSONNES_SEED.map((d, i) => [d.cle, personnes[i].id]));
  const pid = (cle: string): Id => personneId.get(cle)!;

  // Projets
  interface DefProjet {
    cle: string; nom: string; client: string; couleur: string; chef: string; statut: StatutProjet;
    debut: number; fin: number; typeBudget: TypeBudget; budget: number; facturable: boolean; description: string;
  }
  const defsProjets: DefProjet[] = [
    { cle: 'p1', nom: 'Refonte du site e-commerce Delorme', client: 'Maison Delorme', couleur: COULEURS.cobalt, chef: 'alice', statut: 'confirme', debut: -8, fin: 9, typeBudget: 'heures', budget: 1400, facturable: true, description: "Refonte complète de la boutique en ligne : catalogue, panier, tunnel de commande et paiement, avec un nouveau design system." },
    { cle: 'p2', nom: 'Application mobile de suivi de livraisons', client: 'Transports Lambert', couleur: COULEURS.sarcelle, chef: 'camille', statut: 'confirme', debut: -4, fin: 12, typeBudget: 'montant', budget: 96000, facturable: true, description: "Application iOS et Android permettant aux clients de suivre leurs livraisons en temps réel." },
    { cle: 'p3', nom: 'Migration du SI RH', client: 'Groupe Valmont', couleur: COULEURS.ocre, chef: 'camille', statut: 'confirme', debut: -10, fin: 4, typeBudget: 'heures', budget: 900, facturable: true, description: "Migration de l'ancien logiciel de paie et de gestion RH vers la nouvelle plateforme, avec reprise des données historiques." },
    { cle: 'p4', nom: 'Portail client B2B', client: 'Établissements Hervé', couleur: COULEURS.prune, chef: 'alice', statut: 'confirme', debut: -1, fin: 14, typeBudget: 'montant', budget: 185000, facturable: true, description: "Portail de commande et de suivi de compte pour les clients professionnels." },
    { cle: 'p5', nom: 'API de paiement', client: "Pay'Ouest", couleur: COULEURS.brique, chef: 'camille', statut: 'confirme', debut: -3, fin: 5, typeBudget: 'heures', budget: 600, facturable: true, description: "API d'autorisation et de rapprochement de paiements, avec webhooks et tests de charge." },
    { cle: 'p6', nom: 'Plateforme interne de veille technologique', client: 'Interne', couleur: COULEURS.lavande, chef: 'alice', statut: 'provisoire', debut: 2, fin: 9, typeBudget: 'aucun', budget: 0, facturable: false, description: "Outil interne de partage de veille technique entre les équipes, en attente d'arbitrage." },
  ];
  const projets: Projet[] = defsProjets.map((d) => ({
    id: nouvelId(),
    nom: d.nom,
    client: d.client,
    couleur: d.couleur,
    chefDeProjetId: pid(d.chef),
    statut: d.statut,
    dateDebut: lun(d.debut),
    dateFin: ven(d.fin),
    typeBudget: d.typeBudget,
    budget: d.budget,
    facturable: d.facturable,
    description: d.description,
  }));
  const projetId = new Map(defsProjets.map((d, i) => [d.cle, projets[i].id]));
  const couleurProjet = new Map(defsProjets.map((d) => [d.cle, d.couleur]));

  // Phases : [projet, nom, semaine début, semaine fin, budget h]
  const defsPhases: [string, string, number, number, number | null][] = [
    ['p1', 'Cadrage', -8, -6, 120], ['p1', 'Conception', -5, -3, 260], ['p1', 'Développement', -2, 5, 800], ['p1', 'Recette', 6, 9, 220],
    ['p2', 'Cadrage', -4, -3, null], ['p2', 'Conception', -2, -1, null], ['p2', 'Développement', 0, 9, null], ['p2', 'Recette', 10, 12, null],
    ['p3', 'Cadrage', -10, -9, 80], ['p3', 'Conception', -8, -6, 180], ['p3', 'Développement', -5, 0, 460], ['p3', 'Recette', 1, 4, 180],
    ['p4', 'Cadrage', -1, 1, null], ['p4', 'Conception', 2, 4, null], ['p4', 'Développement', 5, 11, null], ['p4', 'Recette', 12, 14, null],
    ['p5', 'Conception', -3, -2, 100], ['p5', 'Développement', -1, 3, 380], ['p5', 'Recette', 4, 5, 120],
    ['p6', 'Cadrage', 2, 3, null], ['p6', 'Conception', 4, 6, null], ['p6', 'Développement', 7, 9, null],
  ];
  const phases: Phase[] = defsPhases.map(([p, nom, a, b, budgetHeures]) => ({
    id: nouvelId(), projetId: projetId.get(p)!, nom, dateDebut: lun(a), dateFin: ven(b), couleur: couleurProjet.get(p)!, budgetHeures,
  }));
  const phaseId = (p: string, nom: string): Id => phases.find((ph) => ph.projetId === projetId.get(p) && ph.nom === nom)!.id;

  // Jalons : [projet, nom, date, statut]
  const defsJalons: [string, string, IsoDate, StatutJalon][] = [
    ['p1', 'Cadrage validé', ven(-6), 'atteint'], ['p1', 'Maquettes validées par le client', ven(-3), 'atteint'],
    ['p1', 'Mise en recette', lun(6), 'a_venir'], ['p1', 'Mise en production', ven(9), 'a_venir'],
    ['p2', 'Prototype cliquable validé', ven(-1), 'atteint'], ['p2', 'Version bêta', ven(6), 'a_venir'], ['p2', 'Publication sur les stores', ven(12), 'a_venir'],
    ['p3', 'Spécifications signées', ven(-6), 'atteint'], ['p3', 'Reprise de données validée', ven(-1), 'manque'], ['p3', 'Bascule en production', ven(4), 'a_venir'],
    ['p4', 'Cadrage validé', ven(1), 'a_venir'], ['p4', 'Maquettes validées', ven(4), 'a_venir'], ['p4', 'Livraison en recette', ven(11), 'a_venir'],
    ['p5', "Contrat d'interface figé", ven(-2), 'atteint'], ['p5', 'Pré-audit de sécurité', ven(3), 'a_venir'], ['p5', 'Mise en production', ven(5), 'a_venir'],
    ['p6', 'Décision go / no-go', ven(3), 'a_venir'],
  ];
  const jalons: Jalon[] = defsJalons.map(([p, nom, date, statut]) => ({ id: nouvelId(), projetId: projetId.get(p)!, nom, date, statut }));

  // Tâches : [clé, projet, phase, nom, personne, semaine début, semaine fin, heures, statut, prédécesseurs]
  type DefTache = [string, string, string, string, string, number, number, number, StatutTache, string[]];
  const defsTaches: DefTache[] = [
    ['t1a', 'p1', 'Cadrage', 'Atelier de cadrage et backlog', 'alice', -8, -8, 28, 'terminee', []],
    ['t1b', 'p1', 'Conception', "Maquettes du parcours d'achat", 'ines', -5, -3, 70, 'terminee', ['t1a']],
    ['t1c', 'p1', 'Développement', 'Catalogue et fiches produit', 'ines', -2, 3, 120, 'en_cours', ['t1b']],
    ['t1d', 'p1', 'Développement', 'API panier et commandes', 'mathieu', -2, 3, 110, 'en_cours', ['t1b']],
    ['t1e', 'p1', 'Développement', 'Tunnel de commande et paiement', 'yanis', 2, 5, 90, 'a_faire', ['t1c', 't1d']],
    ['t1f', 'p1', 'Recette', 'Recette utilisateur', 'camille', 6, 8, 60, 'a_faire', ['t1e']],
    ['t2a', 'p2', 'Conception', 'Prototype cliquable', 'nadia', -2, -1, 40, 'terminee', []],
    ['t2b', 'p2', 'Développement', 'API de suivi des livraisons', 'sofia', 0, 5, 140, 'en_cours', ['t2a']],
    ['t2c', 'p2', 'Développement', 'Écrans de suivi', 'julien', 1, 6, 160, 'a_faire', ['t2a']],
    ['t2d', 'p2', 'Développement', 'Notifications et mode hors ligne', 'julien', 7, 9, 80, 'a_faire', ['t2b', 't2c']],
    ['t3a', 'p3', 'Conception', 'Cartographie des données RH', 'thomas', -8, -6, 60, 'terminee', []],
    ['t3b', 'p3', 'Développement', 'Reprise de données', 'sofia', -5, 0, 150, 'en_cours', ['t3a']],
    ['t3c', 'p3', 'Développement', 'Interfaces avec la paie', 'julien', -4, 0, 130, 'en_cours', ['t3a']],
    ['t3d', 'p3', 'Recette', 'Recette et bascule', 'camille', 1, 4, 70, 'a_faire', ['t3b', 't3c']],
    ['t4a', 'p4', 'Cadrage', 'Atelier de cadrage du portail', 'alice', -1, 0, 24, 'en_cours', []],
    ['t4b', 'p4', 'Conception', 'Parcours client et maquettes', 'hugo', 2, 4, 80, 'a_faire', ['t4a']],
    ['t4c', 'p4', 'Développement', "Socle d'authentification", 'maelle', 5, 7, 90, 'a_faire', ['t4b']],
    ['t5a', 'p5', 'Conception', "Contrat d'interface", 'yanis', -3, -2, 30, 'terminee', []],
    ['t5b', 'p5', 'Développement', "Service d'autorisation de paiement", 'maelle', -1, 2, 120, 'en_cours', ['t5a']],
    ['t5c', 'p5', 'Développement', 'Webhooks et rapprochement', 'thomas', 0, 3, 100, 'en_cours', ['t5a']],
    ['t5d', 'p5', 'Recette', 'Tests de charge et de sécurité', 'sofia', 4, 5, 50, 'a_faire', ['t5b', 't5c']],
    ['t6a', 'p6', 'Cadrage', 'Cadrage de la plateforme', 'alice', 2, 3, 20, 'a_faire', []],
    ['t6b', 'p6', 'Conception', 'Prototype de veille', 'hugo', 4, 6, 60, 'a_faire', ['t6a']],
  ];
  const tacheId = new Map(defsTaches.map((t) => [t[0], nouvelId()]));
  const taches: Tache[] = defsTaches.map(([cle, p, phase, nom, pers, a, b, heures, statut, preds]) => ({
    id: tacheId.get(cle)!,
    projetId: projetId.get(p)!,
    phaseId: phaseId(p, phase),
    nom,
    personneId: pid(pers),
    dateDebut: lun(a),
    dateFin: ven(b),
    heuresEstimees: heures,
    statut,
    predecesseurIds: preds.map((x) => tacheId.get(x)!),
  }));

  // Baseline du projet 1, prise après le cadrage (la phase de développement a depuis glissé d'une semaine)
  const p1 = projets[0];
  const baselines: Baseline[] = [
    {
      id: nouvelId(),
      projetId: p1.id,
      dateCreation: ven(-6),
      projet: { dateDebut: lun(-8), dateFin: ven(8), heures: 1300 },
      phases: [
        { nom: 'Cadrage', a: -8, b: -6, heures: 120 }, { nom: 'Conception', a: -5, b: -3, heures: 240 },
        { nom: 'Développement', a: -2, b: 4, heures: 740 }, { nom: 'Recette', a: 5, b: 8, heures: 200 },
      ].map((d) => ({ phaseId: phaseId('p1', d.nom), nom: d.nom, dateDebut: lun(d.a), dateFin: ven(d.b), heures: d.heures })),
      taches: defsTaches
        .filter((t) => t[1] === 'p1')
        .map((t) => ({ tacheId: tacheId.get(t[0])!, nom: t[3], dateDebut: lun(t[5]), dateFin: ven(Math.min(t[6], 4)), heures: t[7] })),
    },
  ];

  const rapportsHebdo: RapportHebdo[] = [
    {
      id: nouvelId(), projetId: p1.id, semaine: lun(-1),
      risques: "L'environnement de test du prestataire de paiement n'est pas encore livré : risque de décalage de deux jours sur le tunnel de commande.",
      actions: "Relancer le prestataire cette semaine. Prévoir un simulateur de paiement pour ne pas bloquer l'équipe.",
    },
    {
      id: nouvelId(), projetId: projets[2].id, semaine: lun(-1),
      risques: "La reprise de données révèle des écarts sur environ 3 % des dossiers salariés (dates d'ancienneté).",
      actions: "Atelier de correction avec les RH jeudi. Décaler la validation de la reprise d'une semaine.",
    },
  ];

  // Affectations : [personne, projet, semaine début, semaine fin, h/jour, statut, phase, tâche]
  type DefAff = [string, string, number, number, number, StatutAffectation, string | null, string | null];
  const C = 'confirmee';
  const P = 'provisoire';
  const defsAff: DefAff[] = [
    ['alice', 'p1', -2, 4, 2, C, null, null], ['alice', 'p4', -1, 1, 2, C, 'Cadrage', 't4a'], ['alice', 'p4', 2, 4, 2, C, 'Conception', null],
    ['alice', 'p5', -2, 3, 1.5, C, null, null], ['alice', 'p6', 2, 4, 1, P, 'Cadrage', 't6a'],
    ['camille', 'p2', -2, 4, 3, C, null, null], ['camille', 'p3', -2, 4, 2.5, C, null, null], ['camille', 'p5', -1, 3, 1.5, C, null, null],
    ['bob', 'p3', -2, 0, 3, C, 'Développement', null], ['bob', 'p1', -2, 4, 4, C, 'Développement', null], ['bob', 'p5', 1, 3, 3, C, 'Développement', null],
    ['ines', 'p1', -2, 4, 6, C, 'Développement', 't1c'],
    ['hugo', 'p1', -2, -1, 6, C, 'Développement', 't1c'], ['hugo', 'p1', 0, 0, 1.5, C, 'Développement', null],
    ['hugo', 'p4', 1, 1, 5, C, 'Cadrage', null], ['hugo', 'p4', 2, 3, 5, C, 'Conception', 't4b'], ['hugo', 'p6', 2, 3, 2, P, 'Cadrage', null],
    ['nadia', 'p1', -2, -1, 4, C, 'Développement', null], ['nadia', 'p2', 0, 3, 3, C, 'Développement', null], ['nadia', 'p4', 1, 3, 1, C, null, null],
    ['mathieu', 'p1', -2, 3, 5, C, 'Développement', 't1d'], ['mathieu', 'p5', -1, 3, 2, C, 'Développement', null],
    ['sofia', 'p3', -2, -1, 6, C, 'Développement', 't3b'], ['sofia', 'p3', 0, 1, 2, C, null, null], ['sofia', 'p2', 0, 4, 5, C, 'Développement', 't2b'],
    ['sofia', 'p5', 2, 4, 2, C, null, null],
    ['thomas', 'p3', -2, 2, 1, C, null, null], ['thomas', 'p5', -1, 3, 6, C, 'Développement', 't5c'],
    ['yanis', 'p1', -2, 3, 4, C, 'Développement', null], ['yanis', 'p5', -2, -2, 3, C, 'Conception', 't5a'], ['yanis', 'p5', -1, -1, 3, C, 'Développement', null],
    ['yanis', 'p5', 0, 1, 4, C, 'Développement', null], ['yanis', 'p5', 2, 3, 3, C, 'Développement', null],
    ['julien', 'p3', -2, 0, 6, C, 'Développement', 't3c'], ['julien', 'p2', 1, 4, 6, C, 'Développement', 't2c'],
    ['maelle', 'p3', -2, -2, 5, C, 'Développement', null], ['maelle', 'p5', -1, 3, 5, C, 'Développement', 't5b'], ['maelle', 'p4', 1, 3, 2, P, null, null],
  ];
  const affectations: Affectation[] = defsAff.map(([pers, p, a, b, heures, statut, phase, tache]) => ({
    id: nouvelId(),
    personneId: pid(pers),
    projetId: projetId.get(p)!,
    phaseId: phase ? phaseId(p, phase) : null,
    tacheId: tache ? tacheId.get(tache)! : null,
    libelle: phase || tache ? null : p === 'p6' || pers === 'alice' || pers === 'camille' ? 'Pilotage du projet' : null,
    dateDebut: lun(a),
    dateFin: ven(b),
    heuresParJour: heures,
    statut,
    note: statut === 'provisoire' ? 'En attente de confirmation du client.' : '',
  }));

  // Congés : [personne, type, début, fin, h/jour, statut, note, motif de refus]
  type DefConge = [string, TypeConge, IsoDate, IsoDate, number | null, StatutConge, string, string | null];
  const defsConges: DefConge[] = [
    ['hugo', 'conges_payes', lun(-5), ven(-5), null, 'approuve', 'Vacances', null],
    ['alice', 'maladie', ajouterJours(lun(-3), 1), ajouterJours(lun(-3), 2), null, 'approuve', '', null],
    ['ines', 'conges_payes', lun(5), ven(6), null, 'approuve', 'Vacances de fin de projet', null],
    ['bob', 'conges_payes', ven(6), ven(6), 3.5, 'approuve', 'Après-midi', null],
    ['thomas', 'conges_payes', ven(8), ven(8), null, 'approuve', 'Pont', null],
    ['yanis', 'conges_payes', ven(4), lun(5), null, 'en_attente', 'Long week-end', null],
    ['camille', 'autre', ajouterJours(lun(5), 2), ajouterJours(lun(5), 2), 3.5, 'en_attente', 'Rendez-vous médical', null],
    ['nadia', 'conges_payes', lun(3), ven(3), null, 'refuse', 'Vacances', 'Semaine de la pré-recette du portail : merci de décaler.'],
  ];
  const conges: Conge[] = defsConges.map(([pers, type, dateDebut, dateFin, heuresParJour, statut, note, motifRefus]) => ({
    id: nouvelId(), personneId: pid(pers), type, dateDebut, dateFin, heuresParJour, statut, note, motifRefus,
  }));

  // Temps passés sur les deux semaines écoulées, d'après les affectations confirmées
  const saisiesTemps: SaisieTemps[] = [];
  const jouvres = [...joursEntre(lun(-2), ven(-2)), ...joursEntre(lun(-1), ven(-1))];
  affectations
    .filter((a) => a.statut === 'confirmee')
    .forEach((a, i) => {
      jouvres.forEach((jour, k) => {
        if (jour < a.dateDebut || jour > a.dateFin || (i + k) % 13 === 0) return;
        const heures = (i + k) % 7 === 3 ? Math.max(0.5, a.heuresParJour - 0.5) : a.heuresParJour;
        saisiesTemps.push({ id: nouvelId(), personneId: a.personneId, projetId: a.projetId, affectationId: a.id, date: jour, heures });
      });
    });

  return {
    competences, profils, equipes, lieux, joursFeries, personnes, projets, phases, jalons, taches, baselines,
    rapportsHebdo, affectations, conges, saisiesTemps, modeles: creerModelesDemo(),
    parametres: { joursOuvres: [...JOURS_OUVRES], heuresParJourDefaut: HEURES_JOUR_DEFAUT, tauxUtilisationCible: TAUX_UTILISATION_CIBLE },
  };
}

// --- Modèles de projet (F29-C5) --------------------------------------------------------------

type DefPhaseModele = [nom: string, decalage: number, duree: number, budgetHeures: number];
type DefJalonModele = [nom: string, decalage: number];
type DefTacheModele = [cle: string, nom: string, phase: string, decalage: number, duree: number, heures: number, predecesseurs: string[]];

function modeleDemo(
  nom: string, description: string, dureeJours: number, phases: DefPhaseModele[], jalons: DefJalonModele[], taches: DefTacheModele[],
): ModeleProjet {
  return {
    id: nouvelId(), nom, description, dureeJours,
    phases: phases.map(([n, decalageJours, duree, budgetHeures], i) => ({
      cle: `ph${i + 1}`, nom: n, couleur: PALETTE_PROJETS[i % PALETTE_PROJETS.length], decalageJours, dureeJours: duree, budgetHeures,
    })),
    jalons: jalons.map(([n, decalageJours]) => ({ nom: n, decalageJours })),
    taches: taches.map(([cle, n, phaseCle, decalageJours, duree, heuresEstimees, predecesseurCles]) => ({
      cle, nom: n, phaseCle, decalageJours, dureeJours: duree, heuresEstimees, predecesseurCles,
    })),
  };
}

function creerModelesDemo(): ModeleProjet[] {
  return [
    modeleDemo('Site web', "Création ou refonte d'un site vitrine ou institutionnel.", 90,
      [['Cadrage', 0, 14, 40], ['Conception', 14, 21, 120], ['Réalisation', 35, 35, 320], ['Recette et mise en ligne', 70, 20, 80]],
      [['Validation des maquettes', 34], ['Mise en recette', 69], ['Mise en ligne', 89]],
      [
        ['t1', 'Atelier de cadrage', 'ph1', 0, 5, 24, []],
        ['t2', 'Rédaction du cahier des charges', 'ph1', 5, 9, 16, ['t1']],
        ['t3', 'Maquettes des pages', 'ph2', 14, 14, 80, ['t2']],
        ['t4', 'Charte graphique', 'ph2', 28, 7, 40, ['t3']],
        ['t5', 'Intégration des pages', 'ph3', 35, 21, 160, ['t4']],
        ['t6', 'Gestion des contenus', 'ph3', 56, 14, 160, ['t5']],
        ['t7', 'Recette', 'ph4', 70, 12, 48, ['t6']],
        ['t8', 'Mise en ligne', 'ph4', 82, 8, 32, ['t7']],
      ]),
    modeleDemo('Application mobile', 'Application iOS et Android, du cadrage à la publication sur les stores.', 120,
      [['Cadrage', 0, 14, 40], ['Design', 14, 28, 160], ['Développement', 42, 49, 560], ['Tests et publication', 91, 29, 160]],
      [['Validation du design', 41], ['Version bêta', 90], ['Publication sur les stores', 119]],
      [
        ['t1', 'Étude des besoins utilisateurs', 'ph1', 0, 14, 40, []],
        ['t2', 'Parcours et maquettes', 'ph2', 14, 21, 100, ['t1']],
        ['t3', 'Design system mobile', 'ph2', 35, 7, 60, ['t2']],
        ['t4', 'API et authentification', 'ph3', 42, 21, 240, ['t3']],
        ['t5', 'Écrans et navigation', 'ph3', 63, 28, 320, ['t3']],
        ['t6', 'Tests sur appareils', 'ph4', 91, 14, 80, ['t4', 't5']],
        ['t7', 'Correction des anomalies', 'ph4', 105, 7, 40, ['t6']],
        ['t8', 'Soumission aux stores', 'ph4', 112, 8, 40, ['t7']],
      ]),
  ];
}
