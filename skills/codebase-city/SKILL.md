---
name: codebase-city
description: Visualize a local codebase as an interactive 3D city (districts for folders, skyscrapers sized by lines of code, glowing cables for imports). Use when the user asks to view, explore, or visualize a project architecture in 3D.
---

# Codebase City 3D

Call the `open_codebase_city` MCP tool with the target directory path (e.g. `D:\Mycode\flowmate`).

- The tool opens an interactive 3D WebGL city directly in the Antigravity side pane (`aux_pane`) or conversation, and is also accessible from the sidebar global view.
- Inside the 3D city, users can hover buildings for metrics, click any building to inspect its dependency cables and code preview, switch target directories, or ask AI to analyze a selected file.
