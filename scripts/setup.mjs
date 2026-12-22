// Install, update, uninstall or restore this setup in a Claude Code config folder.
// Run it through install.ps1 or install.sh, or directly: node scripts/setup.mjs --help
//
// Principles: show the plan first, back up every file before changing it, merge
// instead of overwriting, and record what was added so uninstall removes only that.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BLOCK_START = '<!-- ia-setup:start (managed by the installer; put your own text outside this block) -->';
const BLOCK_END = '<!-- ia-setup:end -->';
const BLOCK = /<!-- ia-setup:start[^\n]*-->[\s\S]*?<!-- ia-setup:end -->/;

const HELP = `Usage: install.sh [options]        (Windows: install.ps1, same names, e.g. -DryRun)

  (no option)          install or update, after showing the plan and asking
  --dry-run            show the plan and change nothing
  --yes                do not ask for confirmation
  --with a,b           also install these optional packs (remembered for next time)
  --without a,b        remove these optional packs
  --list               list the optional packs
  --uninstall          remove what this setup added, keep everything else
  --restore [NAME]     put the files back exactly as they were in a backup
                       (default: from before the last first-time install)
  --list-backups       list the backups
  --target DIR         config folder (default: CLAUDE_CONFIG_DIR or ~/.claude)`;

class SetupError extends Error {}
const fail = (message) => { throw new SetupError(message); };
const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const readIf = (file) => {
  try { return fs.readFileSync(file); } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
};
const parseJson = (text, name) => {
  try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) {
    return fail(`${name} is not valid JSON (${e.message}). Fix it first; nothing was changed.`);
  }
};
const walk = (dir, base = dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : [])
  .filter((e) => !e.name.startsWith('.'))
  .flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  });

// ---------- what this repository provides ----------

// Installable packs hold a files/ folder or a settings.json; others are guides.
function listPacks() {
  return fs.readdirSync(path.join(REPO, 'optional')).sort().map((name) => {
    const dir = path.join(REPO, 'optional', name);
    const installable = fs.existsSync(path.join(dir, 'files')) || fs.existsSync(path.join(dir, 'settings.json'));
    return { name, dir, installable };
  });
}

function loadPayload(packNames, target) {
  const core = path.join(REPO, 'claude');
  const files = new Map(walk(core).filter((f) => f !== 'CLAUDE.md' && f !== 'settings.json')
    .map((f) => [f, path.join(core, f)]));
  const settings = [path.join(core, 'settings.json')];
  for (const pack of listPacks().filter((p) => packNames.includes(p.name))) {
    for (const f of walk(path.join(pack.dir, 'files'))) files.set(f, path.join(pack.dir, 'files', f));
    if (fs.existsSync(path.join(pack.dir, 'settings.json'))) settings.push(path.join(pack.dir, 'settings.json'));
  }
  const folder = target.split(path.sep).join('/');
  return {
    files,
    memory: fs.readFileSync(path.join(core, 'CLAUDE.md'), 'utf8').replace(/\r\n/g, '\n').trim(),
    items: settings.flatMap((file) => toItems(
      JSON.parse(fs.readFileSync(file, 'utf8'), (k, v) => (typeof v === 'string' ? v.replaceAll('{{CLAUDE_DIR}}', folder) : v)))),
  };
}

// Flatten settings into { path, value } items. Array members become one item each
// ("list"), so they can be merged into, and removed from, the user's own lists.
function toItems(node, trail = []) {
  return Object.entries(node).flatMap(([key, value]) => {
    const here = [...trail, key];
    if (Array.isArray(value)) return value.map((v) => ({ path: here, list: true, value: v }));
    return isObject(value) ? toItems(value, here) : [{ path: here, list: false, value }];
  });
}

// ---------- settings.json merge ----------

const same = (a, b) => isDeepStrictEqual(a, b);

