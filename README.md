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

### Téléphone / tablette
Le serveur affiche au démarrage une adresse du type
**http://192.168.x.x:8080** : ouvrez-la sur le téléphone connecté au même
réseau Wi-Fi. Le jeu se joue en **mode paysage** : tournez le téléphone.
Les zones tactiles, les encoches et les barres de navigation sont prises en
compte.

## Ce qui est jouable

- **Europe uniquement** : 422 villes réparties dans 38 pays. La création suit
  le modèle d'Euro Coach : on choisit d'abord le **pays** (grille de drapeaux),
  puis la **ville de base** dans ce pays. La sélection reprend les cartes
  compactes d'Euro Coach : région, recherche et filtres
  **Toutes / Forte demande / Demande modérée**.
  Les îles sans liaison routière (Corse, Malte, Chypre, Crète, Baléares,
  Canaries, Madère) sont exclues du réseau.
- **Fonds photographiques** : bureau pour la création d'entreprise et les
  menus, entrepôt pour la Flotte et le Mail, camion pour le hub Plus.
  Les panneaux restent translucides sur ces photos, comme dans Euro Coach.
- **Carte OpenStreetMap classique** : tuiles raster OSM, routes et libellés
  réels, pastilles de villes, itinéraire bleu et camion. Le camion reprend le
  **badge rond compact d'Euro Coach** : camion de profil, pastille d'état,
  halo animé en route, survol agrandi, info-bulle et popup (mission,
  progression, arrivée estimée). Le popup du camion permet aussi de
  l’**envoyer en maintenance** : la liste des stations avec atelier est triée
  par distance, la plus proche est mise en avant avec la durée et le coût du
  convoyage. Zoom limité (5–7) et
  déplacement borné au continent avec 2° de marge. Trois miroirs de tuiles sont
  essayés automatiquement, la carte se redimensionne quand elle devient visible
  et un bouton **Réessayer** remplace l’écran vide en cas de coupure réseau.
  Les packs PMTiles locaux
  restent dans le projet : la constante `USE_VECTOR_MAP` de `map.js` permet de
  rebasculer sur le rendu vectoriel hors ligne. Attribution :
  © OpenStreetMap contributors (ODbL).
- **Hangar du dépôt** : à la ville de base, une icône **Hangar** remplace les
  camions garés et évite les marqueurs superposés. Un clic affiche tous les
  véhicules et remorques, regroupés entre le dépôt et les autres villes ;
  chaque ligne ouvre directement la fiche du véhicule dans **Flotte**.
- **Itinéraires qui suivent les routes** : OSRM en ligne donne le tracé exact ;
  hors ligne, un graphe routier OSM embarqué (`assets/routes`, 137 villes et
  713 tronçons) prend le relais. Les courbes de secours ne sont plus mises en
  cache : le jeu retente une vraie route à la mission suivante. Un détour
  anormal est remplacé par une courbe de secours.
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
  Quatre catégories de permis (D, C, B, A) et trois énergies : diesel,
  essence, électrique. Les modèles électriques se rechargent en **10 minutes
  maximum** en jeu.
  La partie commence sans véhicule : le premier camion s'achète dans Flotte,
  avec les 24 000 € de capital de départ : le camion le moins cher
  (22 000 €) et 2 000 € de réserve.
  **13 modèles Premium** (9 véhicules et 4 remorques) s'achètent uniquement en
  **pièces** chez le concessionnaire. Leur revente rend des pièces, jamais de
  la trésorerie, pour éviter toute conversion indirecte.
  Chaque véhicule possède une **photo réelle** dans
  `assets/vehicles/`, optimisée en WebP 1280×853 (66 photos, ~6 Mo au total)
  et préchargée à la demande (véhicule affiché et voisins).
