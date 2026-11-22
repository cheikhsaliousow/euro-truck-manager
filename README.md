# Euro Truck Manager

Prototype de jeu de **gestion de fret routier** en Europe.
Même interface, même design et même carte que **Euro Coach Manager**,
avec un métier réécrit pour le transport de marchandises.

> Projet créé à côté d'Euro Coach Manager. Le dossier d'origine n'a pas été modifié.

## Lancer le jeu

Les fichiers JavaScript sont des modules ES : il faut un petit serveur local.

### Windows (le plus simple)
Double-cliquer sur **demarrer.bat**, puis ouvrir <http://localhost:8080>.

### Avec Node.js
```bash
node serve.js
```

### Avec Python
```bash
python -m http.server 8080
```

## Ce qui est jouable

- **Europe uniquement** : 422 villes réparties dans 38 pays. La création suit
  le modèle d'Euro Coach : on choisit d'abord le **pays** (grille de drapeaux),
  puis la **ville de base** dans ce pays. Les îles sans liaison routière
  (Corse, Malte, Chypre, Crète, Baléares, Canaries, Madère) sont exclues du
  réseau.
- **Fonds photographiques** : bureau pour la création d'entreprise et les
  menus, entrepôt pour la Flotte et le Mail, camion pour le hub Plus.
  Les panneaux restent translucides sur ces photos, comme dans Euro Coach.
- **Carte OpenStreetMap classique** : tuiles raster OSM, routes et libellés
  réels, pastilles de villes, itinéraire bleu et camion. Zoom limité (5–7) et
  déplacement borné au continent avec 2° de marge. Les packs PMTiles locaux
  restent dans le projet : la constante `USE_VECTOR_MAP` de `map.js` permet de
  rebasculer sur le rendu vectoriel hors ligne. Attribution :
  © OpenStreetMap contributors (ODbL).
- **Itinéraires qui suivent les routes** : OSRM en ligne donne le tracé exact ;
  hors ligne, un graphe routier OSM embarqué (`assets/routes`, 137 villes et
  713 tronçons) prend le relais. Un détour anormal est remplacé par une courbe
  de secours.
- **Soixante-six véhicules** répartis en huit gammes et vingt marques fictives :
  - **10 camionnettes** — Auvray (France), Asahi (Japon), Baxter (USA) —
    700 à 1 800 kg, 22 000 à 55 000 €.
  - **10 fourgons** — Lyonel (France), Steinbach (Allemagne), Colossus (USA) —
    1 800 à 3 500 kg, 32 000 à 78 000 €.
  - **10 tracteurs routiers** — Nordvik (Suède), Stetson (USA), Kaminari
    (Japon) — 36 à 45 t tractées, 100 000 à 180 000 €.
  - **10 bennes** — Titano (Italie), Berg (Suède), Kruger (Afrique du Sud) —
    8 à 35 t de charge utile, 72 000 à 195 000 €.
  - **10 frigorifiques** — Frigor (Belgique), Nordfrost (Danemark), Andes
    (Chili), Tropic (Australie) — 5 à 24 t de charge utile, 95 000 à 250 000 €.
  - **10 remorques frigorifiques** — AeroTrail (Pays-Bas), IronHaul (Canada) —
    5 à 30 t, 15 000 à 55 000 €. Elles s'attellent à un tracteur routier :
    la capacité, le volume et les marchandises de la remorque remplacent ceux
    du tracteur, qui conserve sa consommation et sa vitesse.
  - **3 bétaillères (remorques)** — Meseta (Espagne), Pampa (Argentine) — 35 à
    130 têtes, 75 000 à 145 000 €. Elles s'attellent à un tracteur, comme les
    citernes et les frigorifiques.
  - **3 citernes (remorques)** — Meseta (Espagne), Pampa (Argentine) — 15 000 à
    40 000 litres, 120 000 à 170 000 €.
  Le catalogue se sépare en **50 véhicules** (Acheter un véhicule) et
  **16 remorques** (Acheter remorque). Le parc « Mes véhicules » dispose d'un
  interrupteur Camions / Remorques pour ne jamais mélanger les deux.
  Trois classes (A à D) et trois énergies : diesel, essence, électrique.
  La partie commence sans véhicule : le premier camion s'achète dans Flotte,
  avec les 35 000 € de capital de départ.
  Chaque véhicule possède une **photo réelle** dans
  `assets/vehicles/`, optimisée en WebP 1280×853 (66 photos, ~6 Mo au total)
  et préchargée à la demande (véhicule affiché et voisins).
