# FreeSolitaire

Klondike solitaire for Windows, macOS and Linux. No ads, no accounts, no tracking, no payments.

**[Play it in your browser](https://freesolitaire.vercel.app)**, or install the desktop app, which also works offline.

## Playing

- Drag cards between columns, or double-click one to send it to its foundation.
- Choose between drawing one or three cards in **Options**.
- Undo as far back as you like, ask for a hint, or press **Finish** once every card is face up.
- Choose the **Classic** or **Christmas** theme in **Options**. Christmas is the default from 1 December to 5 January.
- Everything can be done from the keyboard. The keys are listed in **Options**.

Your game and statistics are saved on your own computer, in the app or in your browser, and never leave it.

## Installing

There is no official release yet. Test installers are attached to each successful run of the
[Build workflow](../../actions/workflows/build.yml); you need to be signed in to GitHub to download them.

The installers are not signed yet, so Windows and macOS will warn you about an unknown developer.

## Developing

You need [Node.js](https://nodejs.org) 22 or later. Building the desktop app also needs [Rust](https://rustup.rs) and
[Tauri's system packages](https://tauri.app/start/prerequisites/).

```bash
npm install
npm run dev          # play in a browser at http://localhost:5173
npm run tauri dev    # run the desktop app
npm test             # test the rules
npm run test:e2e     # test the game in Chrome and WebKit (run `npx playwright install webkit` first)
npm run tauri build  # build an installer for your system
```

| File | What it does |
| --- | --- |
| `src/engine.ts` | The rules of the game, with no interface code |
| `src/cards.ts` | The card artwork |
| `src/main.ts` | The board, input, animation and saving |
| `src-tauri/` | The desktop app wrapper |

## Licence

The code and card artwork are under the [MIT licence](LICENSE). The bundled Rokkitt typeface is under the
[SIL Open Font License](public/licenses/Rokkitt-OFL.txt).

FreeSolitaire is an independent project and is not affiliated with Microsoft.