- **Marché du fret** : plateforme unique dans **Mail → Marché du fret**.
  **12 contrats du marché ouvert** restent visibles en permanence, même sans
  aucun camion ; ils sont renouvelés à l'expiration et couvrent les différentes
  familles de produits. Toutes les offres de tous les camions s'y ajoutent ;
  le joueur filtre par **pays** (« Tous les pays » par défaut) ou par **type de
  produit** (général, frais, fragile, ADR, animaux, express, hors gabarit…).
  Chaque ligne indique le **type de véhicule demandé**, le **poids** et le
  **volume** ; un clic ouvre le **message du client** avec le trajet, l'échéance
  et le **prix proposé**. **8 offres par camion** sont disponibles en
  permanence, dont un **retour vers un dépôt**. Elles **expirent après 8 à
  14 minutes de jeu** et sont complétées en continu. Le joueur **accepte** (la
  mission démarre) ou **refuse** (l'offre est remplacée). Sans camion, le
  marché reste lisible mais l'acceptation est bloquée avec un message clair.
  Dans la fiche, un **sélecteur de véhicule** propose tous les camions compatibles
  avec la quantité commandée : le joueur peut prendre une **camionnette, un
  fourgon ou un semi-remorque** pour le même contrat, même si son véhicule est
  plus grand que nécessaire. La charge utile et le volume sont vérifiés avant
  l'acceptation ; les véhicules trop petits, déjà en mission ou sans chauffeur
  sont signalés. **197 produits** répartis en 6 catégories, chacun avec sa
  vignette, son poids, son volume, son prix, son délai et sa pénalité. Les
  produits frais restent dans la chaîne du froid, les animaux en bétaillère,
  les liquides en citerne et le vrai vrac (sable, graviers, engrais) en benne.
  Les produits conditionnés, dont les piscines hors-sol, restent dans les
  véhicules fermés. Chaque offre affiche l'**icône
  réelle du produit**. La fiche affiche aussi le **revenu net sur une ligne
  discrète** : montant, marge et détail des coûts au survol.
  Le **Mail** ne contient que les échanges utiles : **Marché du fret**,
  **Candidatures** et **Chauffeurs**, groupés en Clients / Équipe. Les
  événements de partie (achats, prêts, livraisons) restent dans la cloche de
  **notifications** et n'encombrent plus la messagerie.
  Le menu **Missions** sert au suivi : **En cours** (liste des camions en
  mission, journal du camion sélectionné) et **Historique** (filtrable par
  période et statut).
- **Objectifs récompensés** : **57 objectifs** répartis entre Transport,
  Spécialités, International, Flotte, Équipe, Finance et Excellence, à réclamer
  depuis **Plus → Objectifs**. Chaque palier verse de l'**argent**, des
  **pièces** et parfois un **véhicule**. Le grand finale « **Le convoi
  d’exception** » demande **1 000 000 € de chiffre d'affaires** et offre le
  **Stetson King** avec sa remorque **AeroTrail A-EV**. Les bonus sont ajoutés
  directement à la trésorerie, **sans gonfler le chiffre d'affaires ni
  l'impôt**, et ne peuvent être réclamés qu'une fois. Le parcours complet
  représente environ **363 250 € et 323 pièces** : environ 13 000 € et 18 pièces
  sur les premiers paliers, puis 5 000 à 30 000 € pour les objectifs de flotte,
  de spécialité et de bénéfice. Les pièces restent un complément aux publicités
  et aux livraisons.
- **Cinq banques** : **NORDIS**, **HELVIA**, **ATLAS CAPITAL**,
  **MÉRIDIEN & FILS** et **ORBIS**, avec leurs visuels d’agence dédiés.
  Un seul prêt à la fois. La capacité d’emprunt se calcule avec un **socle**
  propre à chaque banque plus **50 % de la valeur d’achat de la flotte**,
  plafonné par l'offre. Chaque banque impose ses conditions : livraisons,
  chiffre d'affaires, valeur de flotte et prêts déjà remboursés.
  Un **apport de 20 %** doit rester disponible en trésorerie. Les taux vont de
  **5 % à 25 % par mois**, avec des durées courtes de **7 à 120 jours**. Un mois
  d’intérêts minimum est facturé, même sur un prêt de 7 jours. La demande se fait
  directement depuis la carte de la banque, sans simulateur séparé.
- **Classement mondial en ligne** : les joueurs gagnent **3 points par livraison
  terminée** et accumulent ces points pendant la saison. Les saisons durent
  **15 jours réels** et **les points de saison repartent à zéro** à chaque
  nouvelle saison. Récompenses de fin de saison : **top 1–3 = camion**
  (Stetson King, Titan, Ranger), **top 4–10 = pièces**, **top 11–20 = argent**.
  La participation est **volontaire** : le joueur colle l'adresse de son serveur
  dans **Plus → Classement**, puis active « Participer ». Sans serveur, un
  classement local reste disponible. Les noms, entreprises, pays et points
  publiés sont visibles par les autres joueurs.
  Le serveur est fourni dans `server/` : `node server/leaderboard-server.js`
  pour un serveur dédié, ou directement `node serve.js` en local
  (`/api/leaderboard`). En production, utilisez un serveur avec disque
  persistant, HTTPS et sauvegarde du fichier `leaderboard.json`.
- **Chauffeurs et ensembles** comme dans Euro Coach : les candidatures
  arrivent dans le Mail (dossier **Candidatures**), avec expérience, note,
  compétence et salaire journalier. **Au moins 6 candidatures** restent
  disponibles en permanence. Le **permis** (A, B, C ou D) est déduit de
  l'expérience et peut être amélioré par la formation :
  **D → C → B → A**.
  - **D** : camionnettes.
  - **C** : fourgons.
  - **B** : bennes et camions frigorifiques.
  - **A** : tracteurs et semi-remorques.
  Les fiches véhicules utilisent directement ces catégories (D, C, B, A),
  et les remorques sont rattachées à la catégorie A du tracteur.
  Le dossier **Chauffeurs** et la page **Exploitation** permettent de confier
  ou retirer le véhicule, de licencier et de suivre le salaire et la disponibilité.
  **Un contrat dure 15 jours maximum** : il est renouvelable depuis la fiche du
  chauffeur. À l’échéance, le chauffeur termine sa mission en cours puis quitte
  l’entreprise ; le camion est libéré.
  L'affectation tient en une fenêtre : on choisit un **véhicule** (tous types
  libres et compatibles) puis, si c'est un tracteur, sa **remorque**. Seules
  les combinaisons valides sont proposées ; on confirme et le chauffeur a
  immédiatement l'accès.
  Le salaire est prélevé chaque jour. **Aucun chauffeur ne part tout seul** :
  le joueur choisit chaque contrat, puis le chauffeur assigné conduit le camion.
  Chaque mission exige un chauffeur assigné ; plusieurs camions peuvent rouler
  en même temps, mais un camion ne peut avoir qu'une seule mission à la fois.
  La fatigue, le moral et la formation influencent la vitesse et les incidents.
