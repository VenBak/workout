# Recomp

A workout planner and cut tracker that runs entirely in the browser. It builds a training split for however many days a week you can train, lists every common gym exercise with variations, and logs workouts, calories and body weight so you can see whether you are losing fat while keeping muscle.

No build step and no dependencies for the site itself. Data is stored in your browser, and in MongoDB if you set up accounts.

## Features

**Plan.** Choose 1 to 7 training days, which weekdays, and how long a session can be. Recomp picks an evidence-based split for that number of days (full body for 1–3 days, upper/lower for 4, upper/lower plus push/pull/legs for 5, push/pull/legs twice for 6), and you can switch to the alternatives. With fewer days, each session covers more muscles; with short sessions, lower-priority exercises are dropped first; with time to spare, sets are added. Small isolation exercises are paired into supersets to save time.

The plan is built to be easy on the shoulders: one heavy press per upper day, dumbbell and machine presses as defaults, a light rotator-cuff warm-up before pressing, face pulls that are never cut, and at least as many pulling sets as pressing sets each week. Every exercise can be swapped for another that trains the same muscle. You can also build your own sessions from any exercises, name them, see an estimated duration and pick them in the log. A side panel shows weekly sets per muscle against the 10–20 set range and the pressing-to-pulling balance.

**Exercises.** Over 130 exercises, including stretches, across 22 groups, with pictures, and you can add your own, each with the muscles it also works, a form tip and variations. Filter by muscle, equipment and type, and add any exercise to today's log.

**Log.** A month calendar showing trained days, the net calorie balance and weight for each day. For each day you can:

