import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.output',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.venv',
  'venv',
  'env',
  'target',
  'coverage',
  '.cache',
  '.idea',
  '.vscode',
  '$RECYCLE.BIN',
  'System Volume Information',
  'Windows',
  'Program Files',
  'Program Files (x86)',
]);

const CODE_EXTS = new Set([
  '.ts', '.tsx', '.mts', '.cts',
  '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.pyw',
  '.html', '.htm', '.css', '.scss', '.less', '.vue', '.svelte',
  '.json', '.yaml', '.yml', '.toml', '.xml',
  '.md', '.mdx',
  '.go', '.rs', '.java', '.kt', '.c', '.cpp', '.cc', '.h', '.hpp',
  '.cs', '.rb', '.php', '.sh', '.ps1', '.bat', '.sql', '.gd',
]);

const SPECIAL_FILES = new Set(['Dockerfile', 'Makefile', 'Procfile', 'docker-compose.yml']);

const LANG_MAP = {
  '.ts': 'ts', '.tsx': 'ts', '.mts': 'ts', '.cts': 'ts',
  '.js': 'js', '.jsx': 'js', '.mjs': 'js', '.cjs': 'js',
  '.py': 'py', '.pyw': 'py',
  '.html': 'web', '.htm': 'web', '.css': 'web', '.scss': 'web', '.less': 'web', '.vue': 'web', '.svelte': 'web',
  '.json': 'data', '.yaml': 'data', '.yml': 'data', '.toml': 'data', '.xml': 'data', '.sql': 'data',
  '.md': 'doc', '.mdx': 'doc',
  '.go': 'go', '.rs': 'rust', '.java': 'java', '.kt': 'java',
  '.c': 'cpp', '.cpp': 'cpp', '.cc': 'cpp', '.h': 'cpp', '.hpp': 'cpp', '.cs': 'cpp',
};

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function resolveDefaultTarget(requestedPath) {
  if (requestedPath && String(requestedPath).trim()) {
    return path.resolve(String(requestedPath).trim());
  }
  const cwd = process.cwd();
  if (/^[A-Za-z]:\\?$/.test(cwd)) {
    return cwd;
  }
  return cwd;
}

async function getGitHotspots(rootDir) {
  const counts = new Map();
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['log', '-n', '100', '--name-only', '--pretty=format:'],
      { cwd: rootDir, timeout: 2500, maxBuffer: 1024 * 1024 }
    );
    for (const raw of stdout.split(/\r?\n/)) {
      const line = raw.trim().replace(/\\/g, '/');
      if (!line) continue;
      counts.set(line, (counts.get(line) || 0) + 1);
    }
  } catch {
    // Not a git repo or git unavailable; ignore silently
  }
  return counts;
}

