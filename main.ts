// NEON SWARM: Overcharge — the entry program.
//
// The entry is a folder of static files, not a build: game/index.html plus the ES modules under
// game/src/, which a browser loads straight off disk with no bundler, no library and no network
// request. So this program does not compile or generate the game. It has exactly two jobs:
//
//   1. put game/ and screenshots/ where the grader looks (the output directory);
//   2. write dossier.json there — the file the judge reads — using the vendored make.fun library.
//
// Everything it needs is in Node's standard library. Node 22 runs this file directly.
//
// The grader's own invocation, which is also how to reproduce its result locally:
//   cd / && MAKEFUN_OUTPUT_DIR=/tmp/out node /path/to/entries/arcade/main.ts
// and, from this directory, with no environment set, it writes /output:
//   node main.ts
// To look at the game in a browser instead, `node serve.ts` serves this same game/ folder.
//
// The one rule this file must never break: the output directory is the grader's mount point. It is
// created if absent and written into, but never removed, renamed or chmodded — clearing it, even
// with good intentions, is what breaks a run.

import {
  DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES,
  buildDossier, type DossierCaps,
} from './vendor/makefun-game.ts';
import { mkdirSync, readdirSync, openSync, readFileSync, readSync, closeSync, chmodSync, lstatSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** This file's own directory: everything is resolved from here, never from the process's cwd. */
const ENTRY_DIR = dirname(fileURLToPath(import.meta.url));

/** Where the grader mounts its writable output; a bare local run falls back to /output. */
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/**
 * The scorer's caps, copied from its gate. text_max_bytes is the one that shapes the dossier's
 * text; the rest are here so this program refuses an entry the scorer would refuse, at the moment
 * it is built rather than after it has been submitted and scored.
 *
 *   text        160 KiB of dossier text
 *   stills      4 images, 256 KiB each
 *   game/       993 entries, 48 MiB in total, 1000-byte paths
 */
const KIB = 1024;
const CAPS: DossierCaps = {
  text_max_bytes: 160 * KIB,
  screenshots: { max: 4, max_bytes: 256 * KIB },
  game_max_files: 993,
  game_max_bytes: 48 * KIB * KIB,
  game_path_max_bytes: 1000,
};

/** Written files are world-readable, directories traversable: the grader reads as another user. */
const FILE_MODE = 0o644;
const DIR_MODE = 0o755;

/**
 * Force a path's mode. `writeFileSync`'s `mode` and `mkdirSync`'s are masked by the process umask,
 * so a shell running under 0007 would leave a 0600 file that only its author can read — fine for
 * this program, unreadable for the grader. chmod is not masked, so it is the only reliable way to
 * say "0644" and mean it.
 */
function pinMode(path: string, mode: number): void {
  try {
    chmodSync(path, mode);
  } catch {
    // A filesystem that will not take a chmod: the file is still written, just at the umask's mode.
  }
}

/**
 * Copy one directory tree into `destRoot`, creating it. Modes are pinned rather than inherited from
 * the source or from whatever umask this shell happens to run under.
 * Returns the paths it wrote, relative to `destRoot`.
 */
function mirror(fromDir: string, destRoot: string): string[] {
  const written: string[] = [];
  mkdirSync(destRoot, { recursive: true, mode: DIR_MODE });
  pinMode(destRoot, DIR_MODE);
  const pending: string[] = [''];
  while (pending.length > 0) {
    const rel = pending.pop() as string;
    const here = rel === '' ? fromDir : join(fromDir, rel);
    for (const entry of readdirSync(here, { withFileTypes: true })) {
      const childRel = rel === '' ? entry.name : join(rel, entry.name);
      const source = join(fromDir, childRel);
      const target = join(destRoot, childRel);
      if (entry.isDirectory()) {
        mkdirSync(target, { recursive: true, mode: DIR_MODE });
        pinMode(target, DIR_MODE);
        pending.push(childRel);
      } else if (entry.isFile()) {
        mkdirSync(dirname(target), { recursive: true, mode: DIR_MODE });
        writeFileSync(target, readFileSync(source), { mode: FILE_MODE });
        pinMode(target, FILE_MODE);
        written.push(childRel.split(sep).join('/'));
      }
      // Anything else in the tree is deliberately skipped: the dossier refuses links anyway.
    }
  }
  return written;
}

/** Put the static entry beside the script into the output directory. */
function placeEntry(): { game: string[]; shots: string[] } {
  mkdirSync(OUTPUT_DIR, { recursive: true, mode: DIR_MODE });
  pinMode(OUTPUT_DIR, DIR_MODE);
  const game = mirror(join(ENTRY_DIR, 'game'), join(OUTPUT_DIR, 'game'));
  // screenshots/ is created even when empty, so buildDossier names the real problem — no image —
  // instead of reporting a missing directory this program could have made.
  mkdirSync(join(OUTPUT_DIR, 'screenshots'), { recursive: true, mode: DIR_MODE });
  pinMode(join(OUTPUT_DIR, 'screenshots'), DIR_MODE);
  const shots = mirror(join(ENTRY_DIR, 'screenshots'), join(OUTPUT_DIR, 'screenshots'));
  return { game, shots };
}

/** A plain file's size, or null when the path is not a plain file. */
function sizeOf(path: string): number | null {
  try {
    const info = statSync(path, { throwIfNoEntry: false });
    return info !== undefined && info.isFile() ? info.size : null;
  } catch {
    return null;
  }
}

/** Is this a directory? False for a missing path, a file, or a link to somewhere unreadable. */
function isDir(path: string): boolean {
  try {
    return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
  } catch {
    return false;
  }
}

/** The first few bytes of a file, to tell a PNG or a JPEG from something mislabelled. */
function headBytes(path: string, count: number): Buffer {
  const buf = Buffer.alloc(count);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, buf, 0, count, 0);
  } finally {
    closeSync(fd);
  }
  return buf;
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** The characters a screenshot file name may use, per the scorer. */
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** 1234567 -> "1,234,567": the report reads numbers a human can scan. */
const group = (value: number): string => value.toLocaleString('en-US');

