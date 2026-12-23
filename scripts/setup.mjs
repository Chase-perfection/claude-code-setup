// Installe, met à jour, retire ou restaure cette configuration dans un dossier Claude Code.
// À lancer avec install.ps1 ou install.sh, ou directement : node scripts/setup.mjs --help
//
// Principes : montrer les changements d'abord, sauvegarder chaque fichier avant de le
// modifier, compléter au lieu d'écraser, et noter les ajouts pour ne retirer qu'eux.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BLOCK_START = "<!-- ia-setup:start (géré par l'installeur ; écrivez votre texte en dehors de ce bloc) -->";
const BLOCK_END = '<!-- ia-setup:end -->';
const BLOCK = /<!-- ia-setup:start[^\n]*-->[\s\S]*?<!-- ia-setup:end -->/;

const HELP = `Utilisation : install.sh [options]
Sous Windows : install.ps1, avec les options écrites -DryRun, -Yes, etc.

  (sans option)        installe ou met à jour, après avoir montré les changements et demandé votre accord
  --dry-run            montre les changements prévus sans rien modifier
  --yes                ne demande pas de confirmation
  --uninstall          retire ce que cette configuration a ajouté et garde tout le reste
  --restore [NOM]      remet les fichiers exactement comme dans une sauvegarde
                       (par défaut : l'état d'avant l'installation)
                       Sous Windows : -Restore, ou -Restore -Backup NOM
  --list-backups       affiche les sauvegardes
  --target DOSSIER     dossier de configuration (par défaut : CLAUDE_CONFIG_DIR ou ~/.claude)
  --help               affiche cette aide`;

class SetupError extends Error {}
const fail = (message) => { throw new SetupError(message); };
const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const readIf = (file) => {
  try { return fs.readFileSync(file); } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
    if (e.code === 'EISDIR') fail(`${file} est un dossier, alors qu'un fichier est attendu. Rien n'a été modifié.`);
    throw e;
  }
};
// Lit un texte UTF-8, BOM compris. Un autre encodage serait abîmé à l'écriture : mieux vaut s'arrêter.
const readText = (target, rel) => {
  const data = readIf(path.join(target, rel));
  if (!data) return null;
  let text = '\0';
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data); } catch { /* signalé juste après */ }
  if (text.includes('\0')) fail(`${rel} n'est pas enregistré en UTF-8. Enregistrez-le d'abord en UTF-8 avec votre éditeur ; rien n'a été modifié.`);
  return text;
};
const parseJson = (text, name) => {
  try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) {
    return fail(`${name} n'est pas un JSON valide (${e.message}). Corrigez-le d'abord ; rien n'a été modifié.`);
  }
};
const walk = (dir, base = dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : [])
  .filter((e) => !e.name.startsWith('.'))
  .flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  });

// ---------- ce que ce dépôt fournit ----------

function loadPayload(target) {
  const core = path.join(REPO, 'claude');
  const files = new Map(walk(core).filter((f) => f !== 'CLAUDE.md' && f !== 'settings.json')
    .map((f) => [f, path.join(core, f)]));
  const folder = target.split(path.sep).join('/');
  return {
    files,
    memory: fs.readFileSync(path.join(core, 'CLAUDE.md'), 'utf8').replace(/\r\n/g, '\n').trim(),
    items: toItems(JSON.parse(fs.readFileSync(path.join(core, 'settings.json'), 'utf8'),
      (k, v) => (typeof v === 'string' ? v.replaceAll('{{CLAUDE_DIR}}', () => folder) : v))),
  };
}

// Met les réglages à plat, en éléments { path, value }. Chaque membre d'un tableau devient
// un élément (« list »), pour l'ajouter aux listes de l'utilisateur ou l'en retirer.
function toItems(node, trail = []) {
  return Object.entries(node).flatMap(([key, value]) => {
    const here = [...trail, key];
    if (Array.isArray(value)) return value.map((v) => ({ path: here, list: true, value: v }));
    return isObject(value) ? toItems(value, here) : [{ path: here, list: false, value }];
  });
}

// ---------- fusion de settings.json ----------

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
      fail(`settings.json : « ${steps.slice(0, i + 1).join('.')} » n'a pas le type attendu. Corrigez-le d'abord ; rien n'a été modifié.`);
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