- **Flotte** organisée comme Euro Coach Manager : onglets **Mes véhicules**,
  **Acheter un véhicule** et **Acheter remorque**, interrupteur
  **Camions / Remorques** dans le parc, carrousel avec compteur, grande
  vitrine photo, fiche technique complète (catégorie, marque, pays, permis,
  années, longueur, charge, capacité, batterie/réservoir, consommation,
  autonomie, recharge, puissance, entretien, prix). Un **tracteur routier
  sans remorque ne peut pas accepter de fret** : on attelle une remorque
  libre, dans la même ville, depuis sa fiche. Un véhicule confié à un chauffeur
  reste visible et sélectionnable pour la gestion ; c'est le chauffeur qui le
  conduit jusqu'à ce qu'on retire l'assignation depuis la fiche ou la Flotte.
  La boutique
  « Acheter un véhicule » mélange tous les véhicules (hors remorques) dans une
  seule liste, du moins cher au plus cher, avec la même transition fondu/zoom
  et **l'achat ne quitte pas l'onglet d'achat**. Dans la fenêtre d'affectation,
  aucun véhicule n'est présélectionné : on coche un véhicule puis on confirme.
  Le **véhicule actif** est un simple véhicule sélectionné pour la gestion :
  il peut être confié à un chauffeur sans changer la sélection. Tous les
  contrats sont exécutés par les chauffeurs.
  Les remorques restent séparées : elles ont leur
  propre catalogue dans l'onglet « Remorques », affiché directement quand le
  parc est vide. Achat, vente, sélection du véhicule actif et attelage des
  remorques.
