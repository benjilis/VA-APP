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