- log the workout (fill it in from the plan, then record kg and reps per set; the last session's numbers appear as hints),
- log food either from a list of about 120 foods by quantity or by typing a calorie number,
- enter calories burned in training,
- enter your body weight.

**Weight.** Weigh-ins with a 7-day average trend line, the rate of change over the last four weeks, and an assessment against a safe rate of loss.

**Overview.** This week's sessions shown as plates on a barbell, plus gym visits, average weight and average daily deficit, each compared with the previous week (green or red arrow and percentage).

## How the numbers work

The deficit for a day is

$$\text{deficit} = \text{BMR} + \text{everyday activity} + \text{burned in training} - \text{eaten}$$

A negative result is a surplus. You enter your BMR once in Settings. "Everyday activity" is an optional fixed daily amount for walking and moving around, which BMR does not include; leave it at 0 if you log that as burned calories instead.

The BMR estimator uses Mifflin–St Jeor:

$$\text{BMR} = 10W + 6.25H - 5A + s, \qquad s = +5 \text{ (male)}, \; -161 \text{ (female)}$$

with weight $W$ in kg, height $H$ in cm and age $A$ in years. If you enter a body-fat percentage it also shows Katch–McArdle, $370 + 21.6 \cdot \text{lean mass (kg)}$.

Percentage changes on the overview are $(\text{this period} - \text{previous}) / |\text{previous}|$. Whether an arrow is green or red depends on your goal (lose, maintain or gain).

## Deploy on GitHub Pages

1. Create a new repository and push these files to the `main` branch.
2. In the repository, go to **Settings → Pages**.
3. Under **Build and deployment**, choose one of:
   - **GitHub Actions**. The included workflow (`.github/workflows/deploy.yml`) publishes the site on every push to `main`.
   - **Deploy from a branch**, with branch `main` and folder `/ (root)`. The workflow file is then unused and can be deleted.
4. The site appears at `https://<your-username>.github.io/<repository-name>/` after a minute or two.

**When updating, upload every file.** Each file is marked with the release it belongs to; if some are out of date, the site shows a banner naming them instead of breaking silently. Script and style links carry a version number, so browsers fetch the new files straight away.

## Run locally

Open `index.html` directly in a browser, or serve the folder:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Goals, tips and their sources

On the Goals page you pick up to three training goals (muscle, bodybuilding, strength, sport performance, injury resistance, easing back from pain). `js/coach.js` turns the log into weekly targets, next-set targets and forecasts. Every rule, formula and source is in `js/data/science.js` and shown on the "How it works" page, together with your own numbers. The full literature review is in `docs/`.

## Accounts, database and reminders

The website is static, and a web page cannot talk to MongoDB directly, so the `server/` folder holds a small API that does. It runs on Vercel's free Hobby plan. Until you set it up, the site works as before with everything in the browser.

1. **MongoDB Atlas.** Create a database user for this app and, under Network Access, allow `0.0.0.0/0` (Vercel has no fixed address, so use a long random password). Copy the connection string from **Connect → Drivers**.
2. **Email.** With Gmail, turn on 2-step verification and create an app password. Any other SMTP provider works too.
3. **Vercel.** Import this repository, set **Root Directory** to `server`, and add the environment variables listed in `server/.env.example`: `MONGODB_URI`, `SITE_URL`, `SMTP_USER`, `SMTP_PASS`, `CRON_SECRET`, and optionally `ADMIN_EMAIL`. Deploy.
4. **Check.** Open `https://YOUR-PROJECT.vercel.app/api?r=health`. It should answer `"ok":true,"database":true,"email":true`.
5. **Connect the site.** Put `https://YOUR-PROJECT.vercel.app/api` in `js/config.js` and push.

**Never put the connection string in `js/` or commit it.** Everything on GitHub Pages is public.

How it works: the browser keeps a working copy and syncs it in the background, so the app also works offline. Changes from two devices are merged; if both changed the same value, the device that syncs last wins. Passwords are stored as scrypt hashes. Reminders are checked once an hour by the schedules in `server/vercel.json`, and are skipped when the thing is already logged. Data is stored per user and per app (`app=recomp`), so other sites can share the same accounts by adding their address to `EXTRA_ORIGINS`.

Run it locally with `cd server && npm install && cp .env.example .env && npm run dev`.

## Pictures

The exercise pictures come from [free-exercise-db](https://github.com/yuhonas/free-exercise-db), released into the public domain (Unlicense).

## Your data

Without an account, everything is stored in your browser's `localStorage`: per device, per browser and per web address, and nothing is uploaded. That has consequences worth knowing:

- **Safari clears it** for a site you have not opened in about seven days of Safari use. On an iPhone, add the site to your Home Screen (Share → Add to Home Screen) and use it from there: Home Screen web apps are not subject to that limit. Data entered in Safari and in the Home Screen app is stored separately, so export from one and import into the other when you switch.
- **Private windows, in-app browsers** (links opened from chat or social apps) **and clearing browsing data** lose it.
- **All GitHub Pages sites under the same `username.github.io` address share one storage area.** If another of your sites calls `localStorage.clear()`, for example on logout or reset, it wipes Recomp's data too. In those sites, remove only their own keys with `localStorage.removeItem(...)`.

**Settings → Your data** shows what is saved in this browser, whether the browser has agreed to keep it, and when you last exported a backup. Use **Export backup** regularly, and **Import backup** to restore it or move to another device. If saved data ever cannot be read, the app sets it aside untouched instead of overwriting it, and offers it for download in Settings.

## Project structure

```
index.html              App shell and navigation
manifest.webmanifest    Home Screen app settings
icons/                  Home Screen icons
css/styles.css          All styles, light and dark themes
js/util.js              Date, number and formatting helpers
js/data/exercises.js    Muscles, equipment and the exercise library
js/data/foods.js        Food list for logging by quantity
js/data/programs.js     Splits, day templates, exercise choice and time budgeting
js/store.js             localStorage persistence and derived numbers
js/charts.js            Small SVG charts
js/config.js            Address of the account server
js/cloud.js             Sign-in and syncing
js/views/sessions.js    Your own sessions: builder and time estimate
js/views/*.js           One file per page
images/exercises/       Exercise pictures
server/                 Accounts, database and reminder emails (deployed to Vercel)
js/app.js               Router, shared actions and start-up
```

The nutrition values are typical averages; your own packaging labels are more accurate, and you can add your own foods in Settings. This app gives general training guidance, not medical advice.
