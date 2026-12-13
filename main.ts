// Emberfall Tactics — entrypoint (Node 22, standard library only).
// The playable game is plain static files under game/ (index.html, app.css,
// app.js): a complete turn-based tactics battle against the Ashen Legion AI,
// playable offline in desktop Chrome with mouse and keyboard. This program
// hands the entry in: it copies game/ and screenshots/ to the output
// directory and writes dossier.json there for the judge, using the vendored
// make.fun library in vendor/makefun-game.ts.
//
// Play locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps for this bounty (kit reference/gate.json, mirrored in the
// starter): the dossier text budget is 160 KiB; at most 4 screenshots of at
// most 256 KiB each; game/ may hold at most 993 entries totalling 48 MiB with
// no path longer than 1000 bytes. Only text_max_bytes shapes the dossier
// bytes — the rest simply refuse an entry the scorer would refuse anyway, so
// a local run fails here instead of after submission.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${Buffer.byteLength(dossier)} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at the first refusal it meets; the grader keeps a
  // run's output from us, so print every refusal we can find locally, each
  // with the path and the cap it breaks, then fail the run.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- refusal diagnostics: list every cap/rule the copied tree breaks ----

const fmt = (v: number): string => v.toLocaleString('en-US');

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Walk game/ the way buildDossier does and note each broken cap. */
function gameRefusals(dir: string, caps: DossierCaps, found: string[]): void {
  const root = join(dir, 'game');
  if (!isDir(root)) {
    found.push('dossier: game/ is missing or not a directory (static files, index.html at its root)');
    return;
  }
  const maxEntries = caps.game_max_files ?? Infinity;
  const maxBytes = caps.game_max_bytes ?? Infinity;
  const maxPath = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;
  let entries = 0;
  let total = 0;
  let indexBytes: number | undefined;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let listing;
    try {
      listing = readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true });
    } catch {
      found.push(`dossier: game/${rel === '' ? '' : rel + '/'} cannot be read`);
      continue;
    }
    for (const entry of listing) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries++;
      const pathBytes = Buffer.byteLength(path);
      if (pathBytes > maxPath) {
        found.push(`dossier cap: game/${path} is a path of ${fmt(pathBytes)} bytes (max ${fmt(maxPath)})`);
      }
      const st = lstatSync(join(root, path));
      if (st.isDirectory()) {
        if (path === 'index.html') found.push('dossier: game/index.html is a directory, not the page');
        stack.push(path);
      } else if (st.isFile()) {
        total += st.size;
        if (path === 'index.html') indexBytes = st.size;
      } else {
        found.push(`dossier: game/${path} is a link or special file (plain files and directories only)`);
      }
    }
  }
  if (entries > maxEntries) found.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(maxEntries)})`);
  if (total > maxBytes) found.push(`dossier cap: game/ files come to ${fmt(total)} bytes (max ${fmt(maxBytes)})`);
  if (indexBytes === undefined) found.push('dossier: game/index.html is missing (the page a browser opens, at game/ root)');
  else if (indexBytes > INDEX_HTML_MAX_BYTES) {
    found.push(`dossier cap: game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }
}

/** Check screenshots/: count, size, name shape, and PNG/JPEG magic bytes. */
function screenshotRefusals(dir: string, caps: DossierCaps, found: string[]): void {
  const root = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(root)) {
    found.push('dossier: screenshots/ is missing or not a directory (PNG/JPEG shots, first by name is the cover)');
    return;
  }
  const shots = readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: names are letters, digits and . _ -, 1-128 chars, not starting with . or -`);
    }
    const bytes = lstatSync(join(root, name)).size;
    if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
    const head = Buffer.alloc(8);
    const fd = openSync(join(root, name), 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
  }
}

/** Full stderr report when buildDossier refuses: every reason, then its words. */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  try {
    gameRefusals(dir, caps, found);
    screenshotRefusals(dir, caps, found);
  } catch {
    // A file vanished mid-walk; buildDossier's own message still names it.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  const noun = found.length === 1 ? '1 reason' : `${found.length} reasons`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${noun}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
