# Projet de jeu — Document de référence

> **Statut :** brouillon de travail (v0.1)
> **Type de projet :** fun / portfolio, commercialisable mais sans monétisation prévue
> **Genre :** jeu de plateau 2D au tour par tour, hybride *Tron (Light Cycles)* + *Bomberman*
> **Plateformes cibles :** Android, iOS, Windows, macOS, Web

Ce document sert de spécification unique pour le développement (notamment via Claude Code). Il regroupe : la vision, les règles complètes, la matrice d'interaction des items, l'architecture technique, le modèle de données, et le découpage en phases. Chaque phase se termine par un récapitulatif et un plan de test détaillé.

---

## 1. Vision et boucle de jeu

Le jeu oppose **2 à 4 joueurs** sur une **grille carrée**. Chaque joueur démarre dans un coin. À chaque déplacement, le joueur laisse un **mur (traînée)** derrière lui, à la manière des motos de *Tron*. On ne tue jamais l'adversaire avec son personnage : on le tue avec des **effets** (bombe, volcan, etc.).

Un joueur est **éliminé** s'il :
- est **touché** par un effet offensif (bombe, mega bombe, bombe téléguidée, volcan…), y compris le sien ;
- ne peut **plus se déplacer** au début de son tour (entièrement encerclé).

La partie se joue en **3 manches**. À chaque manche, l'ordre de départ tourne (compensation de l'avantage du premier joueur).

