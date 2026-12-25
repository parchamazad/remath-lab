# Remath Lab

Fourteen interactive maths modules for adults who want to refresh what they once knew and take it further, from the number line to chaos, game theory and networks. By [Mahdi Parcham Azad](https://parchamazad.com/).

**Open it: [parchamazad.com/remath-lab](https://parchamazad.com/remath-lab/)**

[![The playground of module 12: a diagram of the logistic map, where one line splits into two, then four, then a cloud of orange dots as the dial goes from 2.5 to 4](docs/screenshot.png)](https://parchamazad.com/remath-lab/12-chaos)

Every module has a short check to see whether you can skip it, an explanation with worked examples, a playground to experiment in, and practice problems with full solutions.

## Why I made this

I got too comfortable letting AI do my calculations. I stopped checking them, and after a while I found myself far from maths. I made this to keep my mind active.

I'm a curious researcher, not a mathematician. I built it with the help of several AI models and a lot of auditing. The numbers on the pages are calculated from their formulas, and an automatic checker recomputes them. I'm sharing it for anyone with the same interest.

No mathematician has reviewed it yet. If you find a mistake, please [open an issue](https://github.com/parchamazad/remath-lab/issues) or write to contact@parchamazad.com.

## Run it on your computer

Download the project and open `index.html` in a browser. There is nothing to install and no server to run. The site makes no network requests, and your progress stays in your browser.

It needs a recent browser (Safari 16.4 or later, or a current Chrome, Edge or Firefox) with JavaScript turned on.

## Modules

1. Numbers and the number line
2. Fractions, ratios and percentages
3. Functions and graphs
4. Exponentials and logarithms
5. Sequences and iteration
6. Cellular automata and emergence
7. Probability and expected value
8. Normal and heavy-tailed distributions
9. Rates of change
10. Feedback and epidemics
11. Dynamical systems
12. The logistic map and chaos
13. Game theory
14. Networks and power laws

## How it is built

Plain HTML, CSS and JavaScript, with no libraries and no build step.

- `index.html` and `01-…` to `14-…`: the pages
- `assets/js/core.js`: the calculator and the shared maths
- `assets/js/ui.js`: navigation, exercises and charts
- `assets/js/m01.js` to `m14.js`: each module's exercises and playground
- `scripts/`: the checker

Numbers in the text are not typed in by hand. The page computes them from the expression stored beside them, for example `<span data-calc="2^10"></span>`.

## Check it

With Node.js 22 or later:

```bash
node scripts/check.mjs
```

The checker recomputes the numbers on the pages with separate code, tests the generated exercises, and confirms that the site loads nothing from the internet. It takes about three minutes. GitHub runs it after every change.

## Licence

Copyright (c) 2026 Mahdi Parcham Azad. Free for noncommercial use, including personal study, teaching and research. Selling it, or bundling it into a paid product or service, needs separate permission.

- **Code** (`assets/js/`, `assets/css/`, the pages' inline scripts and `scripts/`): [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0). See `LICENSE`.
- **Teaching content** (text, figures, exercises, worked solutions and documentation): [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). See `LICENSE-CONTENT`. The Parcham Azad name and logo are not included.
- **Fonts** (`assets/fonts/`): their makers' own open licences. See `assets/fonts/LICENSE.txt`.
