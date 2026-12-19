# Codebase City 3D

An interactive 3D codebase visualization plugin (MCP App) for **Google Antigravity**.

Scan any local project directory and explore its architecture as a living 3D metropolis:
- **Folders** become layered urban districts with sidewalks, plazas, streetlights, road dashes, and floating glass nameplates.
- **Files** become procedurally generated skyscrapers across 5 architectural archetypes (`Landmark Tower`, `Office Tower`, `Glass Studio`, `Data Center`, `Doc Pavilion`), with heights scaled by lines of code and footprints by file size.
- **Imports & Dependencies** become curved `TubeGeometry` glowing cables with animated flowing data packets (`→` outgoing imports, `←` incoming dependents).
- **Git Churn & Complexity** drive rooftop hotspot beacons and an optional Heatmap view.

## Features

- **100% Offline Single-File UI**: Bundles Three.js (`OrbitControls`, `Sky`, `RoomEnvironment`, `EffectComposer`, `UnrealBloomPass`) and `@modelcontextprotocol/ext-apps` into `dist/app.html` (< 1 MiB, zero external CDN requests, strict CSP compatible).
- **Day & Night Environments**: Preetham physical atmospheric scattering + drifting procedural FBM clouds + baked sky PMREM reflections for daytime; illuminated curtain-wall glazing + bloom + starfield for nighttime.
- **Interactive Inspector & AI Bridge**: Click any building to fly in, inspect outgoing/incoming dependency chips, read a syntax-clean code preview, open the file in the side pane, or send a one-click **Ask AI** analysis request to the active conversation.
- **Multi-Surface Entrypoints**: Opens inline in chat, in the right side pane (`aux_pane`), or full-page from the left sidebar (`global`).

## Project Structure

```text
codebase-city/
├── plugin.json             # Antigravity plugin manifest
├── mcp_config.json         # Stdio MCP server config
├── assets/logo.svg         # Plugin icon
├── skills/codebase-city/   # Agent skill instructions
├── src/
│   ├── scanner.mjs         # Codebase walker, Git churn & import graph parser
│   └── server.mjs          # MCP App server (open_codebase_city, scan_directory, inspect_file)
├── ui/
│   ├── index.html          # HUD & inspector layout
│   ├── styles.css          # Theme-isolated glassmorphism styles & thin scrollbars
│   ├── app.js              # Three.js engine, camera fly-to, bloom & MCP App bridge
│   ├── architecture.js     # Procedural multi-tier building generator
│   ├── textures.js         # Procedural CanvasTexture facades, ground, sky & clouds
│   ├── environment.js      # Districts, instanced streetlights/dashes & selection FX
│   └── cables.js           # Curved dependency tubes & instanced data-flow pulses
├── scripts/build.mjs       # esbuild single-file HTML bundler
└── dist/app.html           # Built self-contained MCP App bundle
```

## Development

```bash
npm install
npm run build
```

## Installation (Antigravity)

Place this folder under `~/.gemini/config/plugins/codebase-city` (Windows: `%USERPROFILE%\.gemini\config\plugins\codebase-city`), run `npm install` (so the MCP server can resolve `@modelcontextprotocol/sdk`), and refresh MCP servers from Antigravity settings.