- **Mission** : chargement (5 min), route, livraison. Les camions avancent sur la
  carte en fonction de l'heure de jeu, pas image par image.
- **Ferry Manche** : toute mission entre le Royaume-Uni et le continent inclut
  une traversée en ferry, facturée **260 à 480 €** selon la famille du
  véhicule, avec **2 h** ajoutées à l'échéance. Le coût apparaît dans le devis,
  le détail de mission et l'historique.
- **Terminer instantanément** : depuis la fiche ou le détail d'une mission,
  dépensez des **pièces** pour arriver immédiatement. Coût : **1 pièce par
  tranche de 25 km restants**, minimum 1, maximum 100 par trajet. Les frais de
  carburant, péages et chauffeur restent facturés, et la livraison rapporte
  toujours 1 pièce. Sur la carte, cliquez sur un camion en mission : son popup
  propose directement **« Terminer le voyage · X pièces »**.
- **Économie** : prix du fret, carburant, péages, ferry, chauffeur, pénalité de retard.
- **Marché vivant** (sans menu dédié, intégré aux contrats) : indice carburant
  qui évolue chaque jour, demande par pays, événements (récolte, boom
  construction, grève portuaire, pic pharmaceutique, saison des fêtes…), offres
  de **retour vers un dépôt** (+8 %) pour éviter les trajets à vide,
  **négociation en deux rounds**, **prix libre proposé par le joueur**, chance
  affichée en direct, refus possible et **contre-proposition** du client, puis
  **fidélité client** jusqu’à +10 % après plusieurs livraisons.
- **Chauffeurs vivants** : fatigue, moral, incidents de route, repos et
  formation payante. Un chauffeur fatigué roule moins vite et risque davantage
  un retard. La fiche reprend la présentation d’Euro Coach : identité, permis,
  expérience, compétence, salaire, embauche, compatibilité du permis, véhicule
  confié, performances, salaires versés et incidents.
  Le **repos** dure de **1 h à 3 h** selon la fatigue et remet celle-ci à zéro.
  La **formation** dure **2 h**, coûte de 2 500 à 7 000 € selon le grade,
  donne **+5 de conduite** et fait monter le permis d’un grade. La conduite
  augmente la vitesse réelle et réduit les incidents.
- **Marchandises et véhicules adaptés** : chaque produit est filtré selon le
  véhicule réellement attelé. **La benne est réservée au vrai vrac** : sable,
  graviers et engrais en vrac. Le frais et le surgelé exigent un
  **frigorifique** ; les animaux une **bétaillère** ; les liquides en vrac une
  **citerne**. Les produits **conditionnés** — briques, tuiles, sacs de ciment,
  sanitaires, planches, piscines hors-sol, fenêtres, machines-outils… — voyagent
  dans une camionnette, un fourgon ou une semi-remorque selon leur poids et leur
  volume, jamais en benne. Les offres incompatibles sont retirées
  automatiquement après un changement de remorque ou de véhicule.
  Règles contrôlées par `node --test tests/cargo.test.mjs`.
- **Carburant façon Euro Coach** : le ravitaillement est **automatique**,
  les chauffeurs s’en occupent seuls. Si le niveau est insuffisant pour la
  mission avec une réserve de 5 %, le camion fait le plein en ville avant
  le départ. Si la distance dépasse l’autonomie, un ou plusieurs arrêts
  automatiques sont planifiés aux stations accessibles sur la route, avec
  un détour élargi à 40 km pour ne jamais tomber en panne. La durée de
  pompe est de 8 à 20 min selon les litres, au prix de la station. La
  consommation est déduite progressivement ; il n’y a plus de plein gratuit
  automatique à l’arrivée. Un chauffeur à l’arrêt refait aussi le plein
  seul dès que le réservoir passe sous 35 %. En dernier recours, si aucune
  station n’est accessible, une **assistance routière** ravitaille le
  camion au prix majoré pour que la mission ne reste jamais bloquée.