function extractImports(content, ext) {
  const refs = [];
  if (!content) return refs;

  if (['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte'].includes(ext)) {
    const importRegex = /(?:import\s+(?:[\s\S]*?from\s+)?|require\s*\(\s*|export\s+[\s\S]*?from\s+)['"]([^'"]+)['"]/g;
    let m;
    while ((m = importRegex.exec(content)) !== null) {
      refs.push(m[1]);
    }
  } else if (ext === '.py') {
    const pyFrom = /^\s*from\s+([.\w]+)\s+import\b/gm;
    const pyImp = /^\s*import\s+([\w.]+)/gm;
    let m;
    while ((m = pyFrom.exec(content)) !== null) refs.push(m[1]);
    while ((m = pyImp.exec(content)) !== null) refs.push(m[1]);
  } else if (ext === '.html' || ext === '.htm') {
    const srcHref = /(?:src|href)=['"]([^'"]+)['"]/g;
    let m;
    while ((m = srcHref.exec(content)) !== null) {
      if (!m[1].startsWith('http') && !m[1].startsWith('#') && !m[1].startsWith('data:')) {
        refs.push(m[1].split('?')[0]);
      }
    }
  }
  return refs;
}

function resolveFileReference(fromRel, ref, fileSet) {
  const fromDir = path.posix.dirname(fromRel);
  const topDir = fromRel.includes('/') ? fromRel.split('/')[0] : '';
  const candidates = [];

  if (ref.startsWith('.')) {
    if (ref.includes('/')) {
      const base = path.posix.normalize(path.posix.join(fromDir, ref));
      candidates.push(base);
    } else {
      const pyPath = ref.replace(/^\.+/, '').replace(/\./g, '/');
      if (pyPath) {
        candidates.push(path.posix.normalize(path.posix.join(fromDir, pyPath)));
      }
    }
  } else {
    const clean = ref.replace(/^\/+(?:static\/)?/, '');
    const slashRef = clean.replace(/\./g, '/');
    candidates.push(clean, slashRef);
    if (fromDir && fromDir !== '.') {
      candidates.push(path.posix.join(fromDir, clean));
      candidates.push(path.posix.join(fromDir, slashRef));
    }
    if (topDir && topDir !== fromDir) {
      candidates.push(path.posix.join(topDir, clean));
      candidates.push(path.posix.join(topDir, slashRef));
    }
  }

  const exts = [
    '', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.py',
    '.css', '.html', '.json', '/index.ts', '/index.js', '/__init__.py',
  ];
  for (const c of candidates) {
    const norm = c.replace(/^\/+/, '');
    for (const ext of exts) {
      const probe = norm + ext;
      if (fileSet.has(probe) && probe !== fromRel) {
        return probe;
      }
    }
  }
  return null;
}

function classifyArchetype(file, inDegree) {
  if (file.lang === 'doc') return 'pavilion';
  if (file.lang === 'data' || SPECIAL_FILES.has(file.name)) return 'datacenter';
  if (file.lines >= 360 || (file.lines >= 180 && inDegree >= 3) || inDegree >= 5) {
    return 'landmark';
  }
  if (file.lang === 'web') return 'studio';
  return 'tower';
}

function layoutCity(files, inDegreeMap, outDegreeMap) {
  const groups = new Map();
  for (const f of files) {
    if (!groups.has(f.district)) groups.set(f.district, []);
    groups.get(f.district).push(f);
  }

  const districtEntries = Array.from(groups.entries()).sort((a, b) => b[1].length - a[1].length);
  const districts = [];
  const buildings = [];

  const padding = 3.4;
  const gap = 1.15;
  const avenueGap = 5.6;

  const districtBoxes = districtEntries.map(([name, list]) => {
    list.sort((a, b) => b.lines - a.lines);
    const cols = Math.max(1, Math.ceil(Math.sqrt(list.length)));
    const rows = Math.ceil(list.length / cols);

    const cellSizes = list.map((f) => {
      const base = 1.05 + Math.sqrt(Math.max(1, f.bytes) / 1024) * 0.32;
      const mult = f.lang === 'data' || f.lang === 'doc' ? 1.15 : 1.0;
      return Math.min(3.1, Math.max(1.15, base * mult));
    });
    const maxFootprint = Math.max(1.5, ...cellSizes);
    const step = maxFootprint + gap;
    const width = Math.max(6.4, cols * step + padding);
    const depth = Math.max(6.4, rows * step + padding);

    return { name, list, cols, rows, step, width, depth };
  });

  const totalArea = districtBoxes.reduce((acc, d) => acc + (d.width + avenueGap) * (d.depth + avenueGap), 0);
  const targetRowWidth = Math.max(30, Math.sqrt(totalArea) * 1.18);

  let cursorX = 0;
  let cursorZ = 0;
  let rowMaxDepth = 0;

  for (const box of districtBoxes) {
    if (cursorX > 0 && cursorX + box.width > targetRowWidth) {
      cursorX = 0;
      cursorZ += rowMaxDepth + avenueGap;
      rowMaxDepth = 0;
    }
    box.x = cursorX + box.width / 2;
    box.z = cursorZ + box.depth / 2;
    cursorX += box.width + avenueGap;
    rowMaxDepth = Math.max(rowMaxDepth, box.depth);
  }

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const b of districtBoxes) {
    minX = Math.min(minX, b.x - b.width / 2);
    maxX = Math.max(maxX, b.x + b.width / 2);
    minZ = Math.min(minZ, b.z - b.depth / 2);
    maxZ = Math.max(maxZ, b.z + b.depth / 2);
  }
  const offsetX = Number.isFinite(minX) ? (minX + maxX) / 2 : 0;
  const offsetZ = Number.isFinite(minZ) ? (minZ + maxZ) / 2 : 0;

  const maxCommits = Math.max(1, ...files.map((f) => f.commits || 0));
  const maxLines = Math.max(1, ...files.map((f) => f.lines || 1));

  districtBoxes.forEach((box, idx) => {
    const cx = box.x - offsetX;
    const cz = box.z - offsetZ;
    const totalLines = box.list.reduce((s, f) => s + f.lines, 0);

    // Pick dominant language for district accent
    const langCounts = {};
    for (const f of box.list) langCounts[f.lang] = (langCounts[f.lang] || 0) + 1;
    const dominantLang = Object.entries(langCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'other';

    districts.push({
      name: box.name,
      x: Number(cx.toFixed(2)),
      z: Number(cz.toFixed(2)),
      width: Number(box.width.toFixed(2)),
      depth: Number(box.depth.toFixed(2)),
      fileCount: box.list.length,
      totalLines,
      dominantLang,
      hueIndex: idx,
    });

    const startX = cx - ((box.cols - 1) * box.step) / 2;
    const startZ = cz - ((box.rows - 1) * box.step) / 2;

    box.list.forEach((f, i) => {
      const col = i % box.cols;
      const row = Math.floor(i / box.cols);
      const bx = startX + col * box.step;
      const bz = startZ + row * box.step;
      const inDeg = inDegreeMap.get(f.id) || 0;
      const outDeg = outDegreeMap.get(f.id) || 0;
      const archetype = classifyArchetype(f, inDeg);

      const baseFoot = 1.05 + Math.sqrt(Math.max(1, f.bytes) / 1024) * 0.30;
      let w = Math.min(2.9, Math.max(1.15, baseFoot));
      let d = w;
      let height = Math.min(28, Math.max(1.4, 1.0 + Math.pow(f.lines, 0.57) * 0.72));

      if (archetype === 'datacenter') {
        w = Math.min(3.1, w * 1.18);
        d = Math.min(2.9, d * 1.08);
        height = Math.min(5.2, Math.max(1.4, height * 0.48));
      } else if (archetype === 'pavilion') {
        w = Math.min(3.0, w * 1.15);
        d = Math.min(2.5, d * 0.92);
        height = Math.min(6.0, Math.max(1.8, height * 0.55));
      } else if (archetype === 'landmark') {
        height = Math.min(30, Math.max(10.5, height * 1.12));
        w = Math.min(3.0, Math.max(1.75, w * 1.08));
        d = w;
      }

      const commitScore = (f.commits || 0) / maxCommits;
      const sizeScore = Math.log1p(f.lines) / Math.log1p(maxLines);
      const heat = Number(Math.min(1, commitScore * 0.65 + sizeScore * 0.35).toFixed(3));

      buildings.push({
        id: f.id,
        name: f.name,
        district: f.district,
        lang: f.lang,
        ext: f.ext,
        archetype,
        seed: hashString(f.id),
        lines: f.lines,
        bytes: f.bytes,
        commits: f.commits,
        inDegree: inDeg,
        outDegree: outDeg,
        heat,
        x: Number(bx.toFixed(2)),
        z: Number(bz.toFixed(2)),
        w: Number(w.toFixed(2)),
        d: Number(d.toFixed(2)),
        h: Number(height.toFixed(2)),
      });
    });
  });

  const bounds = Number.isFinite(minX)
    ? {
        minX: Number((minX - offsetX).toFixed(2)),
        maxX: Number((maxX - offsetX).toFixed(2)),
        minZ: Number((minZ - offsetZ).toFixed(2)),
        maxZ: Number((maxZ - offsetZ).toFixed(2)),
      }
    : { minX: -15, maxX: 15, minZ: -15, maxZ: 15 };

  return { districts, buildings, bounds };
}

export async function scanCodebase(targetPath, options = {}) {
  const rootDir = resolveDefaultTarget(targetPath);
  const maxFiles = Math.min(600, Math.max(20, Number(options.maxFiles) || 320));
  const maxDepth = Math.min(10, Math.max(2, Number(options.maxDepth) || 6));

  let stat;
  try {
    stat = await fs.stat(rootDir);
  } catch {
    throw new Error(`Directory not found: ${rootDir}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`Path is not a directory: ${rootDir}`);
  }

  const collected = [];

  async function walk(dir, depth) {
    if (depth > maxDepth || collected.length >= maxFiles) return;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    entries.sort((a, b) => Number(a.isDirectory()) - Number(b.isDirectory()));

    for (const entry of entries) {
      if (collected.length >= maxFiles) break;
      const name = entry.name;
      if (name.startsWith('.') && name !== '.env.example') continue;

      const fullPath = path.join(dir, name);
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(name)) continue;
        await walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        const ext = path.extname(name).toLowerCase();
        if (!CODE_EXTS.has(ext) && !SPECIAL_FILES.has(name)) continue;
        collected.push({ fullPath, name, ext: ext || '.cfg' });
      }
    }
  }

  await walk(rootDir, 0);

  const gitHotspots = await getGitHotspots(rootDir);
  const fileRecords = [];
  const rawContents = new Map();

  await Promise.all(
    collected.map(async (item) => {
      try {
        const st = await fs.stat(item.fullPath);
        if (st.size > 1024 * 1024 * 2) return;
        const rel = path.relative(rootDir, item.fullPath).replace(/\\/g, '/');
        const parts = rel.split('/');
        const district = parts.length === 1 ? '(root)' : parts.slice(0, Math.min(2, parts.length - 1)).join('/');

        let text = '';
        let lines = 1;
        if (st.size <= 512 * 1024) {
          text = await fs.readFile(item.fullPath, 'utf8');
          lines = text ? text.split(/\r?\n/).length : 1;
          rawContents.set(rel, { text, ext: item.ext });
        } else {
          lines = Math.round(st.size / 36);
        }

        const lang = SPECIAL_FILES.has(item.name) ? 'data' : (LANG_MAP[item.ext] || 'other');

        fileRecords.push({
          id: rel,
          name: item.name,
          district,
          ext: item.ext,
          lang,
          lines,
          bytes: st.size,
          commits: gitHotspots.get(rel) || 0,
        });
      } catch {
        // Ignore unreadable files
      }
    })
  );

  const fileSet = new Set(fileRecords.map((f) => f.id));
  const edgeSet = new Set();
  const edges = [];
  const inDegreeMap = new Map();
  const outDegreeMap = new Map();

  for (const [rel, { text, ext }] of rawContents.entries()) {
    const refs = extractImports(text, ext);
    for (const ref of refs) {
      const target = resolveFileReference(rel, ref, fileSet);
      if (target) {
        const key = `${rel}->${target}`;
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          edges.push({ from: rel, to: target });
          outDegreeMap.set(rel, (outDegreeMap.get(rel) || 0) + 1);
          inDegreeMap.set(target, (inDegreeMap.get(target) || 0) + 1);
        }
      }
    }
  }

  const { districts, buildings, bounds } = layoutCity(fileRecords, inDegreeMap, outDegreeMap);

  const totalLines = buildings.reduce((s, b) => s + b.lines, 0);
  const langStats = {};
  for (const b of buildings) {
    langStats[b.lang] = (langStats[b.lang] || 0) + 1;
  }

  return {
    rootDir,
    projectName: path.basename(rootDir) || rootDir,
    scannedAt: new Date().toISOString(),
    truncated: collected.length >= maxFiles,
    bounds,
    summary: {
      totalFiles: buildings.length,
      totalDistricts: districts.length,
      totalLines,
      totalEdges: edges.length,
      langStats,
    },
    districts,
    buildings,
    edges,
  };
}

export async function inspectFileDetails(rootDir, relPath) {
  const safeRoot = path.resolve(rootDir);
  const fullPath = path.resolve(safeRoot, relPath);
  if (!fullPath.startsWith(safeRoot)) {
    throw new Error('Access denied: path outside scanned root');
  }
  const content = await fs.readFile(fullPath, 'utf8');
  const lines = content.split(/\r?\n/);
  const preview = lines.slice(0, 60).join('\n');
  return {
    path: fullPath,
    relPath,
    totalLines: lines.length,
    preview,
    truncated: lines.length > 60,
  };
}
