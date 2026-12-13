# Contributing to Answerify

Thanks for helping. Bug reports, translations, ideas and code are all welcome.

## Reporting a bug or asking for a feature

Open an [issue](https://github.com/mainnetworker/Answerify/issues/new/choose) and pick a template. For a bug, include your Answerify version (Settings, bottom left) and the steps that cause it.

**Never paste your Gemini or Vertex AI API key** in an issue, log or screenshot. If you find a security problem, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Working on the code

You need Windows 10 or 11 and Node.js.

```powershell
git clone https://github.com/mainnetworker/Answerify.git
cd Answerify
npm install
npm run dev
```

Useful commands:

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Builds and starts the app |
| `npm run dev:renderer` | Opens the interface in a browser with sample data, no Electron needed |
| `npm run typecheck` | Checks TypeScript types |
| `npm test` | Runs the tests |
| `npm run package` | Builds the Windows installer into `release/` |

## Translations

All interface text lives in [`src/shared/i18n.ts`](src/shared/i18n.ts), in Uzbek, Russian and English. Russian and English must have every key that Uzbek has, or the build fails. To fix a translation, edit the text there.

## Pull requests

1. Make one change per pull request and describe what it does and why.
2. Run `npm run typecheck` and `npm test`; both must pass.
3. Add or update a test when you change logic.
4. Do not commit API keys, `.env` files or anything under `.insforge/`.

By contributing, you agree that your work is released under the project's [MIT license](LICENSE).
