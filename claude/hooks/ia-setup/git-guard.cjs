// Hook PreToolUse pour Bash et PowerShell.
// Refuse l'envoi forcé et `git reset --hard`. Demande votre accord avant un push, un ajout
// global ou forcé, et avant les commandes qui effacent du travail (clean, restore, checkout
// de fichiers, stash drop, branch -D, etc.) ou des fichiers (rm, Remove-Item, del,
// find -delete, etc.). Les règles de settings.json couvrent l'écriture habituelle ; ce script
// couvre les autres, comme `git -C dir push -uf` ou `git push origin +main`.
//
// C'est un garde-fou, pas une barrière de sécurité : `bash -c "..."` ou un script peuvent
// encore appeler git ou supprimer des fichiers. S'il tombe en panne, Claude Code le signale et
// exécute la commande selon ses autorisations habituelles, sauf si vous ajoutez
// "onFailure": "block" à ce hook.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Retire les heredocs et les here-strings PowerShell : c'est du texte, pas des commandes.
const closes = (line, end) => (end.tabs ? line.replace(/^\t+/, '') : line) === end.word;
function stripText(src, powershell) {
  if (powershell) return src.replace(/@(['"])[ \t]*\r?\n[\s\S]*?\r?\n\1@/g, "''");
  const out = [];
  const ends = [];
  const lines = src.split(/\r?\n/);
  for (const [n, line] of lines.entries()) {
    if (ends.length) {
      const end = ends[0];
      if (closes(line, end)) ends.shift();
      continue;
    }
    out.push(line);
    for (const m of line.matchAll(/(?<!<)<<(-?)[ \t]*(['"]?)([A-Za-z_][\w-]*)\2/g)) {
      // Sans ligne de fin, ce `<<` est du texte ou un calcul, pas un heredoc.
      const end = { tabs: m[1] === '-', word: m[3] };
      if (lines.slice(n + 1).some((l) => closes(l, end))) ends.push(end);
    }
  }
  return out.join('\n');
}

// Rend la position de la parenthèse qui ferme celle ouverte en `start`, ou la fin du texte.
function closingParen(src, start, escape) {
  let depth = 0;
  let quote = '';
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (c === escape && quote !== "'") i++;
    else if (quote) { if (c === quote) quote = ''; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return src.length;
}

// Découpe une ligne en commandes simples, chacune étant une liste de mots sans guillemets.
function splitCommands(src, powershell) {
  const commands = [];
  const escape = powershell ? '`' : '\\';
  let words = [];
  let word = null;
  let quote = '';
  let braces = 0; // accolades qui font partie d'un mot, comme dans stash@{0}
  const endWord = () => { if (word !== null) words.push(word); word = null; };
  const endCommand = () => { endWord(); if (words.length) commands.push(words); words = []; };

  // Une commande placée dans une autre, $(...) ou `...`, est exécutée, même entre guillemets
  // doubles. Elle est contrôlée à part et reste une partie du mot en cours.
  const nested = (from, end) => {
    commands.push(...splitCommands(src.slice(from, end), powershell));
    word = `${word ?? ''}$()`;
    return end;
  };

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quote !== "'" && c === '$' && src[i + 1] === '(') {
      i = nested(i + 2, closingParen(src, i + 1, escape));
    } else if (quote !== "'" && c === '`' && !powershell) {
      const end = src.indexOf('`', i + 1);
      i = nested(i + 1, end === -1 ? src.length : end);
    } else if (quote) {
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
    } else if (c === '{' && word !== null && (!powershell || word.endsWith('@'))) {
      braces++;
      word += c;
    } else if (c === '}' && braces && word !== null) {
      braces--;
      word += c;
    } else if (';|&\n(){}'.includes(c)) {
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

// Mots qui peuvent précéder une commande. rtk est un outil qui raccourcit les sorties.
const PREFIXES = new Set(['sudo', 'command', 'builtin', 'exec', 'env', 'time', 'nohup', 'nice',
  'timeout', 'xargs', 'rtk', 'stdbuf', 'winpty', 'then', 'do',
  'else', 'elif', 'if', 'while', 'until', '!']);
// Options de ces préfixes suivies d'une valeur, comme `sudo -u nom git ...`.
const PREFIX_WITH_VALUE = new Set(['-u', '-g', '-n', '-k', '-s', '-I', '-P', '-L', '-d', '-C']);
const GLOBAL_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env']);

// Rend le nom d'un programme sans son dossier ni `.exe` : `/bin/rm` donne `rm`.
const baseName = (word) => word.replace(/^.*[\\/]/, '').replace(/\.exe$/i, '').toLowerCase();

// Rend la position du programme s'il fait partie de `names`, après d'éventuels préfixes, sinon -1.
function findProgram(words, names) {
  let prefixed = false;
  for (const [i, w] of words.entries()) {
    if (names.has(baseName(w))) return i;
    if (PREFIXES.has(w)) { prefixed = true; continue; }
    if (/^\w+=/.test(w)) continue;
    // Options, valeurs et durées d'un préfixe, comme `timeout -k 5 30s git ...`.
    if (prefixed && (/^(-.*|\d+[smhd]?)$/.test(w) || PREFIX_WITH_VALUE.has(words[i - 1]))) continue;
    return -1;
  }
  return -1;
}

const GIT = new Set(['git']);
// Le `rmdir` de Bash ne supprime que des dossiers vides : il est permis. Celui de Windows
// peut supprimer tout leur contenu.
const DELETE_BASH = new Set(['rm', 'unlink', 'shred']);
const DELETE_CMD = new Set(['del', 'erase', 'rd', 'rmdir']);
const DELETE_POWERSHELL = new Set(['remove-item', 'ri', 'rm', 'clear-recyclebin', ...DELETE_CMD]);
const CMD = new Set(['cmd']);
const FIND = new Set(['find']);

// Dit si les mots forment une commande qui supprime des fichiers.
function deletesFiles(words, powershell) {
  if (findProgram(words, powershell ? DELETE_POWERSHELL : DELETE_BASH) !== -1) return true;
  // `cmd /c del x`, ou `cmd //c "rd /s x"` depuis Git Bash.
  const cmd = findProgram(words, CMD);
  if (cmd !== -1) {
    const line = words.slice(cmd + 1).join(' ').replace(/^(\/+\w(:\w+)?\s+)+/, '');
    return line.split(/&+|\|+/).some((part) => DELETE_CMD.has(part.trim().split(/[\s/]/)[0].toLowerCase()));
  }
  const find = findProgram(words, FIND);
  return find !== -1 && words.slice(find + 1).some((w, i, rest) => w === '-delete'
    || (/^-(exec|ok)(dir)?$/.test(w) && findProgram(rest.slice(i + 1), DELETE_BASH) !== -1));
}

// Rend { sub, args, dir } si les mots forment un appel à git, sinon null.
function parseGit(words, cwd) {
  let i = findProgram(words, GIT);
  if (i === -1) return null;
  let dir = cwd;
  for (i++; i < words.length && words[i].startsWith('-'); i++) {
    if (words[i] === '-C' && words[i + 1]) dir = path.resolve(dir, words[i + 1]);
    if (GLOBAL_WITH_VALUE.has(words[i])) i++;
  }
  return i < words.length ? { sub: words[i], args: words.slice(i + 1), dir } : null;
}

// Un chemin qui désigne tout un dossier d'un coup : `.`, `..`, `:/`, `*`, etc.
const isBroad = (a) => /^([.\\/]+|:\/?|:\(top\)|(\.[\\/])?\*)$/.test(a);

const deny = (reason) => ({ decision: 'deny', reason });
const ask = (reason) => ({ decision: 'ask', reason });

// Rend { decision, reason } pour un appel à git risqué, sinon null.
function judge({ sub, args, dir }) {
  const stop = args.indexOf('--');
  const options = stop === -1 ? args : args.slice(0, stop);
  const short = (letter) => options.some((a) => /^-[A-Za-z]+$/.test(a) && a.includes(letter));
  // git accepte le début d'une option longue : `--har` vaut `--hard`.
  const long = (name, shortest) => options.some((a) => a.length >= shortest.length && name.startsWith(a));

  switch (sub) {
    case 'push': {
      const forced = long('--force', '--f') || long('--mirror', '--m')
        || options.some((a) => /^-[A-Za-z]+$/.test(a) && !a.startsWith('-o') && a.includes('f'))
        || args.some((a) => /^\+./.test(a));
      if (forced) return deny("Un envoi forcé peut effacer les commits d'autres personnes. Fais un push normal, ou demande à l'utilisateur de lancer la commande lui-même (--force-with-lease est la forme la plus sûre).");
      return ask("Ce push envoie des commits sur le dépôt distant, où d'autres peuvent les voir.");
    }
    case 'reset':
      if (long('--hard', '--h')) return deny("git reset --hard efface le travail qui n'est pas dans un commit. Utilise git stash pour garder ce travail ou git revert pour annuler un commit, ou demande à l'utilisateur de lancer la commande lui-même.");
      if (long('--merge', '--me')) return ask("git reset --merge efface des changements qui ne sont pas dans un commit.");
      return null;
    case 'add':
    case 'stage': {
      if (short('n') || long('--dry-run', '--d')) return null;
      const all = short('A') || long('--all', '--a') || long('--no-ignore-removal', '--no-');
      const paths = [...options.filter((a) => !a.startsWith('-')), ...(stop === -1 ? [] : args.slice(stop + 1))];
      // `git add -A src/app` reste limité à un dossier : il est permis.
      if (paths.some(isBroad) || (all && !paths.length)) return ask('Un ajout global peut inclure des secrets et des fichiers sans rapport.');
      if (short('f') || long('--force', '--f')) return ask('Cet ajout forcé inclut des fichiers que git est censé ignorer, parfois des secrets.');
      return null;
    }
    case 'clean':
      if (short('n') || long('--dry-run', '--d')) return null;
      return ask('git clean supprime définitivement les fichiers que git ne suit pas.');
    case 'restore':
      if ((short('S') || long('--staged', '--st')) && !short('W') && !long('--worktree', '--w')) return null;
      return ask("git restore efface les changements de ces fichiers qui ne sont pas dans un commit.");
    case 'checkout':
      // `git checkout nom` change de branche, sauf si ce nom est un fichier : il est alors écrasé.
      if (short('f') || long('--force', '--f') || args.some(isBroad) || (stop !== -1 && stop < args.length - 1)
        || (!short('b') && !short('B') && options.some((a) => !a.startsWith('-') && (/[*?]/.test(a) || fs.existsSync(path.resolve(dir, a)))))) {
        return ask("Ce git checkout efface les changements qui ne sont pas dans un commit.");
      }
      return null;
    case 'switch':
      if (short('f') || long('--force', '--f') || long('--discard-changes', '--di')) return ask("Ce git switch efface les changements qui ne sont pas dans un commit.");
      return null;
    case 'stash':
      if (args[0] === 'drop' || args[0] === 'clear') return ask('Cette commande supprime du travail mis de côté.');
      return null;
    case 'worktree':
      if (args[0] === 'remove' && (short('f') || long('--force', '--f'))) return ask("Cette commande supprime un dossier de travail et ses changements qui ne sont pas dans un commit.");
      return null;
    case 'branch':
      if (short('D') || ((short('d') || long('--delete', '--d')) && (short('f') || long('--force', '--f')))) {
        return ask("Cette commande supprime une branche même si ses commits n'ont été fusionnés nulle part.");
      }
      return null;
    default:
      return null;
  }
}

// Suit un changement de dossier : `cd src && git checkout a.js` vise src/a.js.
function changeDir(words, dir) {
  if (!/^(cd|chdir|pushd|sl|set-location|push-location)$/i.test(words[0])) return dir;
  let to = words.slice(1).find((w) => !w.startsWith('-'));
  if (!to) return dir;
  to = to.replace(/^~(?=$|[\\/])/, () => os.homedir());
  // Sous Windows, Git Bash écrit C:\x sous la forme /c/x.
  if (process.platform === 'win32') to = to.replace(/^\/([A-Za-z])(?=$|\/)/, '$1:/');
  return path.resolve(dir, to);
}

// Un refus l'emporte sur une demande d'accord.
function check(command, powershell, cwd) {
  let result = null;
  let dir = cwd;
  for (const words of splitCommands(stripText(command, powershell), powershell)) {
    dir = changeDir(words, dir);
    const git = parseGit(words, dir);
    const found = git ? judge(git)
      : deletesFiles(words, powershell) ? ask("Cette commande supprime définitivement des fichiers, sans passer par la corbeille.")
        : null;
    if (found?.decision === 'deny') return found;
    result = result ?? found;
  }
  return result;
}

let raw = '';
process.stdin.on('data', (chunk) => { raw += chunk; });
process.stdin.on('end', () => {
  try {
    const { tool_name: tool, tool_input: input, cwd } = JSON.parse(raw);
    if (tool !== 'Bash' && tool !== 'PowerShell') return;
    if (typeof input?.command !== 'string') return;
    const result = check(input.command, tool === 'PowerShell', typeof cwd === 'string' ? cwd : process.cwd());
    if (!result) return;
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: result.decision,
        permissionDecisionReason: result.reason,
      },
    }));
  } catch (e) {
    process.stderr.write(`git-guard : ${e.message}`);
    process.exitCode = 1;
  }
});
