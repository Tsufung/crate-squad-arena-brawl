# Crate Squad: Arena Brawl (Early Playable Demo)

A 3D tactical crate-stacking arena brawler built with **TypeScript + Three.js + Vite + Capacitor (Android)** using 100% original procedural 3D meshes and Web Audio API synthesized sound effects.

---

## Stacking Pad Recipes (2x2x2 Pad)

Carry dropped wooden crates to your team's Stacking Pad, place them on the pad, then press **KICK** to transform them:

| Pattern | Crates | Output | With Blue Super Crate |
| :--- | :---: | :--- | :--- |
| **1x1x1** | 1 | **Rapid Blaster** (60 ammo) | **Super Blaster** (90 ammo, +45% dmg) |
| **1x1x4** (vertical) | 4 | **AI Squadmate** (max 4 per team) | **Super Trooper** (higher HP & speed) |
| **2x2x1** (flat) | 4 | **Rocket Launcher** (12 splash rockets) | **Super Rocket** (18 rockets, bigger blast) |
| **2x2x2** (full cube) | 8 | **Rideable Mini-Tank** (300 HP + cannon) | **Super Mini-Tank** (450 HP, rapid cannon) |

---

## Controls

### Android Touch HUD (Landscape)
- **Left Thumb:** Floating Virtual Joystick (360-degree movement).
- **Right Thumb:**
  - **ACTION** (`FIRE` / `PICKUP` / `STACK` / `DRIVE` / `CANNON`): Context-sensitive fire, pick up crate, place crate on pad, or enter Mini-Tank.
  - **KICK**: Activate/craft completed stack on your pad, sabotage enemy pad, or melee bash nearby enemies.
  - **JUMP** (`EXIT` when driving a tank): Jump or exit Mini-Tank.
- **Top Bar:**
  - **Switch Unit**: Cycle control among your living squadmates.
  - **Order: Gather / Attack**: Switch squad AI between gathering crates and all-out attack.
  - **Build: Unit / Heavy Gun / Tank**: Choose what AI teammates stack on your pad.
  - **SFX: ON / OFF** & live **FPS counter**.

### Desktop Browser Testing Keyboard Fallback
- `WASD` / `Arrow Keys`: Move
- `J`: Action (Fire / Pickup / Stack / Drive)
- `K`: Kick / Craft
- `Space`: Jump / Exit Tank
- `Q`: Switch Unit | `E`: Toggle Order | `R`: Cycle Build Recipe

---

## Local Development

```bash
npm install
npm run dev
```

Build production web bundle & sync Android:

```bash
npm run build
npx cap sync android
```

---

## Download Android APK from GitHub Actions

Every push to `main` (or manual `workflow_dispatch`) automatically builds a signed-for-testing debug APK via `.github/workflows/build-android-apk.yml`:

1. Open the repository on GitHub and go to the **Actions** tab.
2. Click the latest **Build Android Debug APK** workflow run.
3. Scroll down to **Artifacts** and download **CrateSquad-Demo-Debug-APK**.
4. Extract the `.zip` on your Android phone (or PC) and install `app-debug.apk` (enable *Install from unknown sources* if prompted).
