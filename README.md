# MPHO

A holiday gift planner. Keep the little things people mention during the year, turn them into gift ideas, track the shopping and the budget, get everything wrapped, and plan with family and friends. *Mpho* means "gift" in Sesotho and Setswana.

## Link to live app

https://gift-holiday-planner-production.up.railway.app/

## Run it

You need Node 24 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Sign-in is switched off for now, so you land in a planner with sample data. No configuration is needed.

Each browser gets its own planner and is remembered by a cookie. Clearing cookies, or using another browser, starts a new one. To bring back accounts, set `MPHO_SIGN_IN=on` in `.env` and restart.

| Command | What it does |
| --- | --- |
| `npm run dev` | App and API on one address. Pages update as you edit `src/` |
| `npm run dev:server` | The same, and restarts when files in `server/` or `shared/` change |
| `npm run build` then `npm start` | Type-checks, builds and serves the production version |
| `npm test` | Rules (budget, statuses, draws, matching) and the API, including privacy |
| `npm run test:e2e` | Builds, then drives the app in your installed Chrome or Edge against a temporary database |

## What it does

- **Dashboard**: countdown, totals, estimated and paid amounts per person, gift progress, reminders, recent activity
- **My Recipients**: profiles and a memory journal. Any memory can become a gift idea
- **Gift Ideas**: suggestions with a reason taken from the profile. Save, add to the list, or turn down for good
- **Shopping List**: prices, links, shops, deliveries and returns, with budgets overall, per person and per category
- **Gift Preparation**: bought, paper, wrapped, tag, card and handed over, with notes and card messages
- **Secret Santa**: draw names with a limit and pairs to keep apart. Each person gets a private page, and not even the organiser can see the matches
- **Shared Planning**: groups that claim gifts so nothing is bought twice, with comments and live updates. A person can be hidden from chosen members to keep a surprise

## Configuration

Copy `.env.example` to `.env`. Everything in it is optional.

| Variable | Purpose |
| --- | --- |
| `PORT` | Port to listen on. Default 3000 |
| `MPHO_DB` | Database file. Default `data/mpho.db` |
| `MPHO_SIGN_IN=on` | Ask people to create an account or sign in. Off by default |
| `TRUST_PROXY` | Number of reverse proxies in front of the app, so it recognises HTTPS and client addresses |
| `MPHO_AI=on` | Use a Claude sign-in stored on this machine by `ant auth login` |
| `ANTHROPIC_API_KEY` | Or use an API key |
| `MPHO_AI_MODEL` | Default `claude-opus-5-5` |

### Gift ideas written by Claude

Without credentials, ideas come from a built-in library of about 100 gifts, matched by rules. The app labels them as such and never presents them as AI.

With credentials, the Gift Ideas page also offers Claude. Requests are made by the server, so credentials never reach the browser, and they are billed to your Anthropic account. MPHO sends the relationship, age group, interests, personality, favourites, dislikes, budget, gifts already considered and journal notes. It leaves out the person's name, birthday and private notes, but journal notes are sent as written, including any names in them. Each user can turn this off in Settings. If a request fails, the library answers and a notice says so.

Model fallback is enabled: if the chosen model declines a request, the API may answer with another Claude model.

## Going live

- Set `MPHO_SIGN_IN=on`, so people can reach their planner from any device.
- Serve it over HTTPS behind a reverse proxy and set `TRUST_PROXY`. Invite links use the address people open the app on, so links made on `localhost` only work on your own computer.
- All data, photos included, is in the database file. Back up the `data/` folder while the app is stopped.
- Run one instance. Live updates and rate limits are kept in memory, so several instances would need a message broker. `server/bus.ts` is the place to add it.

## Not included

- **Email.** Invites are links to copy or send by WhatsApp. There is no password reset, so a forgotten password cannot be recovered.
- **Live shop prices.** Library prices are rough guides in rand, scaled for other currencies. Shop links open a search.
- **Currency conversion.** Changing the currency changes the symbol, not the amounts.

## How it is organised

```
shared/   Rules and types used by both sides: budget, statuses, draws, matching, validation
server/   Express API, SQLite storage, sessions, sharing, Claude
src/      React client: pages, dialogs, UI components, styles
public/   Illustrations, made for this project
tests/    Rules, API and browser tests
```

Passwords are hashed with scrypt and sessions use HTTP-only cookies.
