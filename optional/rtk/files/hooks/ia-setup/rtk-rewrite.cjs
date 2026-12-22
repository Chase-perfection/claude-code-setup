// PreToolUse hook (Bash): send the command through `rtk rewrite`, so that its
// output is shortened before Claude reads it. Applies to subagents too.
//
// A command rtk does not know (exit 1, empty output) is left alone, and any
// failure of rtk or of this script lets the command run unchanged.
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
            // rtk 0.35 exits 3 when it rewrites a command (0 in older builds); 1 = no equivalent.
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
    } catch { /* never block a command */ }
});