function parentOf(settings, item, created) {
  let node = settings;
  const steps = item.list ? item.path : item.path.slice(0, -1);
  steps.forEach((key, i) => {
    const wantsArray = item.list && i === steps.length - 1;
    if (!Object.hasOwn(node, key)) {
      if (!created) { node = undefined; return; }
      node[key] = wantsArray ? [] : {};
      created.push(steps.slice(0, i + 1));
    }
    const next = node[key];
    if (wantsArray ? !Array.isArray(next) : !isObject(next)) {
      fail(`settings.json: "${steps.slice(0, i + 1).join('.')}" has an unexpected type. Fix it first; nothing was changed.`);
    }
    node = next;
  });
  return node;
}

function removeItems(settings, items) {
  const removed = [];
  for (const item of items) {
    let node = settings;
    const steps = item.list ? item.path : item.path.slice(0, -1);
    for (const key of steps) node = node?.[key];
    if (item.list && Array.isArray(node)) {
      const at = node.findIndex((v) => same(v, item.value));
      if (at !== -1) { node.splice(at, 1); removed.push(item); }
    } else if (!item.list && isObject(node) && same(node[item.path.at(-1)], item.value)) {
      delete node[item.path.at(-1)];
      removed.push(item);
    }
  }
  return removed;
}

// Drop the containers we created, deepest first, when nothing is left in them.
function pruneCreated(settings, created) {
  return [...created].sort((a, b) => b.length - a.length).filter((steps) => {
    const parent = steps.slice(0, -1).reduce((n, k) => n?.[k], settings);
    const value = parent?.[steps.at(-1)];
    if (value === undefined) return false;
    if (Object.keys(value).length) return true;
    delete parent[steps.at(-1)];
    return false;
  });
}

function mergeSettings(settings, items, previous) {
  const stale = previous.items.filter((old) => !items.some((i) => same(i, old)));
  const removed = removeItems(settings, stale);
  const created = [...previous.created];
  const owned = [];
  const added = [];
  const kept = [];
  for (const item of items) {
    const parent = parentOf(settings, item, created);
    const wasOurs = previous.items.some((old) => same(old, item));
    const key = item.path.at(-1);
    if (item.list ? parent.some((v) => same(v, item.value)) : Object.hasOwn(parent, key)) {
      if (wasOurs) owned.push(item);
      else if (!item.list && !same(parent[key], item.value)) kept.push(item);
      continue;
    }
    if (item.list) parent.push(item.value); else parent[key] = item.value;
    owned.push(item);
    added.push(item);
  }
  return { added, removed, kept, state: { items: owned, created: pruneCreated(settings, created) } };
}