// Retire les conteneurs que nous avons créés, du plus profond au moins profond, s'ils sont vides.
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

// Nos scripts de hook appelés par un hook, même si l'utilisateur a changé ses réglages.
const scriptsOf = (hook) => [hook?.command, ...(Array.isArray(hook?.args) ? hook.args : [])]
  .filter((v) => typeof v === 'string')
  .flatMap((v) => [...v.replaceAll('\\', '/').matchAll(/hooks\/ia-setup\/[\w.-]+/g)].map((m) => m[0]));
const hooksOf = (group) => (Array.isArray(group?.hooks) ? group.hooks : []);

// Retire les appels aux scripts que nous supprimons, sans toucher aux autres hooks du groupe.
function removeHookCalls(settings, scripts) {
  const removed = [];
  for (const [event, groups] of Object.entries(isObject(settings.hooks) ? settings.hooks : {})) {
    if (!Array.isArray(groups)) continue;
    for (const group of [...groups]) {
      const ours = hooksOf(group).filter((h) => scriptsOf(h).some((s) => scripts.includes(s)));
      if (!ours.length) continue;
      group.hooks = group.hooks.filter((h) => !ours.includes(h));
      if (!group.hooks.length) groups.splice(groups.indexOf(group), 1);
      removed.push({ path: ['hooks', event], list: true, value: { ...group, hooks: ours } });
      if (!groups.length) delete settings.hooks[event];
    }
  }
  return removed;
}

function mergeSettings(settings, items, previous, deadScripts) {
  const stale = previous.items.filter((old) => !items.some((i) => same(i, old)));
  const removed = [...removeItems(settings, stale), ...removeHookCalls(settings, deadScripts)];
  const created = [...previous.created];
  const owned = [];
  const added = [];
  const kept = [];
  const declined = [];
  for (const item of items) {
    const parent = parentOf(settings, item, created);
    const wasOurs = previous.items.some((old) => same(old, item));
    const key = item.path.at(-1);
    if (item.list ? parent.some((v) => same(v, item.value)) : Object.hasOwn(parent, key)) {
      if (wasOurs) owned.push(item);
      else if (!item.list && !same(parent[key], item.value)) kept.push(item);
      continue;
    }
    const scripts = item.path[0] === 'hooks' ? hooksOf(item.value).flatMap(scriptsOf) : [];
    if (scripts.length && parent.some((g) => hooksOf(g).flatMap(scriptsOf).some((s) => scripts.includes(s)))) {
      kept.push(item);
      continue;
    }
    // Installé par nous, puis retiré par l'utilisateur : son choix est respecté.
    if (wasOurs || (previous.declined ?? []).some((old) => same(old, item))) { declined.push(item); continue; }
    if (item.list) parent.push(item.value); else parent[key] = item.value;
    owned.push(item);
    added.push(item);
  }
  return { added, removed, kept, declined, state: { items: owned, declined, created: pruneCreated(settings, created) } };
}

