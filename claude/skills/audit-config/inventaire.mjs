#!/usr/bin/env node
// Affiche une configuration Claude Code en masquant les valeurs sensibles. Ne modifie rien.
// Usage, depuis le projet à auditer : node inventaire.mjs [dossier de configuration]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HIDDEN = '<masqué>';
const SECRET = '<masqué : ressemble à un secret>';
const SENSITIVE = /key|token|secret|passw|pwd|credential|authorization|cookie|bearer/i;
const TOKENS = [
  /\b(sk|pk|rk)[-_][\w-]{12,}/g, /\bgh[a-z]_\w{16,}/g, /\bgithub_pat_\w{16,}/g, /\bglpat-[\w-]{12,}/g, /\bxox[a-z]-[\w-]{10,}/g,
  /\bA(KIA|SIA)[A-Z0-9]{12,}/g, /\bAIza[\w-]{20,}/g, /\bnpm_\w{20,}/g, /\bhf_\w{16,}/g, /\beyJ[\w-]{8,}\.[\w-]+(\.[\w-]*)?/g,
  /(?<![\w+=-])(?=[\w+=-]*\d)(?=[\w+=-]*[A-Z])(?=[\w+=-]*[a-z])[\w+=-]{32,}/g, // longue suite mélangée : clé probable
];

// Masque les secrets dans un texte ordinaire : commande, règle, adresse.
function clean(text) {
  let out = text
    .replace(/(:\/\/)[^\s/@]+@/g, `$1${SECRET}@`)
    .replace(/\b(bearer|basic)\s+(?!\$)[^\s"']+/gi, `$1 ${SECRET}`)
    .replace(/([\w-]*(?:key|token|secret|passw(?:or)?d|pwd)[\w-]*["']?\s*[=:]\s*["']?)(?!\$)[^\s"'&;)]+/gi, `$1${SECRET}`)
    .replace(/(--?[\w-]*(?:key|token|secret|passw(?:or)?d|pwd)[\w-]*\s+["']?)(?![-$])[^\s"'&;)]+/gi, `$1${SECRET}`);
  for (const re of TOKENS) out = out.replace(re, SECRET);
  return out;
}

const isReference = (v) => /^(bearer\s+)?\$\{?\w+(:-)?\}?$/i.test(v);

// Dans `env` et `headers`, tout est masqué, sauf une référence à une variable ou un simple réglage.
function cleanValue(name, value) {
  const v = String(value);
  if (isReference(v) || (/^(true|false|\d{1,7})$/i.test(v) && !SENSITIVE.test(name))) return value;
  if (SENSITIVE.test(name) || clean(v) !== v) return SECRET;
  // Le serveur contacté compte pour l'audit ; le reste de l'adresse est masqué.
  if (/^https?:\/\//i.test(v) && URL.canParse(v)) {
    const { origin, href } = new URL(v);
    return href === `${origin}/` ? origin : `${origin}/${HIDDEN}`;
  }
  return HIDDEN;
}

function mask(node, name = '') {
  if (Array.isArray(node)) {
    return node.map((v, i) => (typeof v === 'string' && typeof node[i - 1] === 'string' && /^--?\w[\w-]*$/.test(node[i - 1])
      && SENSITIVE.test(node[i - 1]) && !isReference(v) ? SECRET : mask(v)));
  }
  if (node && typeof node === 'object') {
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [clean(k),
      name === 'env' || name === 'headers' ? cleanValue(k, v)
        : typeof v === 'string' && /(key|token|secret|password)$/i.test(k) && !isReference(v) ? SECRET : mask(v, k)]));
  }
  return typeof node === 'string' ? clean(node) : node;
}

function readJson(file, pick = (x) => x) {
  let text;
  try { text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch (e) {
    if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') print(file, `illisible (${e.code})`);
    return;
  }
  // Le message d'erreur de JSON.parse peut citer le contenu : il n'est pas affiché.
  let data;
  try { data = JSON.parse(text); } catch { print(file, 'JSON mal formé : Claude Code ne peut pas lire ce fichier'); return; }
  const kept = pick(data);
  if (kept !== undefined) print(file, JSON.stringify(mask(kept), null, 2));
}

const print = (title, body) => console.log(`\n## ${title}\n${body}`);

function list(dir, depth) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  return entries.flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? (depth > 1 ? list(full, depth - 1) : [`${full}${path.sep}`]) : [full];
  });
}

const home = os.homedir();
const project = process.cwd();
const given = process.argv[2];
const config = path.resolve(given || process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'));
if (!fs.existsSync(config)) {
  console.error(`Dossier introuvable : ${config}`);
  process.exit(1);
}

console.log(`Configuration : ${config}\nProjet : ${project}\nLes valeurs sensibles sont masquées, mais relisez avant de partager ce texte.`);

const managed = { win32: 'C:\\Program Files\\ClaudeCode', darwin: '/Library/Application Support/ClaudeCode' }[process.platform] ?? '/etc/claude-code';
if (given) console.log("Les réglages imposés par une organisation ne sont pas lus quand un dossier est donné.");
else for (const f of ['managed-settings.json', 'managed-mcp.json']) readJson(path.join(managed, f));
readJson(path.join(config, 'settings.json'));
const inProject = path.resolve(project, '.claude') !== config;
for (const f of [...(inProject ? ['.claude/settings.json', '.claude/settings.local.json'] : []), '.mcp.json']) readJson(path.join(project, f));

// .claude.json contient aussi des données de compte : seuls les serveurs MCP sont affichés.
const samePath = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
readJson(given || process.env.CLAUDE_CONFIG_DIR ? path.join(config, '.claude.json') : path.join(home, '.claude.json'), (d) => {
  const here = Object.entries(d?.projects ?? {}).find(([p]) => samePath(p, project))?.[1] ?? {};
  const out = {};
  if (d?.mcpServers) out.mcpServers = d.mcpServers;
  for (const k of ['mcpServers', 'enabledMcpjsonServers', 'disabledMcpjsonServers']) {
    if (here[k] && Object.keys(here[k]).length) out[`ce projet : ${k}`] = here[k];
  }
  return Object.keys(out).length ? out : undefined;
});

const files = [...new Set([config, ...(inProject ? [path.join(project, '.claude')] : [])]
  .flatMap((d) => ['hooks', 'skills', 'agents', 'commands', 'rules'].flatMap((n) => list(path.join(d, n), 2)))
  .concat([path.join(config, 'CLAUDE.md'), path.join(project, 'CLAUDE.md'), path.join(project, 'CLAUDE.local.md'), path.join(project, '.claude', 'CLAUDE.md')]
    .filter((f) => fs.existsSync(f))))];
print('Autres fichiers (noms seulement)', files.length ? files.map((f) => `- ${f}`).join('\n') : 'aucun');
