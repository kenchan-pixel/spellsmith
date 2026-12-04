/**
 * SPELLSMITH competition submission entrypoint (Node 22, standard library only).
 * Copies game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (or /output) with readable
 * permissions and builds the canonical dossier.json via vendor/makefun-game.ts.
 */

import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const REPO_ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const GATE_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function compareNames(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function ensureOutputDirectory(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true, mode: 0o755 });
  }
}

function clearTargetEntry(targetPath: string): void {
  if (existsSync(targetPath)) {
    rmSync(targetPath, { recursive: true, force: true });
  }
}

function copyDirectoryClean(srcDir: string, dstDir: string): void {
  mkdirSync(dstDir, { recursive: true, mode: 0o755 });
  chmodSync(dstDir, 0o755);

  const entries = readdirSync(srcDir, { withFileTypes: true }).sort((a, b) =>
    compareNames(a.name, b.name),
  );

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;

    const srcPath = join(srcDir, entry.name);
    const dstPath = join(dstDir, entry.name);
    const stat = lstatSync(srcPath);

    if (stat.isDirectory()) {
      copyDirectoryClean(srcPath, dstPath);
    } else if (stat.isFile()) {
      const payload = readFileSync(srcPath);
      writeFileSync(dstPath, payload, { mode: 0o644 });
      chmodSync(dstPath, 0o644);
    } else {
      throw new Error(`Unsupported non-regular file in entry tree: ${srcPath}`);
    }
  }
}

function runSubmissionPackager(): void {
  const outputRoot = resolve(OUTPUT_DIR);
  const sourceRoots = [resolve(REPO_ROOT, 'game'), resolve(REPO_ROOT, 'screenshots')];
  const overlaps = (a: string, b: string) => {
    const rel = relative(a, b);
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  };
  // Refuse an output dir that is, contains, or sits inside a source tree: clearing it would delete the sources.
  if (resolve(REPO_ROOT) === outputRoot || sourceRoots.some((src) => overlaps(src, outputRoot) || overlaps(outputRoot, src))) {
    console.error(`SPELLSMITH packaging refused: MAKEFUN_OUTPUT_DIR (${outputRoot}) overlaps the repository's game/ or screenshots/.`);
    process.exitCode = 1;
    return;
  }

  ensureOutputDirectory(OUTPUT_DIR);

  const srcGame = join(REPO_ROOT, 'game');
  const dstGame = join(OUTPUT_DIR, 'game');
  const srcShots = join(REPO_ROOT, 'screenshots');
  const dstShots = join(OUTPUT_DIR, 'screenshots');
  const dstDossier = join(OUTPUT_DIR, 'dossier.json');

  clearTargetEntry(dstGame);
  clearTargetEntry(dstShots);
  clearTargetEntry(dstDossier);

  copyDirectoryClean(srcGame, dstGame);

  if (existsSync(srcShots)) {
    copyDirectoryClean(srcShots, dstShots);
  } else {
    mkdirSync(dstShots, { recursive: true, mode: 0o755 });
    chmodSync(dstShots, 0o755);
  }

  try {
    const dossierBytes = buildDossier(OUTPUT_DIR, GATE_CAPS);
    writeFileSync(dstDossier, dossierBytes, { mode: 0o644 });
    chmodSync(dstDossier, 0o644);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`SPELLSMITH packaging failed [${err.limit ?? 'dossier'}]: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

runSubmissionPackager();