- **Arrêts en cours de mission** : les **réparations restent manuelles**.
  Un garage situé devant le camion, à moins de **20 km de l’itinéraire**,
  peut être programmé depuis l’écran **Missions**. Le camion continue
  sa route jusqu’au point d’arrêt, rejoint le garage (détour si nécessaire),
  est révisé, puis **quitte le site et rejoint le point de route le plus
  proche devant lui**, pour reprendre au plus court vers la destination. Il
  ne revient jamais au point d’arrêt et sa progression ne recule pas. Les
  stations ne sont plus programmables à la main : le chauffeur gère le
  carburant tout seul. Les arrêts sont contrôlés par
  `node --test tests/mission-stops.test.mjs` (500 simulations aléatoires).
- **Stations et garages sur la carte** : le réseau est sélectionné pour être
  dense sans surcharge. Les stations sont espacées d'environ **150 km** et
  les garages d'environ **210 km**, avec les capitales, le siège et les
  agences toujours inclus. Les **106 icônes de villes équipées restent
  visibles à tous les niveaux de zoom**, avec une icône par ville qui regroupe
  la station et son **atelier intégré** ; un petit badge d’atelier signale les
  villes équipées d’un garage. Le popup s’ouvre sur la station, et l’onglet
  **Atelier intégré** donne accès à la révision sans empiler deux fiches
  complètes.
  Les marques partenaires couvrent cinq réseaux par type :
  **National Fuel**, **NordEst Stations**, **SudOuest Énergie**,
  **Alpine Diesel** et **Europa Petrol** pour les stations ; **Ateliers Nova**,
  **Centre Technique Gallia**, **Hexa Maintenance**, **Atelier Boréal** et
  **MécanoRoute** pour les garages. Chaque marque garde sa couleur, son icône,
  son nom et **son propre visuel** dans le popup, avec la même organisation
  que les cartes partenaires d’Euro Coach.
  Les stations indiquent leur prix et le ravitaillement automatique.
  L’onglet **Atelier intégré** permet de réviser un camion déjà sur place.
  Pour envoyer un camion vers une autre station avec atelier, cliquez sur son
  icône sur la carte : la liste est triée par distance. Le menu **Flotte**
  affiche l’entretien mais ne lance plus la révision des camions ; les
  remorques, sans icône sur la carte, restent révisables depuis Flotte. Le
  convoyage coûte du carburant et du temps de jeu. Les dépôts et agences
  restent aussi des ateliers.
- **Guide intégré** : le menu **Plus → Guide** explique la boucle de jeu, les
  règles des chauffeurs, les retours à vide, la négociation, la fatigue, les
  stations et garages, et la progression des licences.
- **Horloge réaliste fixe** : 1 heure réelle = 1 heure de jeu, comme Euro
  Coach Manager. Aucun mode accéléré, aucun réglage de vitesse.
- **Expéditeurs cohérents et renouvelés** : à chaque partie, les **71
  entreprises** reçoivent des noms générés à partir de leur secteur, uniques
  dans la partie et stables jusqu’à la fin. Le catalogue compte
  **71 entreprises** réparties en **44 secteurs** (primeur, laiterie,
  boucherie, marée, pharmacie, brasserie, BTP, menuiserie, électronique,
  mobilier, élevage, chimie, luxe…) et **197 produits** en **18 familles**.
  Trois niveaux filtrent les contrats : la famille du produit, le secteur de
  l'entreprise, puis des listes `only` / `exclude` pour les spécialités (une
  fromagerie ne prend que fromage, beurre et crème ; une marée uniquement
  poisson et coquillages). Une **pharmacie** n'expédie que des produits de
  santé et d'hygiène — jamais de bananes ; une **brasserie** ne prend que de
  la bière ; un **granulat** que du vrac de construction. Chaque produit
  reste proposé par **au moins deux entreprises**, et les spécialistes sont
  tirés plus souvent. Le secteur s'affiche sous le nom de l'expéditeur dans
  le mail et la fiche de mission. Le catalogue est contrôlé par
  `node --test tests/shippers.test.mjs`.