/**
 * Every reason the scorer would refuse this output, one line each, with the path and the cap it
 * breaks. buildDossier throws at the first refusal it meets, which is right for a gate and useless
 * as a report, so this walk is written to keep going and name them all.
 *
 * It looks only at directory listings, file sizes and each screenshot's first bytes; it never
 * reads the game's source.
 */
function refusals(root: string, kind: 'game' | 'app', caps: DossierCaps): string[] {
  const lines: string[] = [];
  const capOf = (suffix: string): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${kind}_${suffix}`];

  const treeDir = join(root, kind);
  const maxPaths = capOf('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  const maxFiles = capOf('max_files') ?? Number.POSITIVE_INFINITY;
  const maxTreeBytes = capOf('max_bytes') ?? Number.POSITIVE_INFINITY;

  if (!isDir(treeDir)) {
    lines.push(`dossier: ${kind}/ is not a directory (it is the static game, its index.html at the root)`);
  } else {
    // Walk the tree once. A file, a directory or a link each count as an entry; only plain files
    // add to the byte total.
    const stack: string[] = [''];
    const files: Array<{ rel: string; bytes: number }> = [];
    const dirNames: string[] = [];
    const overlongPaths: string[] = [];
    const perTop = new Map<string, number>();
    let totalEntries = 0;

    while (stack.length > 0) {
      const rel = stack.pop() as string;
      const abs = rel === '' ? treeDir : join(treeDir, rel);
      const shown = rel === '' ? `${kind}/` : `${kind}/${rel.split(sep).join('/')}/`;
      let entriesHere;
      try {
        entriesHere = readdirSync(abs, { withFileTypes: true });
      } catch {
        lines.push(`dossier: ${shown} cannot be read`);
        continue;
      }
      for (const entry of entriesHere) {
        const childRel = rel === '' ? entry.name : join(rel, entry.name);
        const childAbs = join(treeDir, childRel);
        const normalised = childRel.split(sep).join('/');
        const asBytes = Buffer.byteLength(normalised);
        if (asBytes > maxPaths) {
          overlongPaths.push(`dossier cap: ${kind}/${normalised} is a ${group(asBytes)}-byte path (max ${group(maxPaths)})`);
        }
        totalEntries += 1;
        let info;
        try {
          // lstat, not stat: a link is refused on its own account, so it must be seen as a link
          // rather than as whatever it points at.
          info = lstatSync(childAbs, { throwIfNoEntry: false });
        } catch {
          info = undefined;
        }
        if (info === undefined) {
          lines.push(`dossier: ${kind}/${normalised} cannot be read`);
        } else if (info.isDirectory()) {
          dirNames.push(normalised);
          stack.push(childRel);
        } else if (info.isFile()) {
          files.push({ rel: normalised, bytes: info.size });
        } else {
          lines.push(`dossier: ${kind}/${normalised} is a link or a special file (${kind}/ holds plain files and directories)`);
        }
        if (rel !== '') {
          const top = normalised.split('/')[0] as string;
          perTop.set(top, (perTop.get(top) ?? 0) + 1);
        }
      }
    }

    lines.push(...overlongPaths.slice(0, 5));
    const extraLong = overlongPaths.length - 5;
    if (extraLong > 0) {
      lines.push(`dossier cap: ... and ${group(extraLong)} more ${kind}/ paths over ${group(maxPaths)} bytes`);
    }
    if (totalEntries > maxFiles) {
      const worst = [...perTop.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([top, count]) => `${kind}/${top}/ (${group(count)})`);
      lines.push(`dossier cap: ${kind}/ holds ${group(totalEntries)} entries (max ${group(maxFiles)})${worst.length > 0 ? `; the fullest: ${worst.join(', ')}` : ''}`);
    }
    const bytes = files.reduce((sum, file) => sum + file.bytes, 0);
    if (bytes > maxTreeBytes) {
      const biggest = [...files]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((file) => `${kind}/${file.rel} (${group(file.bytes)} bytes)`);
      lines.push(`dossier cap: ${kind}/ files total ${group(bytes)} bytes (max ${group(maxTreeBytes)}); the largest: ${biggest.join(', ')}`);
    }

    const page = files.find((file) => file.rel === 'index.html');
    if (dirNames.includes('index.html')) lines.push(`dossier: ${kind}/index.html is a directory, not the page`);
    else if (page === undefined) lines.push(`dossier: ${kind}/index.html is absent (the page a browser opens, at the root of ${kind}/)`);
    else if (page.bytes > INDEX_HTML_MAX_BYTES) lines.push(`dossier cap: ${kind}/index.html is ${group(page.bytes)} bytes (max ${group(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: plain files, names not starting with a dot, read in name order.
  const shotsDir = join(root, 'screenshots');
  const allowedShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const allowedBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    lines.push('dossier: screenshots/ is not a directory (it holds the PNG or JPEG stills, the first by name being the cover)');
  } else {
    let names: string[] = [];
    try {
      names = readdirSync(shotsDir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
        .map((entry) => entry.name)
        .sort();
    } catch {
      lines.push('dossier: screenshots/ cannot be read');
    }
    if (names.length === 0) lines.push('dossier: screenshots/ holds no still (the first by name is the cover)');
    if (names.length > allowedShots) {
      lines.push(`dossier cap: screenshots/ holds ${group(names.length)} stills (max ${group(allowedShots)}): ${names.join(', ')}`);
    }
    for (const name of names) {
      const shotPath = join(shotsDir, name);
      if (!SHOT_NAME.test(name)) {
        lines.push(`dossier: screenshots/${name} breaks the file-name rule (letters, digits and . _ -, 1 to 128 characters, not starting with . or -)`);
      }
      const bytes = sizeOf(shotPath);
      if (bytes !== null && bytes > allowedBytes) {
        lines.push(`dossier cap: screenshots/${name} is ${group(bytes)} bytes (max ${group(allowedBytes)})`);
      }
      if (bytes !== null) {
        let head: Buffer | null = null;
        try {
          head = headBytes(shotPath, 8);
        } catch {
          lines.push(`dossier: screenshots/${name} cannot be read`);
        }
        const isPng = head !== null && head.equals(PNG_MAGIC);
        const isJpeg = head !== null && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
        if (head !== null && !isPng && !isJpeg) {
          lines.push(`dossier: screenshots/${name} is neither PNG nor JPEG (screenshots/ holds the stills only; keep notes elsewhere)`);
        }
      }
    }
  }

  return lines;
}
/** The stderr report for a refused entry: every reason found, then buildDossier's own account. */
function refusalText(root: string, kind: 'game' | 'app', caps: DossierCaps, error: Error): string {
  let reasons: string[] = [];
  try {
    reasons = refusals(root, kind, caps);
  } catch {
    // A path that vanished mid-walk: buildDossier's message below still says what it refused.
  }
  if (reasons.length === 0) {
    return `main.ts: dossier.json not written — ${error.message}`;
  }
  const count = reasons.length === 1 ? '1 reason' : `${reasons.length} reasons`;
  return [
    `main.ts: dossier.json not written — buildDossier refuses this entry (${count}):`,
    ...reasons.map((line) => `  ${line}`),
    `(buildDossier stopped at the first: ${error.message})`,
  ].join('\n');
}

/** The whole program: place the static entry, then write the dossier the judge reads. */
function main(): void {
  const placed = placeEntry();
  try {
    const dossier = buildDossier(OUTPUT_DIR, CAPS);
    const dossierPath = join(OUTPUT_DIR, 'dossier.json');
    writeFileSync(dossierPath, dossier, { mode: FILE_MODE });
    pinMode(dossierPath, FILE_MODE);
    console.log(`main.ts: ${placed.game.length} game files and ${placed.shots.length} stills in ${OUTPUT_DIR}; dossier.json ${group(dossier.byteLength)} bytes.`);
  } catch (error) {
    if (!(error instanceof DossierError)) throw error;
    console.error(refusalText(OUTPUT_DIR, 'game', CAPS, error));
    process.exitCode = 1;
  }
}

main();
