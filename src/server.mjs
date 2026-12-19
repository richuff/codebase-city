import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import { inspectFileDetails, resolveDefaultTarget, scanCodebase } from './scanner.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const APP_URI = 'ui://codebase-city/app.html';

const server = new McpServer({
  name: 'codebase-city',
  version: '1.0.0',
});

registerAppResource(
  server,
  'Codebase City 3D App',
  APP_URI,
  {
    mimeType: RESOURCE_MIME_TYPE,
    description: 'Interactive 3D Codebase City visualization',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    const htmlPath = process.env.CODEBASE_CITY_APP_HTML || path.join(ROOT_DIR, 'dist', 'app.html');
    const html = await fs.readFile(htmlPath, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: html,
        },
      ],
    };
  }
);

registerAppTool(
  server,
  'open_codebase_city',
  {
    title: 'Open Codebase City 3D',
    description:
      'Scan a local codebase directory and visualize its folders as districts, files as 3D skyscrapers (height by lines of code), and imports as glowing cables.',
    inputSchema: {
      path: z
        .string()
        .optional()
        .describe('Absolute or relative directory path to visualize. Defaults to current workspace.'),
      maxFiles: z
        .number()
        .int()
        .min(20)
        .max(600)
        .optional()
        .describe('Maximum number of code files to scan (default 300).'),
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Codebase City 3D', hideFloatingComposer: true },
          { type: 'global', title: 'Codebase City 3D' },
        ],
      },
    },
  },
  async (args = {}) => {
    const target = resolveDefaultTarget(args?.path);
    const cityData = await scanCodebase(target, { maxFiles: args?.maxFiles ?? 300 });
    const summaryText = `Scanned ${cityData.rootDir}: ${cityData.summary.totalDistricts} districts, ${cityData.summary.totalFiles} buildings, ${cityData.summary.totalLines} lines, ${cityData.summary.totalEdges} dependency edges.`;
    return {
      content: [{ type: 'text', text: summaryText }],
      structuredContent: cityData,
    };
  }
);

registerAppTool(
  server,
  'scan_directory',
  {
    title: 'Scan Directory for 3D City',
    description: 'App-only tool to re-scan a directory from inside the 3D Codebase City UI.',
    inputSchema: {
      path: z.string().min(1),
      maxFiles: z.number().int().min(20).max(600).optional(),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async ({ path: dirPath, maxFiles }) => {
    const cityData = await scanCodebase(dirPath, { maxFiles: maxFiles ?? 320 });
    return {
      content: [{ type: 'text', text: `Scanned ${cityData.summary.totalFiles} files.` }],
      structuredContent: cityData,
    };
  }
);

registerAppTool(
  server,
  'inspect_file',
  {
    title: 'Inspect File Details',
    description: 'App-only tool to read file preview when clicking a building in 3D City.',
    inputSchema: {
      rootDir: z.string().min(1),
      relPath: z.string().min(1),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async ({ rootDir, relPath }) => {
    const details = await inspectFileDetails(rootDir, relPath);
    return {
      content: [{ type: 'text', text: details.relPath }],
      structuredContent: details,
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('codebase-city server error:', err);
  process.exit(1);
});