- **Réseau et progression internationale** : au départ, seuls les contrats
  du pays de base sont proposés. Le menu **Plus → Réseau** montre la
  réputation, les livraisons, les agences et les **5 zones de transport** :
  national, voisinage ouest, Europe centrale/nordique, Balkans/Est, puis
  Russie/Turquie. Les 38 pays sont couverts. Les zones s'ouvrent **dans
  l'ordre**, avec un mélange de **réputation**, **livraisons**, **agences
  hors dépôt** et **frais de dossier** :

  | Zone | Réputation | Livraisons | Agences | Coût |
  |---|---:|---:|---:|---:|
  | National | 0 | 0 | dépôt | 0 € |
  | Voisinage ouest | 55 | 12 | — | 25 000 € |
  | Europe centrale | 70 | 35 | 1 hors dépôt | 60 000 € |
  | Balkans / Est | 82 | 70 | 2 dont 1 en centrale | 120 000 € |
  | Russie / Turquie | 90 | 110 | 3 dont 1 à l'Est | 250 000 € |

  La **réputation** démarre à **0** et **gagne +3 points à chaque livraison
  terminée**, jusqu’à 100. Une **jauge ronde** dans la barre principale affiche
  en permanence le score et sa couleur ; un clic ouvre le détail. Les contrats
  internationaux paient **+5 à +24 %** selon la zone, les agences
  **+8 %** au départ de leur ville (+2 % pour le dépôt principal), et la
  réputation ajoute jusqu'à +6 %. Une **agence** ne s'ouvre que dans la
  ville où se trouve le camion, dans un pays déjà autorisé. Les tests
  couvrent les 38 pays, les 5 zones, les seuils, les agences et les
  anciennes sauvegardes : `node --test tests/network.test.mjs`.
- **Sauvegarde locale** automatique toutes les 10 s, avec rattrapage du temps
  écoulé hors ligne (plafonné à 7 jours).
- **Protection anti-triche locale** : chaque sauvegarde est **signée** et une
  **copie de secours** est conservée. Une sauvegarde modifiée à la main est
  refusée ou restaurée depuis la copie saine. En cours de partie, un **chien de
  garde** vérifie chaque variation de trésorerie et de pièces ; une valeur
  injectée directement est annulée et signalée. Les joueurs honnêtes ne voient
  aucune différence. Cette protection bloque les modifications occasionnelles
  du stockage local ; une sécurité totalement inviolable nécessiterait un
  serveur de validation.
- **Progression hors ligne** : quand le joueur ferme le jeu, les camions
  continuent leurs missions. Les arrivées, livraisons, pleins, arrêts,
  convoyages, révisions et systèmes quotidiens sont simulés par tranches de
  15 minutes. Au retour, un résumé indique la durée écoulée, les livraisons
  terminées, le net et les pièces gagnées.
- **Historique** des livraisons et **journal des notifications**.
- **Packs Flotte** : quatre offres premium dans la Boutique, en **achat
  répétable**. Chaque achat ajoute à nouveau tous les véhicules du pack.
  Le **Pack Flotte Urbaine** propose **9 utilitaires** pour **5,99 €**
  (camionnettes et fourgons pour les tournées).
  Le **Pack Flotte Essentiel** propose **8 véhicules** pour **11,99 €**
  (camionnette électrique, fourgon, tracteur électrique, benne, bétaillère,
  citerne, remorque frigorifique électrique et camion frigorifique).
  Le **Pack Flotte Chantier & Froid** propose **7 véhicules** pour **12,99 €**
  (3 bennes et 4 camions frigorifiques).
  Le **Pack Flotte Premium** propose **10 véhicules** pour **13,49 €**.
  Chaque pack a son visuel dédié, ajoute les véhicules au dépôt et ne
  inclut pas les chauffeurs. La validation de paiement App Store /
  Google Play / Stripe reste à brancher avant publication.
