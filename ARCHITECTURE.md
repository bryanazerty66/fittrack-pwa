# FitTrack PWA — Architecture Technique

## 1. Stack Technique

| Couche | Technologie | Justification |
|--------|-------------|---------------|
| **UI** | HTML5 + Tailwind CSS (CDN) | Design system déjà en place, pas de build step |
| **JS** | Vanilla ES6 Modules | Zéro dépendance, chargement instantané |
| **Données** | IndexedDB (via wrapper custom) | Stockage structuré côté client, supporte offline |
| **Graphiques** | Chart.js 4 (CDN) | Léger (~60kb gzip), API simple pour courbes de progression |
| **Icônes** | Material Symbols Outlined | Déjà intégré aux maquettes |
| **Typo** | Lexend (Google Fonts) | Déjà intégré |
| **PWA** | Service Worker + manifest.json | Installation sur écran d'accueil, cache offline |

### Pourquoi pas React/Next.js ?

Les maquettes existantes sont en HTML/Tailwind pur. Ajouter React nécessiterait :
- Un build system (Node.js, Vite/Webpack)
- Une réécriture complète en JSX
- Plus de complexité de déploiement

**Pour une V2**, migrer vers Next.js + Supabase serait pertinent pour :
- Le multi-device sync
- L'authentification
- Le SSR/SEO

## 2. Schéma de Base de Données (IndexedDB)

```
┌──────────────┐     ┌──────────────────┐     ┌──────────────────┐
│   user       │     │  workout_plan    │     │    exercise      │
├──────────────┤     ├──────────────────┤     ├──────────────────┤
│ id (PK)      │────<│ userId (FK)      │  ┌─>│ id (PK)          │
│ name         │     │ id (PK)          │  │  │ name             │
│ weight       │     │ dayOfWeek (0-6)  │  │  │ type: muscu|     │
│ height       │     │ sessionType:     │  │  │   cardio|mixte   │
│ totalXP      │     │   muscu|cardio|  │  │  │ muscleGroup      │
│ level        │     │   mixte          │  │  │ equipment        │
│ createdAt    │     │ label            │  │  │ difficulty       │
│ streakDays   │     │ exercises[] (FK) │──┘  │ imageUrl         │
│ lastWorkout  │     └──────────────────┘     └──────────────────┘
└──────────────┘
                      ┌──────────────────┐     ┌──────────────────┐
                      │ workout_session  │     │  exercise_log    │
                      ├──────────────────┤     ├──────────────────┤
                      │ id (PK)          │────<│ sessionId (FK)   │
                      │ date             │     │ id (PK)          │
                      │ dayOfWeek        │     │ exerciseId (FK)  │
                      │ sessionType      │     │ setNumber        │
                      │ durationMs       │     │ weight (kg)      │
                      │ xpEarned         │     │ reps             │
                      │ completed        │     │ duration (sec)   │
                      │ notes            │     │ intensity (1-10) │
                      └──────────────────┘     │ completed        │
                                               │ timestamp        │
                      ┌──────────────────┐     └──────────────────┘
                      │   xp_event       │
                      ├──────────────────┤
                      │ id (PK)          │
                      │ type: set|exo|   │
                      │   workout|streak │
                      │ amount           │
                      │ timestamp        │
                      │ description      │
                      └──────────────────┘
```

## 3. Logique de Gamification

### Table XP

| Action | XP de base | Bonus |
|--------|-----------|-------|
| Série complétée | 10 XP | — |
| Exercice terminé (toutes séries) | +25 XP bonus | — |
| Séance terminée | +50 XP bonus | — |
| Nouveau record personnel | +100 XP | — |
| Streak journalier | — | +10% par jour consécutif (max 7j = +70%) |

### Formule de niveau

```
niveau = floor( sqrt( totalXP / 100 ) )
XP requis pour niveau N = N² × 100
```

| Niveau | XP cumulé requis |
|--------|-----------------|
| 1 | 100 |
| 2 | 400 |
| 5 | 2 500 |
| 10 | 10 000 |
| 20 | 40 000 |
| 50 | 250 000 |

### Algorithme de calcul (pseudo-code)

```
finishSet(weight, reps):
  baseXP = 10
  streakMultiplier = 1 + (min(streakDays, 7) * 0.1)
  earnedXP = floor(baseXP * streakMultiplier)
  totalXP += earnedXP
  checkLevelUp()

finishExercise():
  bonusXP = 25
  totalXP += floor(bonusXP * streakMultiplier)

finishWorkout():
  bonusXP = 50
  totalXP += floor(bonusXP * streakMultiplier)
  updateStreak()

checkLevelUp():
  newLevel = floor(sqrt(totalXP / 100))
  if newLevel > currentLevel:
    triggerLevelUpAnimation()
    currentLevel = newLevel
```

## 4. Structure de Navigation (Mobile-First)

```
Bottom Nav (4 onglets)
├── 🏠 Accueil (Dashboard)
│   ├── Salutation + Niveau/XP
│   ├── Progression semaine (7 jours)
│   ├── Séance du jour (carte cliquable)
│   └── Stats rapides (poids, calories)
│
├── 📅 Programme (Planning)
│   ├── Calendrier strip
│   ├── Liste des 7 jours
│   ├── Sélecteur type: Muscu | Cardio | Mixte
│   └── Glisser pour réorganiser
│
├── 💪 Exercices (Bibliothèque)
│   ├── Recherche
│   ├── Filtres par groupe musculaire
│   └── Liste avec images + difficulté
│
└── 👤 Profil & Stats
    ├── Avatar + Niveau + XP
    ├── Stats corporelles
    ├── Records personnels
    ├── Graphiques de progression (Chart.js)
    └── Badges & Succès
```

### Flux de séance (écran dédié)

```
Clic "Démarrer séance"
  → Timer global démarre
  → Liste des exercices du jour
    → Pour chaque exercice :
      → Afficher séries (poids × reps)
      → Input poids + reps par série
      → Bouton ✓ pour valider → +XP
      → Bouton "Ajouter série"
  → Bouton "Terminer séance"
    → Résumé + XP gagnés + animation
    → Sauvegarde en base
```

## 5. Structure des Fichiers

```
appli_muscu/
├── index.html          # SPA shell (toutes les pages)
├── manifest.json       # PWA manifest
├── sw.js              # Service Worker (cache offline)
├── js/
│   ├── db.js          # Couche IndexedDB
│   ├── xp.js          # Moteur de gamification
│   ├── router.js      # Routeur client-side
│   └── app.js         # Initialisation + logique pages
└── icons/
    ├── icon-192.png
    └── icon-512.png
```
