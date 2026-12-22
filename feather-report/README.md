# Feather Report

A web app that reads a chat and tells you what it thinks of everyone in it.

You add an export from WhatsApp, iMessage, Instagram, Messenger, Telegram, LINE or KakaoTalk and say which one is you.
Frank, a pigeon, writes a report. After that there are 20 follow-up reports, from what you keep arguing about to what to say
next. Each asks a few questions of its own first, and any of the three writers can write it: Frank, Margot (a dove, matters of
the heart) or Bruce (a goose, tough coach).

Everything is free and open from the first visit. There is no payment code and nobody has to sign up.

## Run it

You need Node 22 or newer.

```bash
npm install
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
npm run dev
```

Open http://localhost:3000. The setup has two made-up chats in it, so you can try everything without exporting your own.

Without Claude credentials the whole site still works, but reports are made by counting (who writes most, who answers last) and
say so at the top.

Every setting is optional and explained in [.env.example](.env.example). Copy it to `.env` to change one.

## What it costs to run

Claude is the only cost. Going by list prices, a report on a very long chat comes to about $0.70 and one on a short chat to about
$0.20. Those are estimates and nobody has measured them yet. So that a busy day can't surprise you, the site stops at 40 written
reports a day from one browser, 80 from one internet address and 200 in total. Change those with `LIMIT_PER_VISITOR`,
`LIMIT_PER_ADDRESS` and `LIMIT_PER_DAY`. The limit per address is also how many chats can be sent from there in a day.

Reports are written by Claude Opus 5.6, which needs an organization with 30-day data retention. If yours has zero data
retention, set `REPORT_MODEL=claude-opus-5-5`. When Claude declines a report, the API tries another Claude model before giving
up (`fallbacks` in `src/server/claude.ts`).

## How a report is made

1. The browser opens the export, keeps the one chat you pick and leaves out all media. Only names, times and text are sent.
2. The server stores the chat encrypted, answers at once and writes the report in the background. It saves as it goes, so you
   can close the page. If the server stops halfway, the report is picked up again the next time someone looks at it.
3. Claude gets the chat with numbered messages, a table of numbers worked out by the app, your answers, and the last few
   reports on the same chat, so a follow-up doesn't repeat them.
4. It quotes by number. The app looks each number up and shows the real message, so a quote can't be made up. Charts come from
   the app's own counts in the same way.

Someone who answers that they don't feel safe with the other person gets a plainer report with no jokes, and a link to
helplines.

## What is kept

- Messages: encrypted, deleted 7 days after the last report, or after 48 hours if no report was ordered.
- Reports and answers: encrypted, kept until they're deleted.
- One cookie, which is how a browser finds its own chats. No analytics.

Until its owner makes a link, a report can only be opened from the browser that ordered it, or after signing in with the same email
address if you've set up email. The privacy page says all this in the app. If you change how the app treats data, change that page too: `src/ui/Info.tsx`.

## Put it online

**With Docker**

```bash
cp .env.example .env    # put your ANTHROPIC_API_KEY in it
docker compose up --build -d
```

Chats, reports and the key that encrypts them are in the `data` volume. Back it up as a whole: without the key in it, nothing
can be read.

**On a server with Node**

```bash
npm ci && npm run build && npm start
```

**Behind a proxy.** Use HTTPS, allow uploads of 25 MB, and have the proxy *replace* `X-Forwarded-For` with the visitor's address.
The limit per address relies on it. Caddy does so by default. For nginx:

```nginx
client_max_body_size 25m;
proxy_set_header Host $host;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Forwarded-For $remote_addr;
```

**On a host that doesn't keep a process running**, such as Vercel. This should work but hasn't been tried. Set `DATABASE_URL` to
a hosted libSQL database, `APP_SECRET`, and `CRON_SECRET`. Have something call `/api/tidy` every hour with the header
`Authorization: Bearer <CRON_SECRET>`, because that's what deletes old messages. Functions need up to five minutes for a report.
Vercel refuses uploads over 4.5 MB, which is a chat of very roughly 100,000 messages.

## The preview

`npm run preview:build` packs the whole app into `preview/dist`, a page that runs without a server. Chats stay in the browser. When
the page is opened as an artifact in Claude, it asks Claude through the account of whoever is looking. Anywhere else it counts.
It shares the screens, questions and instructions in `src/`, and only `preview/` is its own.

## Change it

| To change | Look in |
| --- | --- |
| The name and tagline | `src/brand.ts` |
| Follow-ups: add, remove or reword one, or change its questions | `src/engine/followups.ts` |
| The writers and how they sound | `src/engine/writers.ts` |
| What Claude is told | `src/engine/prompts.ts` |
| The birds | `src/ui/Bird.tsx` and `src/engine/birds.ts` |
| Colours and type | the top of `src/ui/app.css` |
| Which exports can be read | `src/engine/parse/` |
| The example chats and reports | `src/engine/samples/` |

A new follow-up shows up in the list, on the `/follow-ups` page and in the preview by itself, and the tests check that it has
questions, can be ordered and is explained to Claude.

If you change the name, also replace the pictures that have it drawn in: `src/app/opengraph-image.png` and
`src/app/r/[id]/letter.png`. The icons are `src/app/icon.svg` and `src/app/apple-icon.png`.

## Checks

```bash
npm test
npm run typecheck
npm run lint
```

The tests don't call Claude.

## Good to know

- Voice notes, photos and calls aren't read. The writer is told they happened, and nothing about what was in them.
- The interface is in English. Chats can be in any language, and so can reports.
- Export steps change when the apps do. They're in `src/ui/setup/guides.ts`.
- The fonts are Caprasimo, Wix Madefor Text and Shantell Sans, all under the SIL Open Font License.