// Write JSON the way the user's file was written: indent, line ends, last newline.
function formatLike(original, value) {
  const indent = original?.match(/^\uFEFF?\s*\{\r?\n([ \t]+)/)?.[1] ?? '  ';
  let text = JSON.stringify(value, null, indent);
  if (!original || /\n$/.test(original)) text += '\n';
  if (original?.startsWith('\uFEFF')) text = `\uFEFF${text}`;
  return original?.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text;
}

// ---------- CLAUDE.md block ----------

function checkMarkers(text) {
  const starts = text.split('<!-- ia-setup:start').length - 1;
  const ends = text.split(BLOCK_END).length - 1;
  if (starts !== ends || starts > 1 || (starts === 1 && !BLOCK.test(text))) {
    fail('CLAUDE.md: the ia-setup markers are damaged. Remove them by hand first; nothing was changed.');
  }
}

function putBlock(original, body) {
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const block = [BLOCK_START, body, BLOCK_END].join('\n').replace(/\n/g, eol);
  if (BLOCK.test(original)) return { text: original.replace(BLOCK, () => block), gap: null };
  const gap = original === '' ? '' : original.endsWith('\n') ? eol : eol + eol;
  return { text: original + gap + block + eol, gap };
}

function dropBlock(original, gap) {
  const at = original.search(BLOCK);
  if (at === -1) return original;
  let before = original.slice(0, at);
  const after = original.slice(at).replace(BLOCK, '').replace(/^\r?\n/, '');
  if (gap && before.endsWith(gap)) before = before.slice(0, -gap.length);
  return before + after;
}

// ---------- plan ----------

const EMPTY = { version: 1, packs: [], files: {}, settings: { items: [], created: [] }, gap: '' };

function loadState(target) {
  const raw = readIf(path.join(target, 'ia-setup', 'state.json'));
  return raw ? parseJson(raw.toString('utf8'), 'ia-setup/state.json') : null;
}

// A plan lists writes ({ rel, data }, data null = delete) plus notes for the user.
function planInstall(target, packs, uninstall) {
  const previous = loadState(target) ?? EMPTY;
  const payload = uninstall ? { files: new Map(), memory: null, items: [] } : loadPayload(packs, target);
  const writes = [];
  const lines = [];
  const warnings = [];
  const state = { version: 1, packs, files: {}, settings: null, gap: previous.gap };

  const settingsRaw = readIf(path.join(target, 'settings.json'))?.toString('utf8') ?? null;
  const settings = settingsRaw?.trim() ? parseJson(settingsRaw, 'settings.json') : {};
  if (!isObject(settings)) fail('settings.json is not a JSON object. Fix it first; nothing was changed.');
  const merged = mergeSettings(settings, payload.items, previous.settings);
  state.settings = merged.state;
  state.ownsSettings = settingsRaw === null ? true : Boolean(previous.ownsSettings);
  if (merged.added.length || merged.removed.length) {
    const empty = uninstall && previous.ownsSettings && !Object.keys(settings).length;
    writes.push({ rel: 'settings.json', data: empty ? null : Buffer.from(formatLike(settingsRaw, settings)) });
    lines.push(`${empty ? 'delete' : settingsRaw === null ? 'create' : 'merge '} settings.json`);
    for (const [sign, items] of [['+', merged.added], ['-', merged.removed]]) {
      for (const i of items) lines.push(`         ${sign} ${i.path.join('.')}: ${typeof i.value === 'string' ? i.value : describeHook(i.value)}`);
    }
  }
  for (const item of merged.kept) warnings.push(`settings.json: kept your own value for ${item.path.join('.')}`);

  const memoryRaw = readIf(path.join(target, 'CLAUDE.md'))?.toString('utf8') ?? null;
  checkMarkers(memoryRaw ?? '');
  state.ownsMemory = memoryRaw === null ? true : Boolean(previous.ownsMemory);
  let memory = memoryRaw ?? '';
  if (uninstall) memory = dropBlock(memory, previous.gap);
  else {
    const put = putBlock(memory, payload.memory);
    memory = put.text;
    if (put.gap !== null) state.gap = put.gap;
  }
  if (memory !== (memoryRaw ?? '')) {
    const empty = uninstall && previous.ownsMemory && !memory.trim();
    writes.push({ rel: 'CLAUDE.md', data: empty ? null : Buffer.from(memory) });
    lines.push(`${empty ? 'delete' : memoryRaw === null ? 'create' : 'merge '} CLAUDE.md (only the marked ia-setup block)`);
  }

  for (const [rel, source] of payload.files) {
    const data = fs.readFileSync(source);
    const current = readIf(path.join(target, rel));
    const known = previous.files[rel];
    if (current && !current.equals(data) && sha(current) !== known) {
      warnings.push(`${rel}: ${known ? 'you changed this file' : 'a different file already exists'}, so it was left alone. Move it away and run again to get this version.`);
      if (known) state.files[rel] = known;
      continue;
    }
    // A file that was already there, identical, stays the user's.
    if (current?.equals(data)) { if (known) state.files[rel] = sha(data); continue; }
    state.files[rel] = sha(data);
    writes.push({ rel, data });
    lines.push(`${current ? 'update' : 'create'} ${rel}`);
  }
  for (const [rel, known] of Object.entries(previous.files)) {
    if (payload.files.has(rel)) continue;
    const current = readIf(path.join(target, rel));
    if (!current) continue;
    if (sha(current) !== known) { warnings.push(`${rel}: you changed this file, so it was left in place.`); continue; }
    writes.push({ rel, data: null });
    lines.push(`delete ${rel}`);
  }
  return { writes, lines, warnings, state: uninstall ? null : state };
}

const describeHook = (group) => `hook on ${group.matcher ?? 'all'}: ${(group.hooks ?? [])
  .map((h) => [h.command, ...(h.args ?? [])].join(' ')).join('; ')}`;

// ---------- backups ----------

const backupRoot = (target) => path.join(target, 'ia-setup', 'backups');
const listBackups = (target) => (fs.existsSync(backupRoot(target)) ? fs.readdirSync(backupRoot(target)) : [])
  .filter((n) => fs.existsSync(path.join(backupRoot(target), n, 'backup.json'))).sort();

function planRestore(target, name) {
  const names = listBackups(target);
  if (!names.length) fail(`No backup found in ${backupRoot(target)}.`);
  const read = (n) => parseJson(fs.readFileSync(path.join(backupRoot(target), n, 'backup.json'), 'utf8'), `${n}/backup.json`);
  // Default: the last time this setup was installed on a folder that did not have it.
  const isFirstInstall = (n) => read(n).action === 'install' && read(n).files.some((f) => f.rel === 'ia-setup/state.json' && !f.existed);
  const chosen = name || names.filter(isFirstInstall).at(-1) || names[0];
  if (!names.includes(chosen)) fail(`No backup named "${chosen}". Available: ${names.join(', ')}`);
  // Files first touched by a later run did not change before it, so the earliest
  // record at or after the chosen backup tells what each file was at that time.
  const wanted = new Map();
  for (const n of names.slice(names.indexOf(chosen))) {
    for (const { rel, existed } of read(n).files) {
      if (!wanted.has(rel)) wanted.set(rel, existed ? fs.readFileSync(path.join(backupRoot(target), n, 'files', rel)) : null);
    }
  }
  const writes = [];
  const lines = [`restore from backup ${chosen}`];
  for (const [rel, data] of wanted) {
    const current = readIf(path.join(target, rel));
    if (data ? current?.equals(data) : !current) continue;
    writes.push({ rel, data });
    lines.push(`${data ? 'put back' : 'delete'} ${rel}`);
  }
  return { writes, lines, warnings: ['Changes made to these files after that backup will be undone. The current versions are backed up first.'] };
}

function backUp(target, action, writes) {
  const base = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  let name = base;
  for (let n = 2; fs.existsSync(path.join(backupRoot(target), name)); n++) name = `${base}-${String(n).padStart(2, '0')}`;
  const dir = path.join(backupRoot(target), name);
  fs.mkdirSync(path.join(dir, 'files'), { recursive: true, mode: 0o700 });
  const files = [];
  // The state file is backed up too, so a restore also restores what we think we own.
  for (const rel of [...writes.map((w) => w.rel), 'ia-setup/state.json']) {
    const data = readIf(path.join(target, rel));
    if (data) {
      const to = path.join(dir, 'files', rel);
      fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 });
      fs.writeFileSync(to, data, { mode: 0o600 });
    }
    files.push({ rel, existed: Boolean(data) });
  }
  fs.writeFileSync(path.join(dir, 'backup.json'), `${JSON.stringify({ created: new Date().toISOString(), action, files }, null, 2)}\n`);
  return dir;
}

