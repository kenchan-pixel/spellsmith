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
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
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

function physicalPath(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  if (parent === path) throw new Error(`Output filesystem root is unavailable: ${path}`);
  return join(physicalPath(parent), basename(path));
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
  const outputRoot = physicalPath(resolve(OUTPUT_DIR));
  const repoRoot = realpathSync(REPO_ROOT);
  const contains = (a: string, b: string) => {
    const rel = relative(a, b);
    return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
  };
  const overlapsRepo = (path: string) => contains(repoRoot, path) || contains(path, repoRoot);
  const targets = ['game', 'screenshots', 'dossier.json'].map((entry) => join(outputRoot, entry));
  if (overlapsRepo(outputRoot) || targets.some((target) => overlapsRepo(physicalPath(target)))) {
    console.error(`SPELLSMITH packaging refused: MAKEFUN_OUTPUT_DIR (${outputRoot}) overlaps the repository.`);
    process.exitCode = 1;
    return;
  }

  ensureOutputDirectory(outputRoot);

  const srcGame = join(REPO_ROOT, 'game');
  const [dstGame, dstShots, dstDossier] = targets;
  const srcShots = join(REPO_ROOT, 'screenshots');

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
    const dossierBytes = buildDossier(outputRoot, GATE_CAPS);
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