// Écrit le JSON comme le fichier d'origine : indentation, fins de ligne, dernier retour.
function formatLike(original, value) {
  const indent = original?.match(/^\uFEFF?\s*\{\r?\n([ \t]+)/)?.[1] ?? '  ';
  let text = JSON.stringify(value, null, indent);
  if (!original || /\n$/.test(original)) text += '\n';
  if (original?.startsWith('\uFEFF')) text = `\uFEFF${text}`;
  return original?.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text;
}

// ---------- bloc de CLAUDE.md ----------

function checkMarkers(text) {
  const starts = text.split('<!-- ia-setup:start').length - 1;
  const ends = text.split(BLOCK_END).length - 1;
  if (starts !== ends || starts > 1 || (starts === 1 && !BLOCK.test(text))) {
    fail("CLAUDE.md : les repères ia-setup sont abîmés. Retirez-les d'abord à la main ; rien n'a été modifié.");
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
  // Du texte a été écrit après le bloc : ne pas le coller à la dernière ligne d'avant.
  const eol = before && after && !before.endsWith('\n') ? (original.includes('\r\n') ? '\r\n' : '\n') : '';
  return before + eol + after;
}

// ---------- changements prévus ----------

const EMPTY = { version: 1, files: {}, settings: { items: [], created: [] }, gap: '' };

function loadState(target) {
  const raw = readIf(path.join(target, 'ia-setup', 'state.json'));
  let state = null;
  try { state = JSON.parse(raw?.toString('utf8') ?? 'null'); } catch { /* abîmé : traité comme absent */ }
  const valid = isObject(state) && isObject(state.files) && isObject(state.settings)
    && [state.settings.items, state.settings.created, state.settings.declined ?? []].every(Array.isArray);
  return valid ? state : null;
}

// Le fichier d'état a disparu ou est abîmé, mais la configuration est là : le reconstituer à partir de ce
// qui est identique à notre version, pour que la mise à jour et la désinstallation marchent.
function rebuildState(target) {
  const raw = readText(target, 'settings.json');
  const settings = raw?.trim() ? parseJson(raw, 'settings.json') : {};
  const { files, items } = loadPayload(target);
  const found = items.filter((item) => {
    let node = settings;
    for (const key of item.list ? item.path : item.path.slice(0, -1)) node = node?.[key];
    return item.list ? Array.isArray(node) && node.some((v) => same(v, item.value)) : same(node?.[item.path.at(-1)], item.value);
  });
  const created = found.flatMap((i) => i.path.slice(0, i.list ? undefined : -1).map((_, n) => i.path.slice(0, n + 1)));
  const known = [...files].filter(([rel, source]) => readIf(path.join(target, rel))?.equals(fs.readFileSync(source)));
  const block = (readText(target, 'CLAUDE.md') ?? '').match(BLOCK);
  if (!block && !known.length && !found.some((i) => i.path[0] === 'hooks')) return null;
  return {
    ...EMPTY,
    files: Object.fromEntries(known.map(([rel, source]) => [rel, sha(fs.readFileSync(source))])),
    settings: { items: found, created: created.filter((c, n) => created.findIndex((d) => same(c, d)) === n) },
    rebuilt: true,
  };
}

// Un plan liste les écritures ({ rel, data }, data null = supprimer) et les messages à afficher.
function planInstall(target, uninstall) {
  const previous = loadState(target) ?? rebuildState(target) ?? EMPTY;
  const payload = uninstall ? { files: new Map(), memory: null, items: [] } : loadPayload(target);
  const writes = [];
  const lines = [];
  const warnings = previous.rebuilt ? ["le suivi de l'installation (state.json) est absent ou abîmé : il est reconstitué. Ce qui est identique à cette configuration est considéré comme installé par elle, les éléments que vous aviez retirés peuvent revenir, et ceux d'une version plus ancienne peuvent rester."] : [];
  const state = { version: 1, files: {}, settings: null, gap: previous.gap };

  const settingsRaw = readText(target, 'settings.json');
  const settings = settingsRaw?.trim() ? parseJson(settingsRaw, 'settings.json') : {};
  if (!isObject(settings)) fail("settings.json n'est pas un objet JSON. Corrigez-le d'abord ; rien n'a été modifié.");
  const merged = mergeSettings(settings, payload.items,
    // Sans settings.json, il n'y a pas de choix à respecter : tout est remis.
    settingsRaw === null ? EMPTY.settings : previous.settings,
    Object.keys(previous.files).filter((rel) => !payload.files.has(rel)));
  state.settings = merged.state;
  state.ownsSettings = settingsRaw === null ? true : Boolean(previous.ownsSettings);
  if (merged.added.length || merged.removed.length) {
    const empty = uninstall && previous.ownsSettings && !Object.keys(settings).length;
    writes.push({ rel: 'settings.json', data: empty ? null : Buffer.from(formatLike(settingsRaw, settings)) });
    lines.push(`${empty ? 'supprimer' : settingsRaw === null ? 'créer    ' : 'compléter'} settings.json`);
    for (const [sign, items] of [['+', merged.added], ['-', merged.removed]]) {
      for (const i of items) lines.push(`            ${sign} ${i.path.join('.')}: ${typeof i.value === 'string' ? i.value : describeHook(i.value)}`);
    }
  }
  for (const item of merged.kept) warnings.push(`settings.json : votre valeur de ${item.path.join('.')} est conservée.`);
  if (merged.declined.length) warnings.push(`settings.json : vous avez retiré ces éléments, ils ne sont pas remis : ${merged.declined.map((i) => (typeof i.value === 'string' ? i.value : describeHook(i.value))).join(', ')}. Pour les remettre, désinstallez puis réinstallez.`);

  const memoryRaw = readText(target, 'CLAUDE.md');
  checkMarkers(memoryRaw ?? '');
  state.ownsMemory = memoryRaw === null ? true : Boolean(previous.ownsMemory);
  let memory = memoryRaw ?? '';
  if (uninstall) memory = dropBlock(memory, previous.gap);
  else if (memoryRaw !== null && previous.block && !BLOCK.test(memory)) {
    state.block = previous.block;
    warnings.push("CLAUDE.md : vous avez retiré le bloc ia-setup, il n'est pas remis. Pour le remettre, désinstallez puis réinstallez.");
  } else {
    const old = memory.match(BLOCK)?.[0].replace(/\r\n/g, '\n');
    if (old && previous.block && sha(old) !== previous.block) {
      warnings.push('CLAUDE.md : vous avez modifié le bloc ia-setup, il est remis à la version officielle. Écrivez vos règles en dehors de ce bloc ; votre version reste dans la sauvegarde.');
    }
    const put = putBlock(memory, payload.memory);
    state.block = sha(put.text.match(BLOCK)[0].replace(/\r\n/g, '\n'));
    memory = put.text;
    if (put.gap !== null) state.gap = put.gap;
  }
  if (memory !== (memoryRaw ?? '')) {
    const empty = uninstall && previous.ownsMemory && !memory.trim();
    writes.push({ rel: 'CLAUDE.md', data: empty ? null : Buffer.from(memory) });
    lines.push(`${empty ? 'supprimer' : memoryRaw === null ? 'créer    ' : 'compléter'} CLAUDE.md (seulement le bloc délimité ia-setup)`);
  }

  for (const [rel, source] of payload.files) {
    const data = fs.readFileSync(source);
    const current = readIf(path.join(target, rel));
    const known = previous.files[rel];
    // Une compétence supprimée par l'utilisateur ne revient pas. Le script d'un hook, si : sans lui, le hook est cassé.
    if (!current && known && !rel.startsWith('hooks/')) {
      state.files[rel] = known;
      warnings.push(`${rel} : vous avez supprimé ce fichier, il n'est pas remis. Pour le remettre, désinstallez puis réinstallez.`);
      continue;
    }
    if (current && !current.equals(data) && sha(current) !== known) {
      warnings.push(`${rel} : ${known ? 'vous avez modifié ce fichier' : 'un autre fichier existe déjà'}, il reste donc tel quel. Déplacez-le puis relancez pour obtenir cette version.`);
      if (known) state.files[rel] = known;
      continue;
    }
    // Un fichier identique déjà présent reste celui de l'utilisateur.
    if (current?.equals(data)) { if (known) state.files[rel] = sha(data); continue; }
    state.files[rel] = sha(data);
    writes.push({ rel, data });
    lines.push(`${current ? 'remplacer' : 'créer    '} ${rel}`);
  }
  for (const [rel, known] of Object.entries(previous.files)) {
    if (payload.files.has(rel)) continue;
    const current = readIf(path.join(target, rel));
    if (!current) continue;
    if (sha(current) !== known) { warnings.push(`${rel} : vous avez modifié ce fichier, il est donc conservé.`); continue; }
    writes.push({ rel, data: null });
    lines.push(`supprimer ${rel}`);
  }
  return { writes, lines, warnings, state: uninstall ? null : state };
}

const describeHook = (group) => `contrôle sur ${group.matcher ?? 'tout'} : ${(group.hooks ?? [])
  .map((h) => [h.command, ...(h.args ?? [])].join(' ')).join('; ')}`;

// ---------- sauvegardes ----------

const backupRoot = (target) => path.join(target, 'ia-setup', 'backups');
const listBackups = (target) => (fs.existsSync(backupRoot(target)) ? fs.readdirSync(backupRoot(target)) : [])
  .filter((n) => fs.existsSync(path.join(backupRoot(target), n, 'backup.json'))).sort();

function planRestore(target, name) {
  const names = listBackups(target);
  if (!names.length) fail(`aucune sauvegarde dans ${backupRoot(target)}.`);
  const read = (n) => parseJson(fs.readFileSync(path.join(backupRoot(target), n, 'backup.json'), 'utf8'), `${n}/backup.json`);
  // Par défaut : la dernière installation dans un dossier qui n'avait pas cette configuration.
  const isFirstInstall = (n) => read(n).action === 'install' && read(n).files.some((f) => f.rel === 'ia-setup/state.json' && !f.existed);
  const chosen = name || names.filter(isFirstInstall).at(-1) || names[0];
  if (!names.includes(chosen)) fail(`aucune sauvegarde nommée « ${chosen} ». Disponibles : ${names.join(', ')}`);
  // Un fichier touché seulement plus tard n'avait pas changé avant : la première trace à
  // partir de la sauvegarde choisie dit donc ce qu'il contenait à ce moment-là.
  const wanted = new Map();
  for (const n of names.slice(names.indexOf(chosen))) {
    for (const { rel, existed } of read(n).files) {
      if (!wanted.has(rel)) wanted.set(rel, existed ? fs.readFileSync(path.join(backupRoot(target), n, 'files', rel)) : null);
    }
  }
  const writes = [];
  const lines = [`retour à la sauvegarde ${chosen}`];
  for (const [rel, data] of wanted) {
    const current = readIf(path.join(target, rel));
    if (data ? current?.equals(data) : !current) continue;
    writes.push({ rel, data });
    lines.push(`${data ? 'remettre ' : 'supprimer'} ${rel}`);
  }
  return { writes, lines, warnings: ['les changements faits à ces fichiers après cette sauvegarde seront annulés. Les versions actuelles sont sauvegardées avant.'] };
}

function backUp(target, action, writes) {
  const base = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  let name = base;
  for (let n = 2; fs.existsSync(path.join(backupRoot(target), name)); n++) name = `${base}-${String(n).padStart(2, '0')}`;
  const dir = path.join(backupRoot(target), name);
  fs.mkdirSync(path.join(dir, 'files'), { recursive: true, mode: 0o700 });
  const files = [];
  // Le fichier d'état est sauvegardé aussi : une restauration rétablit la liste de nos ajouts.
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

// ---------- application ----------

function writeFile(target, rel, data) {
  let file = path.join(target, rel);
  if (data === null) {
    fs.rmSync(file, { force: true });
    // Retire les dossiers devenus vides, jamais le dossier de configuration lui-même.
    for (let dir = path.dirname(file); dir !== target && dir.startsWith(target + path.sep); dir = path.dirname(dir)) {
      try { fs.rmdirSync(dir); } catch { break; }
    }
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let mode = rel === 'settings.json' ? 0o600 : 0o644;
  // Suit un lien symbolique (dépôts de dotfiles) au lieu de le remplacer.
  if (fs.existsSync(file)) { file = fs.realpathSync(file); mode = fs.statSync(file).mode & 0o777; }
  const temp = `${file}.ia-setup-tmp`;
  try {
    fs.writeFileSync(temp, data, { mode });
    fs.renameSync(temp, file);
  } catch (e) {
    fs.rmSync(temp, { force: true });
    throw e;
  }
}

// Écrit tout ou rien : à la première erreur, chaque fichier est remis comme avant.
function applyWrites(target, writes, backup) {
  const before = writes.map(({ rel }) => ({ rel, data: readIf(path.join(target, rel)) }));
  let done = 0;
  try {
    for (const { rel, data } of writes) { writeFile(target, rel, data); done++; }
  } catch (e) {
    const lost = [];
    for (const { rel, data } of before.slice(0, done).reverse()) {
      try { writeFile(target, rel, data); } catch { lost.push(rel); }
    }
    const cause = `impossible d'écrire ${writes[done].rel} (${e.code ?? e.message}). Vérifiez que ce fichier n'est ni ouvert ailleurs ni en lecture seule, et que son dossier est bien un dossier.`;
    fail(lost.length
      ? `${cause}\nCes fichiers n'ont pas pu être remis comme avant : ${lost.join(', ')}. Leur copie est dans ${backup}.`
      : `${cause}\nLes changements ont été annulés : vos fichiers sont comme avant.`);
  }
}

async function confirm(question) {
  if (!process.stdin.isTTY) fail("impossible de demander votre accord hors d'un terminal : rien n'a été modifié. Ajoutez --yes (-Yes sous Windows) pour appliquer ces changements.");
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return /^(y|yes|o|oui)$/i.test(answer.trim());
}

async function main(argv) {
  // --restore peut être seul : lui donner une valeur vide.
  const args = argv.flatMap((a, i) => (a === '--restore' && (!argv[i + 1] || argv[i + 1].startsWith('--')) ? ['--restore='] : [a]));
  let o;
  try {
    ({ values: o } = parseArgs({ args, options: {
      'dry-run': { type: 'boolean' }, yes: { type: 'boolean', short: 'y' }, help: { type: 'boolean', short: 'h' },
      'list-backups': { type: 'boolean' },
      uninstall: { type: 'boolean' }, restore: { type: 'string' }, target: { type: 'string' },
    } }));
  } catch (e) { fail(`option inconnue ou mal écrite (${e.message})\n\n${HELP}`); }
  if (o.help) return console.log(HELP);

  const target = path.resolve(o.target || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'));
  if (o['list-backups']) return console.log(listBackups(target).join('\n') || 'Aucune sauvegarde pour le moment.');
  if (o.uninstall && o.restore !== undefined) fail('choisissez --uninstall ou --restore, pas les deux.');

  const makePlan = () => (o.restore !== undefined ? planRestore(target, o.restore) : planInstall(target, Boolean(o.uninstall)));
  let loadedState = null;
  if (o.restore === undefined) {
    loadedState = loadState(target) ?? rebuildState(target);
    if (o.uninstall && !loadedState) return console.log(`Rien à désinstaller dans ${target}.`);
  }
  const plan = makePlan();

  console.log(`Dossier de configuration : ${target}\n`);
  for (const line of plan.lines) console.log(`  ${line}`);
  for (const w of plan.warnings) console.log(`  à noter : ${w}`);
  const stateFile = path.join(target, 'ia-setup', 'state.json');
  if (!plan.writes.length) {
    if (o.uninstall && !o['dry-run']) fs.rmSync(stateFile, { force: true });
    else if (plan.state && !o['dry-run'] && loadedState) writeFile(target, 'ia-setup/state.json', `${JSON.stringify(plan.state, null, 2)}\n`);
    return console.log('Tout est déjà à jour. Rien à modifier.');
  }
  if (o['dry-run']) return console.log("\nSimulation : rien n'a été modifié.");
  if (!o.yes && !(await confirm('\nAppliquer ces changements ? [o/N] '))) return console.log("Annulé. Rien n'a été modifié.");
  // Un fichier a pu changer pendant la question : ne pas écraser ce changement.
  if (!o.yes && !isDeepStrictEqual(makePlan(), plan)) fail("vos fichiers ont changé pendant la question : rien n'a été modifié. Relancez la commande.");

  const action = o.restore !== undefined ? 'restore' : o.uninstall ? 'uninstall' : 'install';
  const backup = backUp(target, action, plan.writes);
  const writes = [...plan.writes];
  if (plan.state) writes.push({ rel: 'ia-setup/state.json', data: Buffer.from(`${JSON.stringify(plan.state, null, 2)}\n`) });
  else if (o.uninstall) writes.push({ rel: 'ia-setup/state.json', data: null });
  applyWrites(target, writes, backup);
  console.log(`\nTerminé. Sauvegarde : ${backup}\nRedémarrez Claude Code pour prendre en compte les changements.`);
  // Absente si l'utilisateur a supprimé cette compétence.
  if (action === 'install' && fs.existsSync(path.join(target, 'skills/bienvenue/SKILL.md'))) console.log('Tapez ensuite /bienvenue : un petit assistant vous aide à démarrer.');
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e instanceof SetupError ? `Erreur : ${e.message}` : `Erreur inattendue : ${e.message}`);
  process.exitCode = 1;
});