- **Boutique en 5 onglets** : **Packs Flotte**, **Trésorerie**, **Pièces**,
  **Bundles** et **Offres ultimes**.
  - **Trésorerie** : 7 offres, base **50 000 € pour 1 €**, avec bonus de volume.
  - **Pièces** : 10 offres. Les pièces servent à **terminer un trajet
    instantanément** — **1 pièce par tranche de 25 km restants**, minimum 1,
    maximum 100 par trajet — et à acheter les **modèles Premium** du
    concessionnaire.
  - **Récompenses pub** : **5 publicités rewarded de 15 secondes par jour**,
    avec **2 / 3 / 4 / 5 / 6 pièces** (20 pièces maximum par jour). Le format
    rewarded est choisi pour son bon rendement publicitaire et son caractère
    optionnel, moins intrusif qu’un interstitiel ou une bannière. En production,
    la durée exacte sera imposée par la régie (souvent 15 à 30 s) et le jeu
    attendra le callback de récompense du SDK. Le compteur repart à zéro chaque
    jour de jeu. Aucun réseau publicitaire réel n’est branché.
  - **Bundles** : 10 offres trésorerie + pièces.
  - **Offres ultimes** : 5 offres pack Flotte + trésorerie + pièces, en achat
    répétable. Chaque carte affiche le **nombre exact de véhicules** reçus.
  - Les quatre packs Flotte restent les meilleurs rapports valeur/prix hors
    offres ultimes. Le paiement réel App Store / Google Play / Stripe reste à
    brancher avant publication.
- **Drapeaux** des pays : images PNG locales (149 pays, 55 Ko au total),
  affichées dans la création, la Flotte, le Classement et la carte.
- **Flotte fluide** : seules les photos du véhicule affiché et de ses voisins
  sont préchargées ; la nouvelle photo arrive en fondu sans écran vide.
- **Contrats instantanés** : les icônes produits sont servies en **WebP
  160 px** (moins de 1 Mo pour les 198 visuels, contre 31 Mo en PNG),
  préchargées pour les demandes visibles et mises en cache par le serveur.

## Structure

```
index.html            coquille de l'interface (header, vues, modales)
game.css              base visuelle reprise d'Euro Coach Manager
truck.css             composants propres au fret
assets/vendor/        Tailwind, Leaflet, Lucide, police Inter (locaux)
assets/vendor/protomaps/  rendu vectoriel protomaps-leaflet
assets/maps/*.pmtiles  packs vectoriels hors ligne des 5 continents + fond mondial
assets/products/      icônes des produits (originales PNG + vignettes WebP 160 px)
assets/vehicles/      photos réelles des 66 véhicules
assets/sites/         visuels des marques de stations et de garages
assets/packs/         visuels des packs Flotte Urbaine, Essentiel, Chantier & Froid et Premium
assets/flags/         drapeaux PNG des 149 pays jouables
assets/routes/        graphe routier OSM embarqué (hors ligne)
js/
  app.js              point d'entrée
  store.js            état unique S
  clock.js            horloge de jeu (départ 1er janv. 2026, 06:00)
  data.js             camion, catégories, économie
  data-products.js    catalogue des 197 produits (généré)
  product-images.js   correspondance produit → icône
  network.js          zones, réputation, autorisations et agences
  market.js           carburant, demande par pays et événements
  clients.js          fidélité des expéditeurs
  cargo-rules.js      compatibilité produits ↔ véhicules
  sites.js            stations-service et garages générés
  shippers.js         entreprises, secteurs, familles et contrôle du catalogue
  data-cities.js      villes de France + cities-europe.js
  data-world.js       villes d'Amérique, d'Asie, d'Afrique, d'Océanie et de Russie
  continents.js       continents, limites de carte et listes de villes
  routing.js          graphe routier local, cache, position sur itinéraire
  map.js              carte Leaflet, marqueurs, camion, trajet
  map-vector.js       style et couche vectorielle PMTiles (5 continents)
  map-tiles.js        cache IndexedDB des tuiles OSM (secours)
  missions.js         offres, acceptation, trajet, livraison
  mission-stops.js    arrêts en route, détours et réinsertion plus loin
  finance.js          trésorerie et coûts
  ferry.js            traversée de la Manche et tarifs
  ad-rewards.js       récompenses publicitaires quotidiennes
  coin-prices.js      prix et revente des véhicules premium en pièces
  bank.js             banques, prêts et échéances quotidiennes
  drivers.js          candidatures, embauche, affectation et salaires
  objectives.js       objectifs calculés depuis la progression
  career.js           compteurs durables (spécialités, ponctualité, prêts)
  settings.js         réglages généraux (sauvegarde auto, qualité, mails)
  pages.js            Mail, Banque, Statistiques, Objectifs, Compte,
                      Classement, Réseau, Guide, Paramètres
  persistence.js      sauvegarde / chargement / rattrapage
  save-integrity.js   signature et vérification des sauvegardes
  anti-cheat.js       chien de garde trésorerie, pièces et bornes
  online-ranking.js   envoi des points et récupération du classement
  server/             serveur de classement mondial et validation
  offline.js          progression des camions pendant l'absence
  start.js            création de l'entreprise (3 étapes, sans véhicule offert)
  ui.js               rendu des écrans et navigation
  feedback.js         toast, notifications, modales
serve.js              serveur statique sans dépendance
tests/
  economy.test.mjs    marché, événements et fidélité client (node --test)
  network.test.mjs    zones, 38 pays, réputation et agences (node --test)
  shippers.test.mjs   cohérence produits ↔ entreprises (node --test)
  cargo.test.mjs      compatibilité produits ↔ véhicules (node --test)
  mission-stops.test.mjs  arrêts en route et reprise sans recul (node --test)
  routing-nearest.test.mjs  recherche accélérée du point de route le plus proche (node --test)
  sites.test.mjs      stations, garages et noms d’entreprises (node --test)
  tax.test.mjs        barème progressif de l’impôt sur le revenu (node --test)
  trip-cost.test.mjs  coût en pièces pour terminer un trajet (node --test)
  coin-prices.test.mjs  véhicules premium en pièces et revente (node --test)
  ferry.test.mjs      traversée de la Manche et coût du ferry (node --test)
  ad-rewards.test.mjs récompenses pub quotidiennes (node --test)
  balance.test.mjs    capital de départ et premier camion (node --test)
```