// ---------- apply ----------

function writeFile(target, rel, data) {
  let file = path.join(target, rel);
  if (data === null) {
    fs.rmSync(file, { force: true });
    // Remove folders this left empty, never the config folder itself.
    for (let dir = path.dirname(file); dir !== target && dir.startsWith(target + path.sep); dir = path.dirname(dir)) {
      try { fs.rmdirSync(dir); } catch { break; }
    }
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let mode = rel === 'settings.json' ? 0o600 : 0o644;
  // Follow a symlink (dotfiles repositories) instead of replacing it.
  if (fs.existsSync(file)) { file = fs.realpathSync(file); mode = fs.statSync(file).mode & 0o777; }
  const temp = `${file}.ia-setup-tmp`;
  fs.writeFileSync(temp, data, { mode });
  fs.renameSync(temp, file);
}

async function confirm(question) {
  if (!process.stdin.isTTY) fail('Not running in a terminal, so nothing was changed. Add --yes to apply this plan.');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return /^(y|yes|o|oui)$/i.test(answer.trim());
}

const names = (list) => (list ?? []).flatMap((v) => v.split(',')).map((v) => v.trim()).filter(Boolean);

async function main(argv) {
  // --restore may stand alone: give it an empty value.
  const args = argv.flatMap((a, i) => (a === '--restore' && (!argv[i + 1] || argv[i + 1].startsWith('--')) ? ['--restore='] : [a]));
  let o;
  try {
    ({ values: o } = parseArgs({ args, options: {
      'dry-run': { type: 'boolean' }, yes: { type: 'boolean', short: 'y' }, help: { type: 'boolean', short: 'h' },
      with: { type: 'string', multiple: true }, without: { type: 'string', multiple: true },
      list: { type: 'boolean' }, 'list-backups': { type: 'boolean' },
      uninstall: { type: 'boolean' }, restore: { type: 'string' }, target: { type: 'string' },
    } }));
  } catch (e) { fail(`${e.message}\n\n${HELP}`); }
  if (o.help) return console.log(HELP);

  const packs = listPacks();
  if (o.list) {
    for (const p of packs) console.log(`${p.name.padEnd(18)} ${p.installable ? `--with ${p.name}` : 'guide only'}   optional/${p.name}/README.md`);
    return;
  }
  const target = path.resolve(o.target || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'));
  if (o['list-backups']) return console.log(listBackups(target).join('\n') || 'No backup yet.');
  if (o.uninstall && o.restore !== undefined) fail('Use either --uninstall or --restore, not both.');

  const installable = packs.filter((p) => p.installable).map((p) => p.name);
  for (const name of [...names(o.with), ...names(o.without)]) {
    if (!installable.includes(name)) {
      fail(packs.some((p) => p.name === name)
        ? `"${name}" is a guide, not something to install. Read optional/${name}/README.md.`
        : `Unknown pack "${name}". Available: ${installable.join(', ')}`);
    }
  }

  let plan;
  if (o.restore !== undefined) plan = planRestore(target, o.restore);
  else {
    const previous = loadState(target);
    if (o.uninstall && !previous) return console.log(`Nothing to uninstall in ${target}.`);
    const chosen = new Set([...(previous?.packs ?? []).filter((p) => installable.includes(p)), ...names(o.with)]);
    for (const name of names(o.without)) chosen.delete(name);
    plan = planInstall(target, o.uninstall ? [] : [...chosen].sort(), Boolean(o.uninstall));
  }

  console.log(`Config folder: ${target}\n`);
  for (const line of plan.lines) console.log(`  ${line}`);
  for (const w of plan.warnings) console.log(`  note: ${w}`);
  const stateFile = path.join(target, 'ia-setup', 'state.json');
  if (!plan.writes.length) {
    if (o.uninstall && !o['dry-run']) fs.rmSync(stateFile, { force: true });
    return console.log('Already up to date. Nothing to change.');
  }
  if (o['dry-run']) return console.log('\nDry run: nothing was changed.');
  if (!o.yes && !(await confirm('\nApply these changes? [y/N] '))) return console.log('Cancelled. Nothing was changed.');

  const action = o.restore !== undefined ? 'restore' : o.uninstall ? 'uninstall' : 'install';
  const backup = backUp(target, action, plan.writes);
  for (const { rel, data } of plan.writes) writeFile(target, rel, data);
  if (plan.state) writeFile(target, 'ia-setup/state.json', `${JSON.stringify(plan.state, null, 2)}\n`);
  else if (o.uninstall) fs.rmSync(stateFile, { force: true });
  console.log(`\nDone. Backup: ${backup}\nRestart Claude Code to load the changes.`);
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e instanceof SetupError ? `Error: ${e.message}` : e);
  process.exitCode = 1;
});
