# Alpha · See your seat in 3D

An interactive concert seat-selection demo. Instead of a flat seating chart, buyers:

1. **Pick a section** on a colour-coded stadium map.
2. **Fly in**: the map tilts and swoops down, and the stadium switches to concert-night lighting.
3. **Pick an exact seat** from a row-by-seat grid.
4. **See the view from that seat** in first person, at true scale. They can drag to look around and pinch or scroll to zoom. The panel shows the distance to the stage, the distance to the runway, seat height, sightline notes, and how big a performer will look.

The venue layout is modelled on a large domed stadium in an end-stage concert configuration. "Alpha" is a fictional act, and all prices and seat availability are simulated.

## Tech stack

| Layer | Library |
|---|---|
| Language | TypeScript |
| UI | React 19 |
| 3D | Three.js via React Three Fiber + drei |
| State | Zustand |
| Build | Vite |

There is no backend. Seat data is generated in `src/data/venue.ts`.

## Run locally

Requires Node.js 20+.

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173). To test on your phone, run `npm run dev -- --host` and open the network URL on a phone on the same Wi-Fi.

## Tests

```bash
npm test
```

Regression tests in `tests/` lock in the venue layout, capacity, categories and prices, sample seat positions, simulated availability, seat metrics (distances, heights, tags) and the map → section → seat flow. If a change alters any of these, the snapshot test fails. If the change was intended, update the snapshots with `npx vitest run -u`.

## Performance notes

- One GPU point cloud draws all ~62k lightsticks. Beams, screens and the crowd use custom shaders.
- Seat-grid rows are memoised, so a tap re-renders only the affected rows.
- The hover tooltip moves via direct style updates, with no React re-render per mouse move.
- The 3D loop allocates no objects per frame, and section colours update only when lighting or selection changes.
- Rendering runs at full sharpness, up to 2× pixel ratio. Resolution steps down only while a slow device drops frames, and recovers automatically.

## Build

```bash
npm run build     # outputs static files to dist/
npm run preview   # serve the built site locally
```

`vite.config.ts` uses `base: './'`, so `dist/` works from any sub-path, including GitHub Pages.

## Put it on GitHub

```bash
git init
git add .
git commit -m "Alpha 3D seat view demo"
git branch -M main
git remote add origin https://github.com/<your-username>/alpha-seat-view.git
git push -u origin main
```

**Free hosting:** import the repo on [Vercel](https://vercel.com) or Netlify (build command `npm run build`, output `dist`). Or deploy `dist/` to GitHub Pages.

## Project structure

```
src/
  data/venue.ts        Venue model in metres: tiers, sections, rows, seat positions, categories, prices
  lib/metrics.ts       Distance, height, viewing angle and sightline tags for a seat
  store.ts             App state: map → section → seat
  three/
    Scene.tsx          Canvas, ambient light, background/fog, colour cycle, seat pin
    CameraRig.tsx      Camera flights between steps, drag-to-look, pinch/scroll zoom, map pan
    Stadium.tsx        Bowl sections, floor blocks, labels, LED ribbon boards
    Stage.tsx          Stage, runway, LED screens, truss, beams, par lights, performers
    Crowd.tsx          ~90k twinkling lightsticks (one GPU point per seat)
    Roof.tsx           Dome roof lattice
    shared.ts          Per-frame animation state shared outside React
  ui/
    Panel.tsx          Right panel on desktop, Google Maps–style bottom sheet on mobile
    PanelContent.tsx   Map info, seat grid, seat-view details
    Overlay.tsx        Breadcrumb bar, hints, recenter button, tooltip, toast
    MiniMap.tsx        Top-down "where am I" map
```

## Adjusting the venue

Everything in `src/data/venue.ts` is in metres:

- `A`, `B`: the inner ellipse of the bowl (the front of the lower tier).
- `TIERS`: per tier, where it starts (`off0`), the number of rows, row depth, starting height (`h0`) and rise per row (rake).
- `STAGE`, `RUNWAY`, `TBAR`: stage set dimensions.
- `CATEGORIES`: names, prices and colours.

The camera puts your eyes 1.2 m above the seat and uses a ~75° horizontal field of view, close to natural vision. Distances on screen therefore match the model.
