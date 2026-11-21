# Routes inter-villes (hors ligne)

Tronçons routiers réels entre les 137 villes du jeu, générés à partir
d'OpenStreetMap avec **BRouter** (profil voiture), puis simplifiés.

- 713 tronçons réussis, 136 villes connectées (Victoria est isolée et utilise
  le tracé de secours).
- Graphe : `graph.json` (villes calées sur une route + arêtes).
- Géométries : `e/{id}.json` (tableaux `[latitude, longitude]`).
- Poids total : ~3 Mo.
- Aucun appel réseau : tout est lu depuis les assets.
- Données dérivées d'OpenStreetMap, licence **ODbL**.
  Attribution obligatoire : « © OpenStreetMap contributors ».
- Les trajets longs sont obtenus par plus court chemin sur le graphe, puis
  recollage des géométries ; les villes sont reliées à la route par un court
  raccord.

## Régénérer

Le générateur utilisé est un script local (BRouter + tuiles `segments4`), avec
un graphe « 6 plus proches voisines + une ville par secteur de 45° ». Après
régénération, relancer la simplification puis mettre à jour ce dossier.
