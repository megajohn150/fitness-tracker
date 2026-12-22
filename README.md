<div align="center">

# Fitness Tracker

### Weight, measurements, the week's activity and caffeine, in one pocket app

<p>
  <img src="https://img.shields.io/badge/JavaScript-ES_modules-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript ES modules">
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5">
  <img src="https://img.shields.io/badge/CSS-1572B6?style=for-the-badge&logo=css&logoColor=white" alt="CSS">
  <img src="https://img.shields.io/badge/PWA-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA">
</p>
<p>
  <img src="https://img.shields.io/badge/Supabase-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase">
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Cloudflare_Pages-F38020?style=for-the-badge&logo=cloudflarepages&logoColor=white" alt="Cloudflare Pages">
  <img src="https://img.shields.io/badge/platform-iOS_home_screen-000000?style=for-the-badge&logo=apple&logoColor=white" alt="Platform: iOS home screen">
</p>
<p>
  <img src="https://img.shields.io/badge/framework-none-555555?style=for-the-badge" alt="No framework">
  <img src="https://img.shields.io/badge/build_step-none-555555?style=for-the-badge" alt="No build step">
</p>

> Weigh in. Watch the weekly average. Know when the last coffee was.

</div>

---

## Overview

A personal tracker for the numbers around training: body weight with weekly averages, body
measurements, the weekly activity plan, a caffeine limit based on how long is left before
sleep, and a steps / treadmill-minutes / kcal converter that talks to Apple Health.

Plain HTML, CSS and ES modules, with no framework and no build step. Data lives in Supabase,
and the app keeps working offline.

## Features

### Weight and body
- Daily weigh-ins with a weekly average and a trend chart
- Advice from the weekly change, once three weigh-ins are in: gaining too fast says how many calories to cut, too slow says how many to add
- Bulk and cut phases, each with its own start date and history
- Body measurements every Monday, with the change since the start

### The week
- A weekly activity plan and an energy balance you can edit with a tap
- Steps left for the day, and a weekly review that plans the week after it
- A converter between steps, incline, flat and stepper minutes, and kcal, with rates you can change
- Add the converted steps to Apple Health, or import today's steps from it, through iOS Shortcuts
- A cardio timer that tops Health up to the steps you really made, without counting the phone's own twice

### Everyday
- A caffeine limit that shrinks as bedtime gets closer
- A gym bag checklist and notes, with a confirmation before anything is deleted

### Under the hood
- Offline-first: changes wait in an outbox and sync when the connection is back
- Works with no backend at all: leave the config empty and everything stays in the browser
- Installs to the iPhone home screen and opens without browser chrome

## How it is built

| Part | What it uses |
|---|---|
| App | `index.html` + `css/app.css` + ES modules in `js/` |
| Data | Supabase (Postgres + Auth), or the browser's storage when unconfigured |
| Offline | `sw.js`, a service worker for the app shell |
| Hosting | Cloudflare Pages, serving the repository root as is |

## Security

<img src="https://img.shields.io/badge/RLS-every_table-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="RLS: every table"> <img src="https://img.shields.io/badge/sign--ups-closed-555555?style=flat-square" alt="sign--ups: closed">

Every table has row level security that locks each row to its owner, so a signed-in account
sees only its own data. The key in `js/config.js` is the public `anon` key; the `service_role`
key never goes into this repo. New sign-ups are switched off, since the app has one user.

## Run it locally

```bash
python3 -m http.server 8777
```

Then open http://localhost:8777. With `js/config.js` left empty the app stores everything in
that browser, which is handy for trying things out.

## Connect Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open the SQL editor and run `supabase/schema.sql`. It creates the tables and locks every
   row to its owner with row level security. Then run each file in `supabase/migrations/` in
   order; they add what came after the first schema.
3. Authentication → Users → add your account (email + password). Then switch off
   "Allow new users to sign up", so nobody else can create an account with the public key.
