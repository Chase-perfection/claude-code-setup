# ruflo (guide only)

[ruflo](https://github.com/ruvnet/ruflo) (MIT, © 2024-2026 ruvnet) coordinates several agents, with shared memory and its own MCP server. Most people do not need it: Claude Code already has subagents. It adds many tools and agents, and its optional daemon starts Claude sessions in the background, which uses tokens all the time.

Nothing from ruflo is copied here. To try it, install it in **one project** rather than for your whole account:

```
npx ruflo@latest init wizard
```

This downloads and runs third-party code. Read what it adds to the project's `.claude/` folder before you commit it.