## Règles et données

- Une seule mission à la fois par camion, mais plusieurs camions avec chauffeurs
  peuvent rouler en parallèle. Chaque contrat exige un chauffeur assigné.
- Les missions partent toujours de la ville où se trouve le camion.
- Après livraison, de nouvelles offres sont générées sur place.
- Prix : `distance × 1,20 €/km × coefficient de poids × coefficient de marché`
  `+ forfait fixe par mission` (chargement, mise à quai, immobilisation),
  modulé par la demande du pays, les événements et la fidélité du client.
  Les trajets longs ne sont plus pénalisés et l’effet des marchandises à très
  forte valeur est plafonné pour éviter les tarifs extrêmes.
- **Impôt sur le revenu** : tous les **30 jours de jeu**, sur le bénéfice réel
  de la période (revenus encaissés moins coûts payés). Barème progressif :
  **0 % jusqu’à 5 000 €**, **10 % jusqu’à 20 000 €**, **20 % jusqu’à
  50 000 €**, puis **30 %**. Prélèvement automatique, montant estimé visible
  dans **Statistiques**.
- Coûts : carburant (31,5 L/100 km à 1,78 €/L), péages (0,075 €/km),
  chauffeur (0,16 €/km), ferry Manche (260 à 480 € + 2 h selon le véhicule).
- Retard : 2,5 % du prix par heure, plafonné à 60 %.
- L'argent, les stocks et les prix sont des valeurs de prototype : à équilibrer.

## Crédits

- Fond de carte : © OpenStreetMap contributors (ODbL).
- Pack vectoriel : Protomaps (données OpenStreetMap, ODbL).
- Coordonnées des villes hors Europe : GeoNames (cities15000, CC BY 4.0).
- Itinéraires : graphe routier OSM embarqué (aucun serveur) ; OSRM public en secours pour les continents sans graphe.
- Leaflet, Lucide, Tailwind CSS, police Inter.
- Image de chargement : fournie par le propriétaire du projet.
- Visuels des stations et garages (`assets/sites/station-*.jpg` et
  `garage-*.jpg`) : photos fournies par le propriétaire du projet, une par
  marque partenaire.
- Visuels des packs Flotte (`assets/packs/*.png`) : rendus fournis par
  le propriétaire du projet, un par véhicule des packs.
- Visuels de secours (`assets/sites/station.webp` et `garage.webp`) : fonds
  `bg-planification.webp` et `bg-flotte.webp` fournis avec Euro Coach.
- Icônes des produits : fournies par le propriétaire du projet.
- Toutes les entreprises du jeu sont fictives.
