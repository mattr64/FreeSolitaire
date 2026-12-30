# How to play the roguelike

It's Klondike solitaire, nine times over. Each deal asks for more points than the last and gives you only so many draws from the stock. Between deals you pick up powers that bend the rules, and curses that make trouble. Pass all nine deals and you win the run.

**[Play it in your browser](https://freesolitaire.vercel.app)**, or in the desktop app: press **Roguelike** at the top right.

![Deal 3 of a run, against the Jailer](images/roguelike-board.png)

## The basics

The moves are ordinary Klondike:

- Build columns downwards in alternating colours: a red 6 goes on a black 7.
- Only a king can go in an empty column.
- Send each suit home to its foundation in order, from ace to king.
- Click the stock to draw a card.

Three things are different.

**You're playing for points.** Reach the target and the deal is passed on the spot. You don't have to clear the board, though clearing it always passes.

**Draws run out.** Every draw from the stock uses one up. Moving cards around the table is free, and so is turning the stock over when you reach the end.

**You can't peek.** Undo works until you draw or turn over a card. After that, the move stands.

## Scoring

| What you do | Points |
| --- | --- |
| Send a card home | 10, times your streak |
| Turn over a face-down card in a column | 5 |

Your **streak** is how many cards you've sent home since you last drew. The first scores 10, the next 20, then 30, 40 and 50, and it stays at 50 until you draw. Drawing sets it back to the start. Moving cards between columns doesn't.

So three cards sent home one after another score 60, but with a draw before each they score 30.

Taking a card back off a foundation and sending it home again scores nothing.

Draws you have left when you pass a deal add 10 points each to your total for the run. They don't carry over to the next deal, unless you have Rainy Day.

## The nine deals

| Deal | Target | Draws |
| --- | --- | --- |
| 1 | 100 | 30 |
| 2 | 170 | 30 |
| **3, boss** | depends on the boss | 30 |
| 4 | 350 | 25 |
| 5 | 480 | 25 |
| **6, boss** | depends on the boss | 25 |
| 7 | 900 | 18 |
| 8 | 1,200 | 18 |
| **9, boss** | depends on the boss | 18 |

Hopeless-looking deals are thrown out before you see them. Hard ones aren't.

## Between deals

![Choosing a relic and a curse](images/roguelike-reward.png)

After each deal but the last you take **one relic from three**. After deals 1, 2, 4, 5, 7 and 8 you also take **one curse from two**. Beating a boss at deal 3 or 6 gives you a redeal instead of a curse.

You can look over your relics and curses at any time with **Your run**.

### Relics

Relics last for the whole run and work by themselves.

| Relic | What it does |
| --- | --- |
| **Open Door** | Any card can move to an empty column, not just a king. |
| **Painted Hearts** | Hearts count as both red and black in columns. |
| **Painted Spades** | Spades count as both red and black in columns. |
| **Missing Step** | In columns, red cards can skip a rank, such as a red 6 on a black 8. |
| **Sleight of Hand** | You can play either of the top two waste cards. |
| **Handful** | Each draw turns over three cards, not one. The first time you turn the stock over in a deal gives 8 draws. |
| **Free Refill** | Your first draw after sending a card home costs nothing. It still ends your streak. |
| **Clean Sweep** | Emptying a column gives 2 draws, once per column in each deal. |
| **Black Cat** | Sending a cursed card home gives 2 draws. |
| **Rainy Day** | Up to 10 unused draws carry over to your next deal. |
| **Long Breath** | Drawing lowers your streak by one instead of ending it. |
| **High Wire** | Your streak starts at ×2 and can reach ×10, not ×5. |
| **Dominoes** | Turning over a face-down card in a column adds one to your streak. |
| **Favourite** | The suit of the first card you send home scores double for that deal. |
| **Quartet** | Sending home all four cards of a rank gives 2 draws and 50 points. |
| **Head Start** | The most deeply buried ace starts each deal already home. |
| **Peephole** | You can see the next face-down card in every column, and the next card in the stock. |

### Curses

A curse marks one card for the rest of the run. That card turns up cursed in every deal. Each curse has a drawback, and a reason to want it.

| Curse | The bad | The good |
| --- | --- | --- |
| **Leaden** | It can only move on its own, not with other cards. | Scores triple. |
| **Thorny** | Nothing can be placed on it in a column. | Scores triple. |
| **Thirsty** | Turning it over costs 2 draws, once per deal. | Sending it home gives 6. |
| **Jealous** | Sending it home ends your streak. | Scores 60 extra. |
| **Haunted** | While it's face up and not home, your streak can't pass ×2. | Scores 60 extra. |

## Bosses

Deals 3, 6 and 9 each have a boss, who changes one rule for that deal. You always know who's next, so you can choose relics to suit. A run has three of the six, never the same one twice.

Targets differ because some bosses are harder than others.

| Boss | The rule | Target at deal 3 | Deal 6 | Deal 9 |
| --- | --- | --- | --- | --- |
| **The Miser** | The stock can't be turned over. You go through it once. | 200 | 530 | 1,350 |
| **The Gatekeeper** | Nothing can move to an empty column, not even a king. | 160 | 400 | 980 |
| **The Dyer** | Columns are built in matching colours: red on red, black on black. | 280 | 680 | 1,650 |
| **The Heckler** | Your streak can't pass ×2. | 250 | 470 | 900 |
| **The Tollkeeper** | Moving cards between columns costs 1 draw each time. | 150 | 310 | 680 |
| **The Jailer** | One suit can't go home until 8 other cards have. The bar at the top says which. | 200 | 530 | 1,350 |

## Redeals, and losing

A **redeal** swaps the deal you're on for different cards. The target and the boss stay the same. You start with one, and earn another for beating the boss at deal 3 and at deal 6.

When there's nothing left to draw, an **End deal** button appears. You can still make any moves left on the table first. If you have a redeal you can use it. If you don't, ending the deal ends the run.

## Daily and free runs

- The **daily run** is the same for everyone playing on the same date: same cards, same relics on offer, same bosses. Try it as often as you like. It keeps your best result and counts your tries.
- A **free run** is new every time.

You can have one of each on the go, along with your ordinary Klondike game. All three are saved as you play, on your own computer. Two people on different versions of the game may get different daily runs.

## Tips

- **Finish with the table before you draw.** A draw costs you twice: once from your draws, and once from your streak.
- **Save cards up.** If two or three cards are ready to go home, look for moves that free a fourth, then send them all in a row.
- **Turn over face-down cards early.** That's where the points and the aces are hiding.
- **Read the next boss before you choose a relic.** Open Door does nothing against the Gatekeeper, and High Wire can't help much against the Heckler.
- **Look at the card as well as the curse.** Leaden and Thorny cards score triple, so they're worth most late in a streak.
- **Try to keep a redeal back.** You can only earn two more in a run, and the last three deals give you just 18 draws each.

## Keys

| Key | What it does |
| --- | --- |
| Arrow keys | Move around the board |
| Enter | Pick up, drop or draw |
| D | Draw |
| F | Send a card home |
| H | Hint |
| U | Undo |
| I | Your run, relics and curses |
| R | Redeal |
| F2 | Roguelike menu |
