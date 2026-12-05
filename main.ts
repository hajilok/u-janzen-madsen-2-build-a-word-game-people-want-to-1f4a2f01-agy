// DOVETAIL — Interlocking Word Joinery (make.fun browser word game entry).
// Copies static offline files from game/ and screenshots/ into /output (or MAKEFUN_OUTPUT_DIR)
// and writes deterministic /output/dossier.json using the official vendored buildDossier library.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossierBytes = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(formatRefusalReport(outputDir, 'game', caps, err));
  process.exitCode = 1;
}

/** Collect every dossier cap or structure violation under `dir` for clear local diagnostics. */
function collectDossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const issues: string[] = [];
  const fmt = (value: number): string => value.toLocaleString('en-US');
  const getCap = (key: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${root}_${key}`];

  const isDir = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };

  const listDir = (path: string, label: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      issues.push(`dossier: ${label} cannot be read`);
      return [];
    }
  };

  const treeDir = join(dir, root);
  const maxEntries = getCap('max_files') ?? Infinity;
  const maxTreeBytes = getCap('max_bytes') ?? Infinity;
  const maxPathBytes = getCap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;

  if (!isDir(treeDir)) {
    issues.push(`dossier: ${root}/ is missing or not a directory`);
  } else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const curPath = rel === '' ? treeDir : join(treeDir, rel);
      const curLabel = rel === '' ? `${root}/` : `${root}/${rel}/`;
      for (const entry of listDir(curPath, curLabel)) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) {
          issues.push(`dossier cap: ${root}/${path} path is ${fmt(pathBytes)} bytes (max ${fmt(maxPathBytes)})`);
        }
        entries += 1;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) {
          files.push({ path, bytes: st.size });
        } else {
          issues.push(`dossier: ${root}/${path} is a symlink or special file`);
        }
      }
    }
    if (entries > maxEntries) {
      issues.push(`dossier cap: ${root}/ has ${fmt(entries)} entries (max ${fmt(maxEntries)})`);
    }
    const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
    if (totalBytes > maxTreeBytes) {
      issues.push(`dossier cap: ${root}/ total is ${fmt(totalBytes)} bytes (max ${fmt(maxTreeBytes)})`);
    }
    const index = files.find((file) => file.path === 'index.html');
    if (directories.includes('index.html')) {
      issues.push(`dossier: ${root}/index.html is a directory`);
    } else if (!index) {
      issues.push(`dossier: ${root}/index.html is missing`);
    } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      issues.push(`dossier cap: ${root}/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    issues.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = listDir(shotsDir, 'screenshots/')
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();
    if (shots.length === 0) issues.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) issues.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)})`);
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const shotPath = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        issues.push(`dossier: screenshots/${name} has an invalid filename`);
      }
      const bytes = lstatSync(shotPath).size;
      if (bytes > maxShotBytes) {
        issues.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(shotPath, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(pngSig) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        issues.push(`dossier: screenshots/${name} is neither PNG nor JPEG`);
      }
    }
  }
  return issues;
}

function formatRefusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  const issues = collectDossierRefusals(dir, root, caps);
  if (issues.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: buildDossier refused this entry (${issues.length} issue${issues.length === 1 ? '' : 's'}):`,
    ...issues.map((line) => `  ${line}`),
    `(first refusal: ${err.message})`,
  ].join('\n');
}
