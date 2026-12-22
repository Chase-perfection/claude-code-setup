// Hook PreToolUse pour Bash et PowerShell.
// Bloque trois habitudes git qui font perdre ou fuiter du travail : l'envoi forcé,
// `git reset --hard` et l'ajout global. Les règles deny de settings.json couvrent
// l'écriture habituelle ; ce script couvre les autres, comme `git -C dir push -uf`
// ou `git push origin +main`.
//
// C'est un garde-fou, pas une barrière de sécurité : un script peut encore appeler git.
// En cas d'entrée inattendue ou d'erreur, il n'affiche rien et rend 0 : les
// autorisations habituelles de Claude Code décident alors.
'use strict';

// Retire les heredocs et les here-strings PowerShell : c'est du texte, pas des commandes.
function stripText(src, powershell) {
  if (powershell) return src.replace(/@(['"])[ \t]*\r?\n[\s\S]*?\r?\n\1@/g, "''");
  const out = [];
  const ends = [];
  for (const line of src.split(/\r?\n/)) {
    if (ends.length) {
      const end = ends[0];
      if ((end.tabs ? line.replace(/^\t+/, '') : line) === end.word) ends.shift();
      continue;
    }
    out.push(line);
    for (const m of line.matchAll(/(?<!<)<<(-?)[ \t]*(['"]?)([A-Za-z_]\w*)\2/g)) {
      ends.push({ tabs: m[1] === '-', word: m[3] });
    }
  }
  return out.join('\n');
}

// Découpe une ligne en commandes simples, chacune étant une liste de mots sans guillemets.
function splitCommands(src, powershell) {
  const commands = [];
  const escape = powershell ? '`' : '\\';
  let words = [];
  let word = null;
  let quote = '';
  const endWord = () => { if (word !== null) words.push(word); word = null; };
  const endCommand = () => { endWord(); if (words.length) commands.push(words); words = []; };

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === quote) quote = '';
      else if (c === escape && quote === '"' && i + 1 < src.length) word += src[++i];
      else word += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      word = word ?? '';
    } else if (c === escape && i + 1 < src.length) {
      const next = src[++i];
      if (next === '\r' && src[i + 1] === '\n') i++;
      else if (next !== '\n') word = (word ?? '') + next;
    } else if (c === '#' && word === null) {
      while (i + 1 < src.length && src[i + 1] !== '\n') i++;
    } else if (';|&\n(){}`'.includes(c)) {
      endCommand();
    } else if (/\s/.test(c)) {
      endWord();
    } else {
      word = (word ?? '') + c;
    }
  }
  endCommand();
  return commands;
}

const PREFIXES = new Set(['sudo', 'command', 'builtin', 'exec', 'env', 'time', 'nohup', 'nice',
  'timeout', 'xargs', 'rtk', 'then', 'do', 'else', 'if', 'while', '!']);
const GLOBAL_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env']);

// Rend { sub, args } si les mots forment un appel à git, sinon null.
function parseGit(words) {
  let i = 0;
  let prefixed = false;
  for (; i < words.length; i++) {
    const w = words[i];
    if (/^(.*[\\/])?git(\.exe)?$/i.test(w)) break;
    if (PREFIXES.has(w)) { prefixed = true; continue; }
    if (/^\w+=/.test(w)) continue;
    // Options et durées d'un préfixe, comme `timeout -k 5 30s git ...`.
    if (prefixed && /^(-.*|\d+[smhd]?)$/.test(w)) continue;
    return null;
  }
  for (i++; i < words.length && words[i].startsWith('-'); i++) {
    if (GLOBAL_WITH_VALUE.has(words[i])) i++;
  }
  return i < words.length ? { sub: words[i], args: words.slice(i + 1) } : null;
}

function reasonFor({ sub, args }) {
  const stop = args.indexOf('--');
  const options = stop === -1 ? args : args.slice(0, stop);
  const short = (letter) => options.some((a) => /^-[A-Za-z]+$/.test(a) && a.includes(letter));

  if (sub === 'push') {
    const forced = options.includes('--force') || options.includes('--mirror')
      || options.some((a) => /^-[A-Za-z]+$/.test(a) && !a.startsWith('-o') && a.includes('f'))
      || args.some((a) => /^\+./.test(a));
    if (forced) return "Un envoi forcé peut effacer les commits d'autres personnes. Fais un push normal, ou demande à l'utilisateur de lancer la commande lui-même (--force-with-lease est la forme la plus sûre).";
  }
  if (sub === 'reset' && options.includes('--hard')) {
    return "git reset --hard efface le travail qui n'est pas dans un commit. Utilise git stash, git restore <fichier> ou git revert, ou demande à l'utilisateur de lancer la commande lui-même.";
  }
  if (sub === 'add') {
    if (short('n') || options.includes('--dry-run')) return null;
    const everything = short('A') || options.includes('--all') || options.includes('--no-ignore-removal')
      || args.some((a) => ['.', './', '.\\', ':/', '*'].includes(a));
    if (everything) return "Un ajout global peut inclure des secrets et des fichiers sans rapport. Lance git status, puis ajoute par leur nom les fichiers voulus.";
  }
  return null;
}

function check(command, powershell) {
  for (const words of splitCommands(stripText(command, powershell), powershell)) {
    const git = parseGit(words);
    const reason = git && reasonFor(git);
    if (reason) return reason;
  }
  return null;
}

let raw = '';
process.stdin.on('data', (chunk) => { raw += chunk; });
process.stdin.on('end', () => {
  try {
    const { tool_name: tool, tool_input: input } = JSON.parse(raw);
    if (tool !== 'Bash' && tool !== 'PowerShell') return;
    if (typeof input?.command !== 'string') return;
    const reason = check(input.command, tool === 'PowerShell');
    if (!reason) return;
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      },
    }));
  } catch { /* en cas d'erreur, ne rien bloquer */ }
});
