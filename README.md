# Paddock Inc.

Un jeu incrémental de gestion d'écurie de course automobile, dans un univers Grand Prix fictif.

Tu pars en fond de grille avec une voiture lente. Chaque tour bouclé rapporte de l'argent et de la R&D, l'usine produit de la R&D en continu, et la R&D rend la voiture plus rapide. Le but : remonter le plateau, gagner des courses, puis des titres.

## Jouer

Ouvre `index.html` dans un navigateur. Aucune installation n'est nécessaire.

| Touche | Action |
|---|---|
| `A` | Attaquer : fait gagner du terrain, mais use un peu plus les pneus |
| `S` | Passer au stand : pneus neufs de la gomme choisie, au prix de quelques secondes |
| `1` à `4` | Choisir la gomme du prochain arrêt : tendre, medium, dur, pluie |

- La partie est sauvegardée automatiquement dans le navigateur. Le bouton Options permet d'exporter ou d'importer un code de sauvegarde.
- L'usine continue de produire de la R&D quand le jeu est fermé (8 h maximum).
- Les sons sont coupés par défaut (bouton en haut à droite).
- Pour tester plus vite, ajoute `?vitesse=10` à l'adresse de la page.

## Boucle de jeu

| Ressource | Comment on l'obtient | À quoi elle sert |
|---|---|---|
| Argent | Chaque tour bouclé, et un prix à l'arrivée selon la position | Recruter à l'usine et dans l'équipe (sponsors, stand, coach, stratège) |
| R&D | Chaque tour, et en continu grâce à l'usine | Améliorer la voiture : moteur, aéro, châssis, gommes, fiabilité, puis hybride et effet de sol |
| Héritage | Nouvelle réglementation (prestige) | Bonus permanent (+5 % de vitesse, +10 % d'argent et de R&D par point) et boutique d'améliorations permanentes |

**En course**
- 4 gommes : tendre (rapide, fragile), medium, dur (lent, durable) et pluie.
- La météo est annoncée avant le départ. Sous la pluie, seuls les pneus Pluie tiennent la route.
- Des pannes peuvent immobiliser la voiture quelques secondes. La fiabilité réduit ce risque.
- Le stratège (à recruter) gère les arrêts au stand et les changements de météo.

**Saisons et prestige**
- Une saison compte 8 Grands Prix de 5 tours, avec le barème de points 25-18-15-12-10-8-6-4-2-1.
- Les rivaux progressent pendant la saison et encore plus pendant l'intersaison (×1,6).
- Quand ta voiture ne suit plus, adopte une **nouvelle réglementation** : tout repart de zéro, rivaux compris, mais tu gardes ton Héritage.
- La boutique d'Héritage propose notamment un budget de départ, des multiplicateurs, le stratège dès le début de chaque ère et l'achat automatique des pièces et du personnel.
- De nouvelles pièces et un nouveau personnel se débloquent aux ères 2 et 3.

**Succès** : 21 objectifs, chacun donne +4 % d'argent et de R&D, pour toujours.

## Structure

- `index.html`, `style.css` : la page du jeu
- `src/engine.js` : toute la logique du jeu, sans DOM (utilisable dans Node)
- `src/ui.js` : l'affichage, le circuit en SVG, les sons, la sauvegarde et la boucle de jeu
- `tools/sim.js` : simulation d'un joueur pour vérifier l'équilibrage

```sh
node tools/sim.js 120 2         # 120 minutes de jeu, 2 clics par seconde
node tools/sim.js 40 2 soft     # même chose avec des pneus tendres
```

Avec un joueur actif (2 clics par seconde), la simulation donne à peu près ceci :
- premiers points vers 4 min 30 ;
- première victoire vers 6 min ;
- premier titre vers 15 min ;
- première nouvelle réglementation vers 45 min, puis des ères de 16 à 27 min.