### Tension centrale
- Bouger beaucoup (jusqu'à 5 cases) couvre du terrain mais **remplit le plateau plus vite**, donc se rapproche de l'auto-enfermement.
- Chaque tour n'offre qu'**une seule action** après le déplacement : attaquer (bombe / item) **ou** se défendre (mur) **ou** rien. Cet arbitrage est le cœur tactique du jeu.

---

## 2. Règles détaillées

### 2.1 Plateau
- Grille carrée. Taille selon le mode (voir §3).
- 4 joueurs maximum, placés dans les coins.
- Deux types de contenu de case : **vide**, **mur**. Un mur bloque les déplacements. Tous les murs bloquent le déplacement ; seul le **mur-item** bloque aussi les bombes (voir §2.4).

### 2.2 Déroulement d'un tour (résolution séquentielle)

Pour chaque joueur, dans l'ordre :

1. **Déplacement** : le joueur se déplace de **1 à 5 cases** (orthogonales, 4 directions). Chaque case quittée devient un **mur (traînée)**. S'il ne peut pas effectuer **au moins 1 déplacement**, il est **éliminé**.
2. **Action** (*optionnelle*) — au choix, **une seule** parmi :
   - poser une **bombe de base** (illimitée) ;
   - poser un **mur** (illimité) ;
   - utiliser un **item à usage unique** (volcan, téléporteur, mega bombe, bombe téléguidée…) ;
   - **déplacer** une bombe téléguidée déjà active ;
   - **passer** (ne rien faire).

Une fois que **tous** les joueurs ont joué les étapes 1 et 2 :

3. **Phase de cycle** : les effets différés progressent (le volcan grandit, etc.). **Seule cette phase peut produire une égalité** : si un volcan élimine les deux/les derniers joueurs survivants dans le même cycle, la manche est nulle.

> **Note de conception :** l'action étant unique, défendre (mur) et attaquer (bombe) se disputent le même tour. C'est volontaire.

### 2.3 Conditions de fin de manche
- La manche se termine quand il **reste 1 survivant ou 0**.
- **1 survivant** → il remporte la manche.
- **0 survivant** (égalité par volcan) → manche nulle.
- Un joueur peut **abandonner** à tout moment (= élimination volontaire immédiate).

### 2.4 Bombe de base et Mur (illimités, dispo dès le mode simple)
- **Bombe de base** : tirée dans une des 4 directions. Crée un « mur » de **5 cases** en ligne droite. **Traverse tout** (traînées, murs-traînée, joueurs) **sauf le mur-item**, où elle s'arrête. **Tue** tout joueur sur sa trajectoire (y compris le lanceur). Les cases résultantes deviennent des murs (bloquent les déplacements ultérieurs).
- **Mur (item illimité)** : crée un mur de **3 cases perpendiculaire** au joueur. **Bloque les déplacements ET les bombes** (base et mega). C'est le seul élément qui arrête une bombe.

### 2.5 Multijoueur à 3-4 joueurs
- Chacun pour soi (pas d'équipes pour l'instant).
- Score par manche selon l'**ordre d'élimination** : le dernier survivant marque le plus de points.
  - 4 joueurs : 3 / 2 / 1 / 0 pts (1er éliminé = 0).
  - 3 joueurs : 2 / 1 / 0 pts.
  - 2 joueurs : 1 / 0 pt (manche nulle = 0 partout, ou 0,5 / 0,5 — *à confirmer*).
- Cumul sur 3 manches ; l'ordre de départ tourne à chaque manche.

---

## 3. Modes de jeu

### 3.1 Mode simple (par défaut)
- Seul mode disponible tant qu'**aucune partie** n'a été jouée.
- Grille **15×15**.
- Actions offensives/défensives : **bombe de base** et **mur** uniquement (tous deux illimités).

### 3.2 Mode avancé (débloqué après 1 partie jouée)
- Même déroulement que le mode simple.
- En plus de la bombe et du mur (toujours illimités), chaque joueur dispose d'**items à usage unique** (1 fois chacun par partie).
- **Avant la partie**, chaque joueur choisit un **nombre défini d'items** parmi ceux qu'il a **débloqués**. Les choix sont **secrets** (les adversaires ne connaissent pas les items sélectionnés).
- **Taille de grille adaptée au nombre de joueurs** (valeurs par défaut, à équilibrer) :
  - 2 joueurs : 15×15
  - 3 joueurs : ~19×19
  - 4 joueurs : ~21×21

### 3.3 Mode amical (paramétrable)
Rejoignable via **système d'amis en jeu** ou **code de partie**. Tout est configurable :
- nombre maximum d'items par joueur ;
- liste d'items autorisés (**y compris les non débloqués**) ;
- taille de la carte ;
- nombre de pas maximum par déplacement ;
- (extensible : nombre de manches, etc.).

---

## 4. Système de progression (déblocage d'items)

- On débloque un **palier d'items** toutes les **X parties terminées** (victoire **ou** défaite — pas de punition pour les débutants).
- **Ordre de déblocage fixe** (raffinable plus tard via des défis).
- Le mode amical ignore les déblocages (tout est accessible).

> *À calibrer : valeur de X et ordre exact des paliers.*

---

## 5. Liste des items (non exhaustive — à développer)

Tous les items peuvent **tuer leur propre lanceur**. Tous les items à usage unique sont **utilisables 1 fois par partie**.

| Item | Type | Effet | Détails / valeurs par défaut |
|---|---|---|---|
| **Bombe de base** | Illimité | Ligne de 5 cases dans 1 direction, tue sur trajectoire, devient des murs | Traverse tout sauf mur-item |
| **Mur** | Illimité | 3 cases perpendiculaires au joueur | Seul élément qui **bloque les bombes** |
| **Volcan** | Usage unique | Bloc posé à côté du joueur qui **grandit dans toutes les directions** pendant **5 cycles**, tue ce qu'il touche, **détruit les murs** | Croissance gérée en phase de cycle (§2.2.3) ; **seule source d'égalité** |
| **Téléporteur** | Usage unique | Posé sur un **bord**, téléporte **immédiatement** le joueur à l'**exact opposé** | Si la case d'arrivée est occupée/murée → **case libre la plus proche** (recherche vers l'intérieur) |
| **Mega bombe** | Usage unique | Zone **3×8** dans la direction visée (8 de long, 3 de large) | Mêmes règles que la bombe : traverse tout **sauf mur-item** |
| **Bombe téléguidée** | Usage unique | Tirée dans une direction, crée une bombe **déplaçable à chaque tour pendant 3 tours** ; chaque déplacement crée un mur (comme le joueur) ; **explose automatiquement** après 3 tours | Déplacer la bombe = l'action du tour (§2.2.2) |

### Détails d'interaction à figer (matrice)
- **Volcan vs murs** : détruit les murs en grandissant.
- **Volcan vs lanceur** : peut le tuer (rester à côté est risqué).
- **Téléporteur vs occupation** : recherche de case libre la plus proche.
- **Bombe (toutes) vs mur-item** : arrêt net au premier mur-item.
- **Bombe téléguidée** : peut-elle être détruite par une autre bombe / un volcan ? *(à trancher — proposition : oui, elle est détruite et n'explose pas)*.
- **Mega bombe vs mur-item** : s'arrête comme la bombe simple.

> Cette matrice devra être **exhaustive** (chaque item × chaque élément) avant l'implémentation du mode avancé. Elle est la principale source de bugs et de déséquilibres.

---

## 6. Décisions ouvertes / à confirmer

1. **Action optionnelle** : confirmé par défaut « on peut passer » (à valider).
2. **Égalité 1v1 en points** : manche nulle = 0/0 ou 0,5/0,5 ?
3. **Bombe téléguidée détruite** par un autre effet : oui/non ?
4. **Valeur de X** (parties par palier) et **ordre des paliers**.
5. **Tailles de grille exactes** en 3 et 4 joueurs (19×19 / 21×21 proposés).
6. **IA** : niveau visé pour le mode hors-ligne (basique heuristique vs plus avancée).

---

## 7. Architecture technique

### 7.1 Principe directeur : un **moteur de règles partagé**
Le jeu est **en ligne uniquement** (sauf IA en local), avec **autorité serveur** (anti-triche, indispensable car la progression et le classement reposent sur les résultats) et **information cachée** (items secrets).

→ Un **unique moteur de jeu en TypeScript**, packagé comme module indépendant, exécuté à deux endroits :
- **Côté client** pour le mode IA / hors-ligne (le client a toute l'information, aucun risque de triche).
- **Côté serveur** comme **autorité** pour le online : il résout les tours, applique les règles, et ne renvoie à chaque client **que ce qu'il a le droit de voir**.

Avantages : règles écrites **une seule fois**, jamais de divergence client/serveur, feedback immédiat côté UI tout en gardant la validation serveur.

### 7.2 Stack validée

| Couche | Technologie |
|---|---|
| Moteur de règles | **TypeScript** (package partagé, sans dépendance UI/réseau) |
| Front-end | **Vue 3** + rendu grille en **Canvas** (option PixiJS si besoin d'animations riches) |
| Temps réel | **Socket.io** (client + serveur) |
| Backend | **Node.js + Socket.io** |
| Base de données | **PostgreSQL** |
| Auth | **JWT** (login / comptes en ligne) |
| Packaging mobile | **Capacitor** (Android / iOS) |
| Packaging desktop | **Tauri** (Windows / macOS) |
| Web | sortie directe du build Vue |

### 7.3 Responsabilités du serveur
- Comptes & authentification (JWT).
- Matchmaking + salons de partie (online).
- **Système d'amis** et **codes de partie** (mode amical).
- **Résolution autoritaire** des tours via le moteur partagé.
- Gestion de l'**information cachée** (ne jamais divulguer les items adverses).
- Persistance : parties jouées, items débloqués, stats, classement.

### 7.4 Organisation du code (monorepo recommandé)
```
/packages
  /engine      → moteur de règles TS (pur, testé unitairement)
  /shared      → types & contrats partagés (DTO, événements Socket.io)
/apps
  /client      → app Vue 3 (web + base Capacitor/Tauri)
  /server      → Node.js + Socket.io + accès PostgreSQL
```

---

## 8. Modèle de données (esquisse)

> À affiner en Phase 3/4.

- **User** : id, pseudo, email, hash mot de passe, date création.
- **UnlockedItems** : user_id, item_id, débloqué_le.
- **GameRecord** : id, type (simple/avancé/amical), date, paramètres, joueurs, résultat par manche, ordre d'élimination.
- **PlayerStats** : user_id, parties jouées, victoires, points cumulés, etc.
- **(En mémoire serveur)** : état de partie en cours (grille, positions, murs, effets actifs, items restants par joueur, file de tours).

---

## 9. Découpage en phases (pour Claude Code)

Chaque phase est autonome et se termine par : (a) un **récapitulatif** de ce qui a été réalisé, (b) une **liste détaillée des points à tester**.

### Phase 0 — Setup
Monorepo, package `engine` vide mais buildable, package `shared`, apps `client`/`server` minimales, configuration TypeScript, lint, tests (Vitest/Jest), CI basique.
**Tests :** le projet build ; les tests à blanc passent ; le client et le serveur démarrent.

### Phase 1 — Moteur de règles (mode simple, sans UI ni réseau)
Grille, placement dans les coins, déplacement 1–5 avec création de traînée, détection d'immobilisation (= mort), bombe de base, mur (item illimité), conditions de victoire/élimination, gestion des 3 manches + alternance, score.
**Tests :** déplacements valides/invalides, traînée correcte, mort par encerclement, bombe qui traverse tout sauf mur-item, bombe qui tue le lanceur, mur qui bloque déplacement et bombe, fin de manche à 1 survivant, alternance de l'ordre, cumul de score. **100 % testable en unitaire, sans interface.**

### Phase 2 — Jeu local + IA + rendu Vue
Rendu de la grille en Canvas, contrôles, intégration du moteur côté client, **IA hors-ligne** (heuristique : éviter l'auto-enfermement, viser l'adversaire), boucle de partie locale complète en mode simple.
**Tests :** une partie complète jouable contre l'IA en local ; rendu cohérent avec l'état du moteur ; l'IA ne fait jamais de coup illégal ; gestion de l'abandon.

### Phase 3 — Backend, comptes, online 1v1 autoritaire
Auth JWT (inscription/login), Socket.io, matchmaking simple, salon de partie, **résolution autoritaire** des tours côté serveur via le moteur, synchronisation d'état avec **information cachée** (même si trivial en mode simple), reconnexion.
**Tests :** deux clients jouent une partie 1v1 online de bout en bout ; le serveur rejette les coups illégaux ; un client modifié ne peut pas tricher ; déconnexion/reconnexion gérée ; cohérence des états entre clients.

### Phase 4 — Persistance, progression, items du mode avancé
Enregistrement des parties, **système de paliers** (déblocage d'items), écran de **sélection d'items secrète** avant partie, implémentation **incrémentale** des items (volcan → téléporteur → mega bombe → bombe téléguidée), **phase de cycle** (croissance du volcan, avance de la bombe téléguidée), gestion de l'**égalité**.
**Tests :** chaque item testé unitairement dans le moteur (effet, auto-dégâts, interaction murs/mur-item) ; phase de cycle correcte ; égalité par volcan ; déblocage par palier ; secret des items respecté côté réseau ; matrice d'interaction validée item par item.

### Phase 5 — 3-4 joueurs, manches/score, mode amical
Parties à 3-4 (grilles adaptées), score par ordre d'élimination, **système d'amis** + **codes de partie**, **mode amical paramétrable** (items max, liste y compris non débloqués, taille de carte, pas max…).
**Tests :** parties 3 et 4 joueurs complètes ; score correct selon l'ordre d'élimination ; rejoindre par code de partie et par amis ; chaque paramètre du mode amical pris en compte ; tailles de grille adaptées.

### Phase 6 — Packaging multiplateforme & polish
Build web, **Capacitor** (Android/iOS), **Tauri** (Windows/macOS), animations, sons, écrans (menu, lobby, fin de partie), gestion des erreurs réseau, équilibrage final.
**Tests :** lancement et partie complète sur chaque plateforme cible ; persistance de session ; comportement hors-ligne (IA) ; reprise après coupure réseau ; équilibrage (durée de partie, vitesse de remplissage).

---

## 10. Risques & points de vigilance identifiés

- **Vitesse de remplissage du plateau** : levier d'équilibrage n°1 ; dépend fortement de la taille de grille et du nombre de joueurs.
- **Mode simple agressif** : sans mur-item dédié… (résolu — le mur illimité fournit une défense).
- **Phase de cycle** : sous-système le plus délicat (effets différés, égalité). À isoler et tester rigoureusement.
- **Information cachée** : le serveur ne doit jamais fuiter les items adverses dans les messages réseau.
- **Matrice d'interaction des items** : principale source de bugs ; doit être exhaustive avant la Phase 4.
- **Équilibrage matchmaking** : un vétéran (beaucoup d'items) contre un débutant ; le mode amical compense, mais à surveiller pour un éventuel classé.
