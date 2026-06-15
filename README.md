# ♞ Échecs — PWA deux joueurs

Jeu d'échecs **deux joueurs en local** (hot-seat, même appareil), **bilingue FR/EN**,
**installable** et jouable **hors-ligne**. 100 % côté client (HTML / CSS / JavaScript),
**zéro dépendance**, aucun serveur requis pour jouer.

> Two-player offline (hot-seat) chess. Bilingual FR/EN, installable PWA, no dependencies.

---

## ✨ Fonctionnalités

- **Règles complètes** : déplacements, **roque**, **prise en passant**, **promotion**,
  détection d'**échec / échec et mat / pat**, nulles (règle des 50 coups, matériel
  insuffisant, triple répétition).
- **Notation algébrique** (SAN) avec liste des coups.
- **Pièces prises** + indicateur d'avantage matériel.
- **Pendule** configurable : 15 / 10 / 5 / 2 min (décompte du seul joueur au trait).
- Annuler, retourner le plateau, **rotation auto**, proposer nulle, abandonner.
- **Sons** (WebAudio, sans fichier), aide aux coups, coordonnées — tout activable.
- **Langue FR / EN** mémorisée d'une session à l'autre.
- **PWA** : installable sur l'écran d'accueil, fonctionne sans connexion.

## ▶️ Lancer en local

Avec XAMPP / Apache (le dossier est dans `htdocs`) :

```
http://localhost/chess/
```

Ou avec n'importe quel serveur statique, par exemple le serveur PHP intégré :

```bash
php -S 127.0.0.1:8768 -t .
```

## 🗂️ Structure

```
chess/
├── index.html            # page + métadonnées PWA
├── manifest.json         # manifeste PWA
├── service-worker.js     # cache hors-ligne (app shell)
├── css/
│   └── style.css         # thème sombre, échiquier responsive
├── js/
│   ├── engine.js         # moteur de règles (pur, sans DOM)
│   ├── i18n.js           # traductions FR / EN
│   ├── ui.js             # rendu plateau + déroulé de la partie
│   └── app.js            # init, réglages, langue, PWA
└── icons/                # icônes (SVG + PNG 192/512/maskable)
```

## 🧱 Stack

Vanilla JS (3 modules + bootstrap), CSS « maison » (variables, container queries),
manifest + service worker. Aucune librairie, aucun build.

## 🧑‍💻 Développement

Le moteur (`js/engine.js`) est **pur** (sans DOM) et se teste directement dans la console
du navigateur ; l'état du jeu est **immuable** (`Engine.makeMove` renvoie un nouvel état).

> ⚠️ Après toute modification d'un fichier de l'app, **incrémenter la version du cache**
> dans `service-worker.js` (`CACHE = 'chess-vN'`), sinon les visiteurs conservent l'ancienne
> version en cache.

## 📄 Licence

Projet personnel.
