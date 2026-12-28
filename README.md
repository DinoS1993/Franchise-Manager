# Franchise Manager

A mobile-first, multi-sport club franchise Progressive Web App (PWA) inspired by global multi-sport athletic clubs. Manage a shared club campus, treasury, prestige, sponsorships, rosters, transfer market, and multi-season leagues across **7 sports · 8 divisions**—built on a pure TypeScript simulation engine and a strict **$0 Firebase Spark** architecture.

## Sports Progression (100% Data-Driven)
- **Unlocked at start**: Men's Football, Men's Basketball (PvP-fair Tier 1 rosters: ~59 OVR equalizer with 1 Wonderkid + 1 Veteran Captain)
- **Unlockable via Club Prestige, Treasury & Shared Campus**:
  1. Women's Football (`Main Stadium`)
  2. Men's Volleyball — Best-of-5 Sets (`Indoor Multi-Purpose Arena Lv.2`)
  3. Men's Handball (`Indoor Multi-Purpose Arena Lv.2`)
  4. Men's Water Polo (`Aquatic Center Lv.1`)
  5. Tennis Academy — 5-Rubber Club Tie (`Tennis & Racquet Center Lv.1`)
  6. Ice Hockey — 3×20m (`Indoor Multi-Purpose Arena Lv.3`)

## Quick Start (Local Demo Mode — Zero Config)
```bash
npm install
npm test
npm run build
npm run dev
```
Open `http://127.0.0.1:5173`. Without `.env` Firebase keys, the app runs automatically in **Local Demo Mode** (`localStorage`).

## Optional Firebase Spark ($0) Cloud Sync
1. Copy `.env.example` to `.env` and fill in your Firebase Web App credentials (`VITE_FIREBASE_*`).
2. Deploy Firestore rules (`firestore.rules`) and Hosting (`firebase.json`) on the Firebase **Spark Plan ($0)**—no Cloud Functions or Blaze services required.
3. Franchise data is stored in a single compact document (`franchises/{uid}`): **1 read** on launch, **1 debounced write** per save.
