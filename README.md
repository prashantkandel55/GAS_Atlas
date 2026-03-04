## GAS ATLAS – v1.4 Global Intelligence

![Gas Atlas logo](./logo.png)

GAS ATLAS is a cinematic, globe‑based dashboard for exploring global gasoline and diesel markets.  
It combines a 3D Earth, live benchmark data, streaming news, and intelligence layers into a single interactive view.

### Features

- **3D Globe Interface**
  - Beautiful, auto‑rotating Earth with clouds, halo, and starfield.
  - Country points colored and sized by:
    - Market prices (gasoline / diesel)
    - EV adoption
    - Refinery capacity
    - GDP exposure
  - Toggleable **heatmap** mode and **region clusters** (continent‑level aggregates).

- **Real‑Time Intelligence**
  - Live crude benchmarks (WTI & Brent) via free, keyless Yahoo Finance endpoints.
  - Live energy/markets headlines via BBC Business RSS, mapped onto the globe as pins.
  - Scenario sandbox that applies model overlays:
    - OPEC+ production cuts
    - Major refinery outage
    - New global carbon tax

- **Analytics & Tools**
  - Global stats cluster (average, peak, base prices).
  - Watchlist for key markets.
  - Alert rules (e.g. “Gasoline > X”) with highlighted countries.
  - Historical playback timeline (2016–2026) with auto‑play.
  - Transition (EV) lens that focuses the globe on EV adoption dynamics.
  - Country comparison deck (up to 4 markets side‑by‑side).
  - Saved scenes (camera + filters + year + scenario) for quick storyboarding.

### Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Framer Motion, Tailwind‑style utility classes.
- **Visualization**: `react-globe.gl`, Three.js.
- **Data**:
  - Static seed dataset for country metrics.
  - **Local helper server** (`server.mjs`) for:
    - `/api/benchmarks` → Yahoo Finance crude futures (no API key).
    - `/api/news` → BBC Business RSS headlines translated into map pins.

### Getting Started

#### 1. Install dependencies

```bash
npm install
```

#### 2. Run the local data server

This provides the “live” crude benchmarks and news feed used by the UI.

```bash
npm run server
```

By default it listens on `http://localhost:4000`.

#### 3. Run the frontend

In another terminal:

```bash
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173/`).

### Usage Overview

- **Move around the globe**
  - Drag to rotate, scroll to zoom.  
  - Use the **POINTS / HEATMAP** toggle in the top‑right header.

- **Filter & layers**
  - Left sidebar:
    - Switch **Gasoline / Diesel**.
    - Inspect global stats and market sentiment.
  - Right sidebar:
    - Turn on/off **vectors**, **incidents**, **trade flows**, **news pins**, **region clusters**.
    - Switch between **Prices / EV / Refinery / GDP** layers or enable **Transition mode**.

- **Compare & alert**
  - Click a country point to open the analysis panel.
  - Use **ADD TO WATCHLIST** and **ADD TO COMPARISON DECK**.
  - Define alert rules in the **Alerts** panel; triggered countries glow on the globe.

- **Historical & scenario analysis**
  - Use the **Historical Timeline** slider (bottom‑right) and **Play**.
  - In **Scenario sandbox**, toggle events to see how prices would respond on top of history/live data.

- **Scenes & snapshots**
  - In the header, name a scene and click **Save view** to capture camera + filters + year + scenario.
  - Use the **Saved scenes** strip above the search bar to jump between story points.
  - Use your OS/browser screenshot tooling (e.g. Win+Shift+S) to capture high‑res globe snapshots.

### Notes

- All external data sources are **free and keyless**, intended for demos and personal projects:
  - Actual pump prices per country remain modelled; crude and news are live drivers.
- The app is optimized for desktop; mobile support is best‑effort.

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
