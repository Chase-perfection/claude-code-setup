# playwright (guide only)

[playwright-cli](https://github.com/microsoft/playwright-cli) (Apache-2.0, © Microsoft Corporation) lets Claude drive a browser from the command line: open pages, click, fill forms, take screenshots and write Playwright tests.

Its skill is not copied here, because the official installer always matches the version you have. From your project folder:

```
npm install -g @playwright/cli@latest
playwright-cli install --skills=claude
```

This puts the skill in the project's `.claude/skills` folder.
