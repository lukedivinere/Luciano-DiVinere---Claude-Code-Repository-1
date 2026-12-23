# Project notes

Snapshot taken 2026-12-23 at commit `2126548`. Based on reading the code, running
the tests, and checking recent GitHub Actions runs. `market-intel/README.md` has
the setup steps and the feature checklist; this file covers how it fits together
and what to watch out for.

## What it is

A stock briefing for a personal portfolio (19 tickers: 9 stocks, 10 ETFs). It
pulls market data, scores each holding with fixed rules, and publishes a web page.
It only collects, ranks and reports: it never trades and is not investment advice.

- Python, SQLite, `yfinance`; no web framework. All of it is in `market-intel/`.
- GitHub Actions runs it and publishes the page to GitHub Pages.

## How a run works

`run_daily.py` calls `pipeline.run()`, then `delivery.deliver()`.

| Step | Module | Notes |
|---|---|---|
| Prices, moving averages, RSI, volume | `collectors/prices.py` | Yahoo; a bad ticker is skipped, not fatal |
| News | `collectors/news.py` | Yahoo headlines, scored by keyword; keeps scores of 5+ |
| Indices | `collectors/indices.py` | S&P, Nasdaq, Dow, Russell, VIX |
| Earnings | `collectors/earnings.py` | Yahoo; Finnhub adds revenue if a key is set |
| Expected move | `collectors/expected.py` | Options implied volatility, else recent volatility |
| Storage | `store.py` | SQLite, one row per ticker per day |
| Score | `ranking.py` | 0 to 6.5 points, weights in `WEIGHTS` |
| Stance | `stance.py` | Constructive / Watch / Neutral / Cautious |
| Why it moved | `explain.py` | One sentence from Claude; needs a key |
| Profit and loss | `portfolio.py` | Uses `PORTFOLIO_JSON`, else `holdings.json` |
| Output | `report.py`, `webreport.py` | Markdown and HTML in `reports/` |

**Score:** uptrend (20-day average above 50-day) 1.5; one point each for price above
the 20-day average, up on the day, volume at least 1.5x average, RSI from 45 to
under 70, and a relevant headline.

## Common changes

- **Holdings:** edit `holdings.json`. For a new ticker, also update `TICKERS` and
  `SECTORS` in `config.py`, and `COMPANY_TERMS` in `collectors/news.py`.
- **Stance cutoffs, feature switches, Claude model:** `config.py`.
- **Score weights:** `ranking.py`.
- **Schedule:** `.github/workflows/daily-briefing.yml`.

## Current state

- All 16 offline test files pass locally (Python 3.13). They use fake data, so they
  do not prove the live sources work.
- The latest run (2026-12-23 20:55 UTC) collected all 19 tickers with no errors and
  deployed the page.
- `ANTHROPIC_API_KEY`, `FINNHUB_API_KEY` and `SMTP_HOST` were empty in that run, so
  the "why it moved" text, Finnhub data and email are all off on the live site.

## Known issues

Found while taking these notes; none are fixed yet.

1. **Holdings are public.** The repo is public, and share counts, average costs and
   cash are in `holdings.json`, its git history and the published page. The P&L commit
   suggests this was intentional, but the `portfolio.py` docstring says holdings are
   never committed.
2. **The `PORTFOLIO_JSON` secret would have no effect.** The workflow does not pass it
   to the script. Passing it would still leave the numbers on the page.
3. **History is lost between scheduled runs.** The database is gitignored and the
   workflow does not save or restore it. So sparklines have only one point, the
   recent-volatility fallback (needs 6 prices) never works, and the cache for Claude's
   explanations would not carry over, costing new API calls each run.
4. **Updates are far less frequent than scheduled.** The schedule asks for every 5
   minutes; GitHub actually starts roughly 2 to 5 runs a day. The page still says
   "auto-refresh 5m", but that only reloads the same page.
5. **News matching is loose.** Keywords match inside other words: "bank" and "urban"
   count as "ban", "federal" as "fed". Also, AIQ, DRAM, QQQM, ROBO, SCHG, SPYM and XLF
   have no keyword list and match only on their ticker.
6. **Email will crash if `SMTP_PORT` is left unset in Actions.** It arrives as an empty
   string, which `int()` rejects. The workflow would show only a warning.
7. **Volume looks low during the day.** A partial day's volume is compared with
   full-day averages, so the unusual-volume point is hard to earn before the close.
8. **The README is slightly out of date.** Its file layout omits several newer modules.

## Suggested order

Decide on 1 first, since it is a privacy choice. Then fix 3, which repairs three
features at once, followed by 6 and 5, which are small.
