# Lucky Foil

Free-play scratch tickets in one page: six tickets, each with its own rules, look, prize table and exact odds. The home screen shows all six; tap one to buy it and
open it, ready to scratch, and All tickets (or Esc) takes you back once it is done. Scratch
with a finger or the mouse anywhere on one sheet of foil over the whole play area, or press Reveal all. Each ticket is printed like a paper one: torn edges, a stub with a barcode (decoration only) and ticket number. Works offline and installs as an app (PWA).
**Free credits only:** no real money, nothing to buy, nothing to cash out. You start with 5,000.00 credit, kept on
your device under its own storage key (`luckyFoil5`), separate from Nightcap 21, Velvet River 6 and Chime Rush 40.
Nothing here is a real lottery, and the tickets, names and artwork are original.

## The tickets

| Ticket | Price | How it wins | Top prize | Any prize | Return to player |
| --- | ---: | --- | ---: | ---: | ---: |
| Cherry Trio | 1.00 | the same amount 3 times on a 3x3 grid wins that amount | 5,000.00 | 1 in 4.45 | 59.00% |
| Comet Numbers | 2.00 | your numbers against 2 winning numbers; a comet wins its prize at once | 10,000.00 | 1 in 3.87 | 60.50% |
| Pearl Diver | 3.00 | find a pearl, win the prize under it; twin pearls pay double | 15,000.00 | 1 in 3.48 | 64.00% |
| Lantern Rows | 5.00 | three alike in a row win that row's prize; a multiplier box (x1 to x10) multiplies the total | 20,000.00 | 1 in 3.41 | 67.00% |
| High Card Duel | 10.00 | each of your 6 cards that beats the dealer's card wins its prize (ties lose); a crown in the bonus box wins | 25,000.00 | 1 in 3.62 | 72.50% |
| Golden Vault | 20.00 | 3 keys open the vault and win its prize; each money bag wins the prize under it | 50,000.00 | 1 in 2.70 | 75.00% |

These are exact figures, not estimates: the full prize table for each ticket, with odds for every prize, is in the
Menu under Tickets. Every ticket is drawn on its own, so the odds never change with what came before.

## How a ticket is decided

When you buy, a seeded draw (seed from `crypto.getRandomValues`) picks one row of the ticket's prize table, or no
prize, with exactly the published odds. The ticket's face is then printed to show that result under its rules, the
way paper scratch tickets are printed: scratching only uncovers it. Your prize is added to your credit when every spot
is uncovered. A spot counts as uncovered once most of its foil is gone. Finish a ticket before buying the next one or
switching tickets; a reload carries on with the same ticket, and what you scratched stays scratched: the strokes are
kept with the ticket, by the row of spots they are in, so they fit any screen shape. A ticket keeps the foil it was bought with.

- Menu tabs: **Play** (the current ticket, sound and scratch tool, and your own results: totals, then per ticket
  bought, spent, won, your return),
  **Tickets** (pick one; its prize table and exact odds), **Look** (foil: silver, gold, copper, holo; scratch with a
  coin or, wider, the edge of a plastic card), **Rules**, **More** (reset credit to 5,000.00 with a confirm step, blocked while a ticket is
  in play; the Android test app to download, on the web only). The game's version is at the end of every tab.
- The back button or gesture goes one step back, like the header's arrow: out of a big win or the Menu, then from a
  ticket to the shop, then out of the game. A ticket in play stays.
- Keys: Space or Enter buy, R reveal all, 1 to 6 pick a ticket, Esc all tickets, M sound, ? rules.
- Clearing your results asks first, like the credit reset. "Last win" is the last prize you won: a ticket without one leaves it as it was.
- The prize is saved the moment the last spot is open. Only then the winners light up one after another and coins fly to
  your credit on screen, or the big win screen opens. At rest at most one picture moves, now and then.
- Motion (tickets moving, foil shreds, coins on a win, pulsing winners, the message pill) is off with reduced motion;
  Reveal all then uncovers at once.

## Files

- `index.html` (page), `css/app.css`, `js/engine.js` (prize tables, the draw, printing and reading a face; no DOM),
  `js/app.js` (screen, scratch canvas, sound, Menu).
- `app/`: an Android app made from these same files, for local test builds only (see `app/README.md`)
- `sw.js`, `precache.json`, `manifest.webmanifest`, `icon-*.png`, `apple-touch-icon.png`: offline cache and install.
- `sounds/`: Kenney CC0 clips with their licence files. The scratch sound is filtered noise made in the browser.
- `tools/icons.html` draws the icons (`?save` with `npm run serve` running writes them).

## Tests

```
npm test
```

Engine tests with `node:test`: the published odds, return and top prizes equal the exact figures from the prize
tables; every prize row and every way of printing it reads back, by the rules alone, to exactly that prize; losing
tickets read as nothing; faces follow their rules; a simulation of 400,000 tickets of each kind matches every row's
odds (chi-square) and the return (within 4 standard errors); a damaged saved ticket is refused.

UI tests run in a browser: `npm run serve`, then open http://127.0.0.1:5193/tests/ui.html. They play the real app in
a frame through a `?test`-only hook that chooses the next ticket's prize row: buying, scratching with pointer events,
the home grid (a tap buys and opens, All tickets goes back), the gaps between spots scratching off, every picture having a real size, Reveal all, wins paid, not enough credit, each of the six tickets, reload, keys, credit reset, Look, and layout at
355x640, 412x915 and 1280x800. Your saved game is put back afterwards.

Shared tooling comes from [arcade-kit](https://github.com/Evirtual/arcade-kit), a dev dependency pinned to a release tag (`npm install` fetches it). The local server, the offline file list and the UI test runner run from the package, and the test-and-deploy pipeline is its reusable workflow. `sw.js` and `js/version.js` are copied in by `npm run kit`; do not edit them here, CI fails if they differ from the pinned kit. To move to a newer kit: `npx arcade-kit bump vX.Y.Z` (see the kit's README).

Deploys: every push to main runs the engine tests and the UI tests in headless Chromium on GitHub Actions. Only if they
all pass is the commit published to GitHub Pages. The deploy stamps the commit id into `sw.js` (so installed copies
update) and writes `version.json`, shown at the end of every Menu tab. After adding or removing a sound, image,
script or stylesheet, run `npm run precache` to refresh `precache.json`; CI fails if it is out of date.
