# FreeSolitaire

Klondike solitaire for Windows, macOS and Linux. No ads, no accounts, no tracking, no payments.

**[Play it in your browser](https://freesolitaire.vercel.app)**, or install the desktop app, which also works offline.

## Playing

- Drag cards between columns, or double-click one to send it to its foundation.
- Choose between drawing one or three cards in **Options**.
- Undo as far back as you like, ask for a hint, or press **Finish** once every card is face up.
- Choose the **Classic** or **Christmas** theme in **Options**. Christmas is the default from 1 December to 5 January.
- Everything can be done from the keyboard. The keys are listed in **Options**.

### The roguelike

Press **Roguelike** for a run of nine Klondike deals, each asking for more points than the last. The full rules, with every relic, curse and boss, are in **[How to play the roguelike](docs/HOW-TO-PLAY-ROGUELIKE.md)**.

- You get a set number of draws from the stock for each deal. Sending cards home one after another builds a streak, worth 10, 20, 30, 40, then 50 points a card. Drawing ends it.
- After a deal, choose one of three **relics**, which bend the rules for the rest of the run, and one of two **curses**, which mark a card with a drawback and a reason to want it.
- Every third deal has a **boss**, who changes one rule and is announced from the start. Beating one earns a redeal, which swaps a bad deal for a new one.
- The **daily run** depends only on your computer's date, so everyone playing on the same day gets the same one, without going online.
- Hopeless deals are thrown out before you see them, and a run is saved after every move.

The Klondike game you were playing waits for you, and roguelike records are kept apart from your Klondike statistics.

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
npm test             # test the rules of both games
npm run test:e2e     # test the game in Chrome and WebKit (run `npx playwright install webkit` first)
npm run simulate     # play 500 roguelike runs automatically and report how they went
npm run tauri build  # build an installer for your system
```

| File | What it does |
| --- | --- |
| `src/engine.ts` | The rules of the game, with no interface code |
| `src/cards.ts` | The card artwork |
| `src/main.ts` | The board, input, animation and saving |
| `src/run.ts` | The rules of the roguelike, with no interface code |
| `src/run-content.ts` | The names and wording of its relics, curses and bosses |
| `src/run-view.ts` | Its interface |
| `src/run-art.ts` | Its artwork |
| `scripts/` | Automatic players that check how hard the roguelike is |
| `src-tauri/` | The desktop app wrapper |

## Licence

The code and card artwork are under the [MIT licence](LICENSE). The bundled Rokkitt typeface is under the
[SIL Open Font License](public/licenses/Rokkitt-OFL.txt).

FreeSolitaire is an independent project and is not affiliated with Microsoft.
