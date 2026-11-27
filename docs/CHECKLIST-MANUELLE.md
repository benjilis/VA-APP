# Checklist de validation manuelle

Les 12 critères ci-dessous concernent le rendu visuel ou un geste à la souris : aucun test automatique ne peut les prouver. Ils sont « à valider par l'utilisateur » dans [TRACE.md](../TRACE.md). Dis-moi pour chacun : OK, ou ce qui ne va pas.

**Lancer la maquette :** `cd frontend && npm start`, puis http://localhost:4200, et connecte-toi avec « Alice Admin ».
Pour repartir de données propres : Paramètres → Données → « Réinitialiser les données de démonstration ».

| # | Critère | Où | Quoi faire | Ce qu'il faut observer |
|---|---|---|---|---|
| 1 | F01-C6 | Toutes les pages | Naviguer avec la barre latérale, fenêtre à 1280 px de large | Barre à icônes sombre à gauche, contenu à droite, pas de barre de défilement horizontale sur la page |
| 2 | F23-C10 | Personnes, Planning | Regarder les lignes des personnes | Profil sous le nom, compétences en puces, « +N » quand il y en a plus de 3 |
| 3 | F05-C7 | Projets | Regarder la colonne « Budget planifié » | Pastille et barre à la couleur du projet ; barre rouge si > 100 % |
| 4 | F07-C5 | Planning | Semaine en cours, puis semaine de Noël 2026 | Week-ends grisés, colonne du jour mise en évidence, libellé du férié au survol de l'en-tête, congés hachurés « Congé » |
| 5 | F07-C6 | Planning | Regarder les blocs et les taux | Blocs aux couleurs des projets ; taux en rouge au-delà de 100 % (Yanis Haddad), en orange sous 50 % (Hugo Marchand) |
| 6 | F10-C4 | Planning | Semaine +2 (bouton « Suivant » deux fois) | Affectations provisoires en contour pointillé et fond clair ; « Afficher les provisoires » les masque |
| 7 | F11-C1 | Planning | Glisser un bloc d'un jour vers la droite, puis sur une autre ligne | Le bloc suit la souris ; dates décalées (ou personne changée) ; notification « Affectation déplacée. » avec « Annuler » qui restaure |
| 8 | F11-C4 | Planning | Tirer la poignée sur le bord droit d'un bloc | La date de fin s'allonge ou se raccourcit (jamais avant le début) |
| 9 | F15-C4 | Projets → un projet → onglet Plan | Regarder les lignes | Les affectations des autres projets apparaissent en gris clair ; bandeau des phases et losanges des jalons au-dessus |
| 10 | F20-C4 | Rapports | Choisir « Ce mois » | Graphique en barres par semaine : capacité nette vs planifié, légende lisible |
| 11 | F21-C3 | Projets → un projet → onglet Budget | Regarder le graphique | Ligne de budget, courbe de planifié cumulé, courbe de réalisé cumulé, par semaine |
| 12 | F22-C3 | Projets → un projet → onglet Rapport | Cliquer « Imprimer » (ou Ctrl+P) | L'aperçu d'impression montre le rapport seul, sans la barre latérale ni les boutons |

## Points à essayer aussi (déjà couverts par des tests, mais utiles à voir)
- Planning : clic sur une cellule vide → « Nouvelle affectation » ; clic sur un bloc → modification ; Ctrl+clic sur deux blocs → « Décaler la sélection… ».
- Planning : filtres (profil, compétence, charge, « Mon planning ») et URL qui les mémorise.
- Clic droit sur une cellule → « Ajouter un congé » ; le badge rouge de « Congés » compte les congés en attente.

## Lot 2 (v0.2) — 4 points visuels de plus

Se connecter successivement avec Alice (Administrateur), Camille (Chef de projet) et Bob (Membre) : l'écran de connexion propose les 3 comptes.

| # | Critère | Où | Quoi faire | Ce qu'il faut observer |
|---|---|---|---|---|
| 13 | F24-C9 | En-tête | Se connecter avec chacun des 3 comptes | Petite étiquette « Administrateur », « Chef de projet » ou « Membre » à côté du nom |
| 14 | F25-C8 | Projet de Camille → onglet Gantt (connecté avec Camille) | Glisser une barre de tâche d'une semaine vers la droite, puis tirer son bord droit | La barre suit la souris ; si une tâche dépendante entre en conflit : « Décaler N tâche(s) dépendante(s)… ? », puis « N tâche(s) décalée(s). » avec « Annuler » |
| 15 | F25-C9 | Onglet Gantt | Zoom Jour / Semaine / Mois, interrupteur « Chemin critique » | Frise lisible, en-tête collant, flèches coudées, jalons en losange, tâches critiques en évidence et les autres atténuées |
| 16 | F28-C7 | Rapports → onglet « Planifié vs réalisé » | Choisir « Ce mois » | Barres groupées par semaine planifié / réalisé, part facturable visible, légende lisible |

### À essayer aussi pour les droits (couverts par des tests)
- Bob (Membre) : pas de « Paramètres », pas de boutons d'édition sur les projets, aucun montant en €, planning en lecture seule, Congés limités aux siens.
- Camille (Chef de projet) : modifie ses projets (Application mobile, Migration du SI RH, API de paiement), lecture seule sur les autres.
- Projets → « Modèles de projet » ; « Nouveau projet » → « Partir d'un modèle ».
