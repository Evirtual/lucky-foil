<div align="center">

<img src="icon-192.png" width="112" alt="">

# Lucky Foil

Six scratch tickets with the true odds

[![Tests](https://github.com/Evirtual/lucky-foil/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/Evirtual/lucky-foil/actions/workflows/deploy.yml) [![Version](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2FEvirtual%2Flucky-foil%2Fmain%2Fapp%2Fandroid%2Fapp%2Fbuild.gradle&search=versionName%20%22(%5B%5E%22%5D%2B)%22&replace=%241&label=version&color=6a4fb0)](https://github.com/Evirtual/lucky-foil/commits/main) [![Play](https://img.shields.io/badge/play-in%20your%20browser-e0b450)](https://luckyfoil.edgarasneverdauskas.com/) [![Android](https://img.shields.io/badge/android-test%20app-3a9a5b)](https://github.com/Evirtual/lucky-foil/releases/latest)

[**Play**](https://luckyfoil.edgarasneverdauskas.com/) · [How it was made](https://articles.edgarasneverdauskas.com/arcade-lucky-foil/) · [More games](https://arcade.edgarasneverdauskas.com/)

</div>

Pick a ticket and scratch it with a finger or the mouse. Every ticket shows its exact odds, and nothing here is a real lottery.

Play credit only: no real money, nothing to buy and nothing to cash out. No ads. It works offline, and your progress stays on your device.

## Tickets

<table>
<tr><th width="240">Ticket</th><th width="140">Price</th><th width="160">Top prize</th><th width="150">Any prize</th><th width="150">Pays back</th></tr>
<tr><td>Cherry Trio</td><td>1.00</td><td>5,000.00</td><td>1 in 4.45</td><td>59%</td></tr>
<tr><td>Comet Numbers</td><td>2.00</td><td>10,000.00</td><td>1 in 3.87</td><td>60.5%</td></tr>
<tr><td>Pearl Diver</td><td>3.00</td><td>15,000.00</td><td>1 in 3.48</td><td>64%</td></tr>
<tr><td>Lantern Rows</td><td>5.00</td><td>20,000.00</td><td>1 in 3.41</td><td>67%</td></tr>
<tr><td>High Card Duel</td><td>10.00</td><td>25,000.00</td><td>1 in 3.62</td><td>72.5%</td></tr>
<tr><td>Golden Vault</td><td>20.00</td><td>50,000.00</td><td>1 in 2.70</td><td>75%</td></tr>
</table>

“Pays back” is the average return over a very long time. All of it is below 100%, so in the long run credit goes down.

## How to play

- Tap a ticket to buy it, then scratch the foil, or press **Reveal all**.
- You start with 5,000.00 in credit. The Menu can set it back to that when no ticket is in play.
- The Menu has every ticket’s full prize table, and other foils to scratch.

## For developers

Plain HTML, CSS and JavaScript, with no build step.

```
npm install
npm run serve    # play it here
npm test         # odds, prizes
npm run test:ui  # in a browser
```

How it works inside, and how the tests and releases run: [DETAILS.md](DETAILS.md)