4. Project settings → API: copy the project URL and the `anon` key into `js/config.js`. The
   anon key is meant to be public, since RLS is what protects the data. Never paste the
   `service_role` key anywhere in this repo.

## Deploy to Cloudflare Pages

Connect the GitHub repository in the Cloudflare dashboard and create a Pages project with:

- **Build command:** `printf "export const BUILD = '%s';\n" "$CF_PAGES_COMMIT_SHA" > js/build.js`
- **Build output directory:** `/`

The build command only writes the commit being published into `js/build.js`, so the app can show
it under More → Settings → Version. It is the first seven characters of the commit, the same as
`git log --oneline`. Opened locally, or without the build command, it reads "local".

Every push to `main` publishes the site.

## On the phone

Open the deployed URL in Safari → Share → Add to Home Screen. The manifest and
`apple-mobile-web-app-capable` make it open without browser chrome, so it behaves like an app.

## Project layout

```
index.html          markup for every view
css/app.css         the whole design system
js/config.js        Supabase URL + anon key
js/build.js         commit shown in Settings, filled in on deploy
js/db.js            data layer: Supabase, or this browser when unconfigured
js/calc.js          dates, weekly grouping, caffeine tiers, unit conversion and rates
js/app.js           rendering, navigation and actions
supabase/           schema and migrations
tests/              node --test — the pure helpers in js/calc.js and the offline queue and sync in js/db.js (fake Supabase)
```

## Conversion rates

Everything is expressed in steps, which keeps the rules consistent. These are the defaults; tap
any value in the Rates card of the calculator to change it. Custom rates are kept on the device,
and "Reset to defaults" brings the originals back.

| Rate | Default |
|---|---|
| incline minute | 262 steps |
| flat minute | 120 steps |
| stepper minute | 400 steps |
| step | 0.043 kcal |

The kcal per minute shown below the rates is worked out from them (262 × 0.043 = 11.27 kcal for
an incline minute, 120 × 0.043 = 5.16 for a flat one).

## Apple Health

A web page cannot read or write Apple Health, so the calculator hands the work to three iOS
Shortcuts. Create them once on the iPhone; the names must match exactly.

**`Add steps`** — the "Add steps to Health" button (shown when the result is in steps) runs it
and passes the number as the shortcut input.
1. New shortcut, named `Add steps`.
2. Action **Log Health Sample**: type *Steps*, value *Shortcut Input*, unit *count*. Leave the
   date empty to log it at the moment you run it.

**`Get steps`** — the "Import from Health" button runs it.
1. New shortcut, named `Get steps`.
2. **Find Health Samples** where type is *Steps* and start date is *today*.
3. **Calculate Statistics**: *Sum*.
4. **Copy to Clipboard**.

**`Finish cardio`** — the "Finish workout" button runs it and passes the total Health should read
(steps before cardio + minutes × the machine's rate). The shortcut adds only what is missing.
1. Duplicate `Get steps`, name the copy `Finish cardio` and delete **Copy to Clipboard** at the end.
2. Add **Calculate**: *Shortcut Input* − *Sum* (the result of Calculate Statistics).
3. Add **Round Number**: *Calculation Result* to the *ones place*.
4. Add **If**: *Rounded Number* *is greater than* 0.
   - inside it, **Log Health Sample**: type *Steps*, value *Rounded Number*, unit *count*;
   - then **Show Notification**: *Added Rounded Number steps*;
   - under *Otherwise*, **Show Notification**: *Nothing to add*.

After "Get steps", back in the app the button turns into "Paste steps from Health"; tap it and confirm iOS's paste
prompt. A result passed back by URL would open Safari instead of the home-screen app, and the
two do not share storage, which is why the clipboard is used. The app has no way to return from
the Shortcuts app by itself, so switch back to it by hand. Shortcuts only run on an iPhone.

## License

MIT, see [LICENSE](LICENSE).