- **Bourse de fret** : **8 offres** générées depuis la ville du véhicule,
  adaptées à sa charge, son volume et ses marchandises autorisées, avec un
  repli vers les villes inutilisées les plus proches dans les zones peu
  denses. Distances de 20 à 450 km en camionnette, de 30 à 900 km en fourgon,
  de 150 à 2 600 km en tracteur (ou avec remorque), de 20 à 400 km en benne,
  de 30 à 850 km en frigorifique, de 30 à 1 100 km en bétaillère, de 30 à
  1 200 km en citerne — avec **197 produits** répartis en 6 catégories (frais,
  général, fragile, ADR, animaux vivants, hors gabarit), chacun avec sa
  vignette, son poids, son volume, son prix, son délai et sa pénalité. Les
  citernes ne reçoivent que des produits liquides.
  Le menu **Missions** reprend la mise en page du **Planning** d'Euro Coach :
  onglets Bourse / En cours / Historique, 4 tuiles de synthèse, tableau
  cliquable et fiche de l'offre dans une fenêtre avec « Voir sur la carte ».
  L'onglet En cours affiche le journal de mission (départ, chargement, route,
  livraison) et l'historique se filtre par période et statut.
- **Chauffeurs** recrutés comme dans Euro Coach : les candidatures arrivent
  dans le Mail (dossier **Candidatures**), avec expérience, note, compétence et
  salaire journalier. On recrute ou on refuse depuis la fiche ; les profils
  non traités expirent au bout de 45 minutes et de nouveaux arrivent
  régulièrement. Le dossier **Chauffeurs** permet d'affecter un chauffeur à un
  camion (hors véhicule du joueur), de le licencier et de suivre son salaire.
  Le salaire est prélevé chaque jour de jeu ; un chauffeur affecté réalise une
  tournée simulée qui rapporte du fret.
- **Flotte** organisée comme Euro Coach Manager : onglets **Mes véhicules**,
  **Acheter un véhicule** et **Acheter remorque**, interrupteur
  **Camions / Remorques** dans le parc, carrousel avec compteur, grande
  vitrine photo, fiche technique complète (catégorie, marque, pays, classe,
  années, longueur, charge, capacité, batterie/réservoir, consommation,
  autonomie, recharge, puissance, entretien, prix). La boutique
  « Acheter un véhicule » mélange tous les véhicules (hors remorques) dans une
  seule liste, du moins cher au plus cher, avec la même transition fondu/zoom
  que dans Euro Coach Manager. Les remorques restent séparées : elles ont leur
  propre catalogue dans l'onglet « Remorques », affiché directement quand le
  parc est vide. Achat, vente, sélection du véhicule actif et attelage des
  remorques.
- **Mission** : chargement → route → livraison. Le véhicule avance sur la carte
  en fonction de l'heure de jeu, pas image par image.
- **Économie** : prix du fret, carburant, péages, chauffeur, pénalité de retard.
- **Mode réaliste** : 1 heure réelle = 1 heure de jeu, comme Euro Coach
  Manager. Le réglage n'est plus exposé dans les menus.
- **Expéditeurs cohérents** : chaque entreprise ne propose que les familles
  de produits de son secteur (électronique, agroalimentaire, bâtiment, textile,
  luxe, animaux, chimie…). Une société d’électronique ne propose jamais de
  pommes de terre.
- **Sauvegarde locale** automatique toutes les 10 s, avec rattrapage du temps
  écoulé hors ligne (plafonné à 7 jours).
