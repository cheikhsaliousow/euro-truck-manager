# Classement mondial Euro Truck Manager

Serveur autonome, sans dépendance npm.

## Démarrage local

Depuis le dossier du jeu :

```powershell
node server/leaderboard-server.js
```

Le serveur écoute sur `http://localhost:8787/api/leaderboard`.

Pour le web local, `node serve.js` intègre déjà les routes du classement :
`http://localhost:8080/api/leaderboard`.

## Mise en ligne

Le serveur doit être déployé sur une machine accessible par les joueurs, avec :

- un **disque persistant** pour `server/data/leaderboard.json` ;
- **HTTPS** en production ;
- une sauvegarde régulière du fichier JSON ;
- éventuellement un reverse proxy (Nginx, Caddy…).

Variables utiles :

| Variable | Rôle | Défaut |
| --- | --- | --- |
| `PORT` | Port HTTP | `8787` |
| `LEADERBOARD_FILE` | Fichier de données | `server/data/leaderboard.json` |
| `LEADERBOARD_MAX` | Nombre maximum de joueurs conservés | `5000` |

Sur Render/Railway/VPS, la commande de démarrage est :

```text
node server/leaderboard-server.js
```

Puis, dans le jeu : **Plus → Classement → Serveur du classement**, coller l'adresse
complète, par exemple :

```text
https://classement.mon-domaine.fr/api/leaderboard
```

Enfin, cliquer sur **Participer**. Chaque joueur peut quitter le classement :
son entrée et ses récompenses sont supprimées du serveur.

## Règles

- **3 points par livraison terminée**, cumulés sur la saison.
- Saisons de **15 jours réels**, clôturées automatiquement par le serveur.
- **Les points repartent à zéro** au début de chaque saison.
- Récompenses : top 1–3 camion, top 4–10 pièces, top 11–20 argent.
- Une entrée est liée à un identifiant et un secret de joueur ; le serveur
  vérifie aussi la cohérence distance / temps de jeu et limite les envois.

Les points sont calculés côté serveur à partir des livraisons déclarées. Pour
une protection totalement inviolable, il faudrait des comptes authentifiés et
une validation serveur de toute la partie ; ce serveur reste une protection
raisonnable pour un jeu solo.
