# Paddock Inc.

Un jeu incrémental de gestion d'écurie de course automobile, dans un univers Grand Prix fictif.

Tu pars en fond de grille avec une voiture lente. Chaque tour bouclé rapporte de l'argent, l'usine produit de la R&D, et la R&D rend la voiture plus rapide. Le but : remonter le plateau, gagner des courses, puis des titres.

## Jouer

Ouvre `index.html` dans un navigateur. Aucune installation n'est nécessaire.

- **Attaquer** (clic ou touche `A`) : fait gagner du terrain, mais use un peu plus les pneus.
- **Passer au stand** (touche `S`) : pneus neufs, au prix de quelques secondes.
- La partie est sauvegardée automatiquement dans le navigateur. L'usine continue de produire de la R&D quand le jeu est fermé (8 h maximum).

Pour tester plus vite, ajoute `?vitesse=10` à l'adresse de la page.

## Boucle de jeu

| Ressource | Comment on l'obtient | À quoi elle sert |
|---|---|---|
| Argent | Chaque tour bouclé, et un prix à l'arrivée selon la position | Recruter à l'usine (mécaniciens, ingénieurs…) et dans l'équipe (sponsors, stand, coach, stratège) |
| R&D | Chaque tour, et en continu grâce à l'usine | Améliorer la voiture : moteur, aérodynamique, châssis, gommes |
| Héritage | Nouvelle réglementation (prestige) | Bonus permanent : +5 % de vitesse et +10 % d'argent et de R&D par point |

- Une saison compte 8 Grands Prix de 5 tours, avec le barème de points 25-18-15-12-10-8-6-4-2-1.
- Les rivaux progressent pendant la saison et encore plus pendant l'intersaison (×1,6).
- Quand ta voiture ne suit plus, adopte une **nouvelle réglementation** : tout repart de zéro, rivaux compris, mais tu gardes ton Héritage.

## Structure

- `index.html`, `style.css` : la page du jeu
- `src/engine.js` : toute la logique du jeu, sans DOM (utilisable dans Node)
- `src/ui.js` : l'affichage, le circuit en SVG, la sauvegarde et la boucle de jeu
- `tools/sim.js` : simulation d'un joueur pour vérifier l'équilibrage

```sh
node tools/sim.js 60 2   # 60 minutes de jeu, 2 clics par seconde
```

Avec un joueur actif (2 clics par seconde), la simulation donne à peu près ceci :
- premiers points vers 4 min ;
- première victoire vers 5 min ;
- premier titre vers 14 min ;
- première nouvelle réglementation vers 40 min.