- **Historique** des livraisons et **journal des notifications**.
- **Pièces (B)** : une pièce par livraison, échangeable dans la Boutique
  contre de la trésorerie ou un plein de carburant.
- **Drapeaux** des pays : images PNG locales (149 pays, 55 Ko au total),
  affichées dans la création, la Flotte, le Marché, le Classement et la carte.
- **Flotte fluide** : seules les photos du véhicule affiché et de ses voisins
  sont préchargées ; la nouvelle photo arrive en fondu sans écran vide.

## Structure

```
index.html            coquille de l'interface (header, vues, modales)
game.css              base visuelle reprise d'Euro Coach Manager
truck.css             composants propres au fret
assets/vendor/        Tailwind, Leaflet, Lucide, police Inter (locaux)
assets/vendor/protomaps/  rendu vectoriel protomaps-leaflet
assets/maps/*.pmtiles  packs vectoriels hors ligne des 5 continents + fond mondial
assets/products/      icônes des produits (fournies par le propriétaire)
assets/vehicles/      photos réelles des 66 véhicules
assets/flags/         drapeaux PNG des 149 pays jouables
assets/routes/        graphe routier OSM embarqué (hors ligne)
js/
  app.js              point d'entrée
  store.js            état unique S
  clock.js            horloge de jeu (départ 1er janv. 2026, 06:00)
  data.js             camion, catégories, économie, modes
  data-products.js    catalogue des 197 produits (généré)
  product-images.js   correspondance produit → icône
  shippers.js         entreprises expéditrices et familles de produits
  data-cities.js      villes de France + cities-europe.js
  data-world.js       villes d'Amérique, d'Asie, d'Afrique, d'Océanie et de Russie
  continents.js       continents, limites de carte et listes de villes
  routing.js          graphe routier local, cache, position sur itinéraire
  map.js              carte Leaflet, marqueurs, camion, trajet
  map-vector.js       style et couche vectorielle PMTiles (5 continents)
  map-tiles.js        cache IndexedDB des tuiles OSM (secours)
  missions.js         offres, acceptation, trajet, livraison
  finance.js          trésorerie et coûts
  bank.js             banques, prêts et échéances quotidiennes
  drivers.js          candidatures, embauche, affectation et salaires
  objectives.js       objectifs calculés depuis la progression
  settings.js         réglages généraux (sauvegarde auto, qualité, mails)
  pages.js            Mail, Banque, Statistiques, Objectifs, Compte,
                      Classement, Marché, Paramètres
  persistence.js      sauvegarde / chargement / rattrapage
  start.js            création de l'entreprise (3 étapes, sans véhicule offert)
  ui.js               rendu des écrans et navigation
  feedback.js         toast, notifications, modales
serve.js              serveur statique sans dépendance
```

## Règles et données

- Une seule mission à la fois (un seul camion).
- Les missions partent toujours de la ville où se trouve le camion.
- Après livraison, de nouvelles offres sont générées sur place.
- Prix : `distance × 1,05 €/km × coefficient de poids × coefficient de marchandise`.
- Coûts : carburant (31,5 L/100 km à 1,78 €/L), péages (0,075 €/km),
  chauffeur (0,16 €/km).
- Retard : 2,5 % du prix par heure, plafonné à 60 %.
- L'argent, les stocks et les prix sont des valeurs de prototype : à équilibrer.

## Crédits

- Fond de carte : © OpenStreetMap contributors (ODbL).
- Pack vectoriel : Protomaps (données OpenStreetMap, ODbL).
- Coordonnées des villes hors Europe : GeoNames (cities15000, CC BY 4.0).
- Itinéraires : graphe routier OSM embarqué (aucun serveur) ; OSRM public en secours pour les continents sans graphe.
- Leaflet, Lucide, Tailwind CSS, police Inter.
- Image de chargement : fournie par le propriétaire du projet.
- Icônes des produits : fournies par le propriétaire du projet.
- Toutes les entreprises du jeu sont fictives.
