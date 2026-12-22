// Hook PreToolUse (Bash) : fait passer la commande par `rtk rewrite`, pour raccourcir
// sa sortie avant que Claude la lise. S'applique aussi aux sous-agents.
//
// Une commande inconnue de rtk (code 1, sortie vide) reste telle quelle, et toute
// panne de rtk ou de ce script laisse la commande s'exécuter sans changement.
'use strict';
const { execFileSync } = require('child_process');

let raw = '';
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
    try {
        const input = JSON.parse(raw);
        const cmd = input && input.tool_input && input.tool_input.command;
        if (input.tool_name !== 'Bash' || typeof cmd !== 'string' || !cmd.trim()) return;
        if (cmd.trimStart().startsWith('rtk ')) return;
        let out;
        try {
            out = execFileSync('rtk', ['rewrite', cmd], { encoding: 'utf8', timeout: 3000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        } catch (e) {
            // rtk 0.35 rend 3 quand il réécrit une commande (0 avant) ; 1 = pas d'équivalent.
            if (e.status !== 3 || typeof e.stdout !== 'string') return;
            out = e.stdout.trim();
        }
        if (!out || out === cmd.trim()) return;
        process.stdout.write(JSON.stringify({
            hookSpecificOutput: {
                hookEventName: 'PreToolUse',
                updatedInput: { ...input.tool_input, command: out }
            }
        }));
    } catch { /* ne jamais bloquer une commande */ }
});
