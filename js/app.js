/* Recomp: routing, shared actions and start-up. Loaded last. */
(function (R) {
  'use strict';
  (R.loaded = R.loaded || {})['app'] = '2026-12-26.2';

  const U = R.util;

  R.ui = {
    logMonth: U.today().slice(0, 7),
    selected: null,
    foodTab: 'list',
    lastFood: 'chicken-breast',
    lastEx: 'bench-press',
    lib: { q: '', muscle: '', equip: '', type: '' },
    weightRange: 90,
    barAnimated: false,
    scrollToDay: false,
    tgtType: 'lift',
    sessionDraft: null,
    sessionPick: 'bench-press',
  };

  R.applyTheme = () => {
    const t = R.state.settings.theme;
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    else delete document.documentElement.dataset.theme;
  };

  const emptySets = (n) => Array.from({ length: n }, () => ({ kg: '', reps: '' }));

  R.actions = {
    /** Put a list of exercises in a day. Returns false if the person cancels. */
    fillDay(k, name, exercises) {
      const d = R.store.ensureDay(k);
      const logged = d.workout.exercises.some((e) => e.sets.some((s) => s.kg !== '' || s.reps !== ''));
      if (d.workout.exercises.length && !confirm(logged
        ? `Replace the exercises and sets already logged for ${U.fmtDate(k)} with ${name}?`
        : `Replace the exercises listed for ${U.fmtDate(k)} with ${name}?`)) return false;
      d.workout.exercises = exercises;
      d.workout.title = name;
      d.workout.done = true;
      R.store.save();
      R.toast(`${name} added to ${U.fmtDate(k)}.`);
      return true;
    },

    logPlanDay(k, idx) {
      const pd = R.program.build(R.state.plan).days[idx];
      return !!pd && R.actions.fillDay(k, pd.name, pd.slots.map((s) => ({
        id: s.ex.id,
        name: s.ex.name,
        target: R.program.dose(s),
        sets: emptySets(s.ex.type === 'cardio' || s.role === 'cardio' ? 1 : s.sets),
      })));
    },

    logSession(k, id) {
      const s = R.state.customSessions.find((x) => x.id === id);
      return !!s && R.actions.fillDay(k, s.name, s.items.map((it) => ({ id: it.id, name: it.name, target: R.sessions.doseOf(it), sets: emptySets(it.sets) })));
    },

    addExerciseToDay(k, exId, quiet) {
      const ex = R.exById[exId];
      if (!ex) return;
      const d = R.store.ensureDay(k);
      d.workout.exercises.push({ id: ex.id, name: ex.name, target: ex.type === 'stretch' ? ex.dose || '' : '', sets: emptySets(ex.type === 'cardio' ? 1 : ex.type === 'stretch' ? 2 : 3) });
      R.store.save();
      if (!quiet) R.toast(`${ex.name} added to today's log.`);
    },

    /** Seven weeks of plausible history ending yesterday */
    loadExample() {
      const s = R.state.settings;
      if (s.bmr == null) { s.bmr = 1850; if (!s.baseline) s.baseline = 300; }
      const today = U.today();
      const built = R.program.build(R.state.plan);
      const start = U.addDays(today, -49);
      const rnd = () => Math.random();
      const base = {};
      const round = (v, step) => Math.round(v / step) * step;
      const rangeOf = (str) => { const m = String(str).match(/\d+/g) || ['8']; return [Number(m[0]), Number(m[1] || m[0])]; };

      const baseFor = (ex) => {
        if (base[ex.id] != null) return base[ex.id];
        let b = '';
        if (ex.muscle === 'rotatorcuff') return (base[ex.id] = ex.equip === 'cable' ? 5 : 2);
        if (ex.type === 'compound' && ex.equip === 'barbell') b = 55 + round(rnd() * 40, 5);
        else if (ex.type === 'compound' && ex.equip === 'machine') b = 60 + round(rnd() * 60, 10);
        else if (ex.type === 'compound' && (ex.equip === 'dumbbell' || ex.equip === 'other')) b = 20 + round(rnd() * 14, 2);
        else if (ex.type === 'compound' && ex.equip === 'cable') b = 45 + round(rnd() * 25, 5);
        else if (ex.type === 'isolation' && ex.equip === 'dumbbell') b = 8 + round(rnd() * 10, 2);
        else if (ex.type === 'isolation' && (ex.equip === 'cable' || ex.equip === 'machine')) b = 15 + round(rnd() * 35, 5);
        else if (ex.type === 'isolation' && ex.equip === 'barbell') b = 25 + round(rnd() * 15, 2.5);
        base[ex.id] = b;
        return b;
      };

      for (let i = 0; i < 49; i++) {
        const k = U.addDays(start, i);
        const d = R.store.normalizeDay(null);
        const week = Math.floor(i / 7);
        const pd = built.days.find((x) => x.weekday === U.wd(k));

        if (pd && rnd() < 0.87) {
          d.workout.done = true;
          d.workout.title = pd.name;
          d.workout.exercises = pd.slots.map((sl) => {
            const ex = sl.ex;
            if (ex.type === 'cardio' || sl.role === 'cardio') {
              return { id: ex.id, name: ex.name, target: R.program.dose(sl), sets: [{ kg: String(5 + Math.floor(rnd() * 4)), reps: String(25 + Math.floor(rnd() * 3) * 5) }] };
            }
            const b = baseFor(ex);
            const kg = b === '' ? '' : String(round(b * (1 + 0.012 * week), ex.equip === 'dumbbell' ? 1 : 2.5));
            const [lo, hi] = rangeOf(ex.dose || sl.reps);
            const sets = Array.from({ length: sl.sets }, (_, j) => ({ kg, reps: String(Math.max(lo, hi - j - (rnd() < 0.4 ? 1 : 0))) }));
            return { id: ex.id, name: ex.name, target: R.program.dose(sl), sets };
          });
          d.burned = 220 + Math.round(rnd() * 18) * 10;
        } else if (!pd && rnd() < 0.3) {
          d.burned = 120 + Math.round(rnd() * 10) * 10;
        }

        if (rnd() < 0.75) d.weight = Math.round((86.4 - 0.075 * i + (rnd() - 0.5) * 0.9) * 10) / 10;

        if (rnd() < 0.92) {
          const out = s.bmr + (s.baseline || 0) + (d.burned || 0);
          const target = rnd() < 0.08 ? out + 100 + rnd() * 300 : out - (300 + rnd() * 250);
          const add = (id, qty) => {
            const f = R.foodById(id);
            const c = R.foodCalc(f, qty);
            d.foods.push({ id: U.uid(), name: f.name, qty, unit: f.unit, kcal: c.kcal, p: c.p });
          };
          add('oats', 60); add('whey', 1); add('banana', 1); add('quark', 250); add('chicken-breast', 150); add('rice-cooked', 200);
          const rest = Math.max(0, target - U.sum(d.foods.map((f) => f.kcal)));
          if (rest > 50) {
            d.foods.push({ id: U.uid(), name: 'Lunch', qty: null, unit: '', kcal: Math.round(rest * 0.55), p: 25 });
            d.foods.push({ id: U.uid(), name: 'Snacks', qty: null, unit: '', kcal: Math.round(rest * 0.45), p: 6 });
          }
        }
        R.state.logs[k] = d;
      }
      R.store.save();
    },
  };

  /* ---------- Release check ---------- */
  const BUILD = '2026-12-26.2';
  const PARTS = ['index', 'css', 'util', 'data/exercises', 'data/foods', 'data/programs', 'data/science', 'data/formulas', 'store', 'cloud', 'charts', 'coach',
    'views/dashboard', 'views/plan', 'views/exercises', 'views/log', 'views/sessions', 'views/weight', 'views/settings', 'views/account', 'views/goals', 'views/science', 'app'];

  /** Files that are missing or belong to another release */
  function staleFiles() {
    const seen = Object.assign({}, R.loaded || {});
    try {
      seen.css = getComputedStyle(document.documentElement).getPropertyValue('--build').replace(/["'\s]/g, '');
    } catch (e) { /* ignore */ }
    return PARTS.filter((f) => seen[f] !== BUILD)
      .map((f) => (f === 'index' ? 'index.html' : f === 'css' ? 'css/styles.css' : `js/${f}.js`));
  }

  function banner(html) {
    let b = document.getElementById('site-alert');
    if (!b) {
      b = document.createElement('div');
      b.id = 'site-alert';
      b.setAttribute('role', 'alert');
      document.body.insertBefore(b, document.querySelector('.shell'));
    }
    b.innerHTML = html;
  }

  function startupNotices() {
    const notes = [];
    const stale = staleFiles();
    if (stale.length) {
      notes.push(`Some of the site's files are out of date or missing (${U.esc(U.list(stale))}), so parts of it may not work. Upload every file from the latest version to GitHub, then reload. Your saved data is not affected.`);
    }
    if (R.store.loadProblem === 'unreadable') {
      notes.push('Your saved data could not be read. It has been set aside untouched; you can download it under <a href="#settings">Settings</a>.');
    } else if (R.store.loadProblem === 'blocked') {
      notes.push('This browser is blocking storage for this site, for example in a private window, so nothing you enter will be kept.');
    }
    if (notes.length) banner(notes.map((t) => `<p>${t}</p>`).join(''));
  }

  function errorPanel(err) {
    const stale = staleFiles();
    const why = stale.length
      ? `The most likely reason is that some of the site's files are out of date: ${U.esc(U.list(stale))}. Upload every file from the latest version, then reload.`
      : 'Reloading usually fixes this. If it keeps happening, the message below says what failed.';
    return `<section class="panel error-panel">
      <h1 class="h2">This page could not be shown</h1>
      <p>Your saved data has not been touched. ${why}</p>
      <p class="small muted"><code>${U.esc((err && err.message) || String(err))}</code></p>
      <p class="actions"><button class="btn btn-primary" type="button" onclick="location.reload()">Reload</button><a class="btn" href="#settings">Check saved data</a></p>
    </section>`;
  }

  /* ---------- Router ---------- */
  const ROUTES = ['dashboard', 'plan', 'exercises', 'log', 'weight', 'settings', 'account', 'goals', 'science'];
  let current = null;

  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [name, param] = h.split('/');
    const v = ROUTES.includes(name) ? name : 'dashboard';
    const el = document.getElementById('view');

    R.store.flush();
    R.charts.cleanup();
    el.onclick = el.oninput = el.onchange = el.onsubmit = el.onkeydown = null;

    try {
      R.views[v].render(el, param);
      document.title = `${R.views[v].title} | Recomp`;
    } catch (err) {
      console.error(err);
      el.onclick = el.oninput = el.onchange = el.onsubmit = el.onkeydown = null;
      el.innerHTML = errorPanel(err);
      document.title = 'Page could not be shown | Recomp';
    }

    document.querySelectorAll('[data-route]').forEach((a) => {
      if (a.dataset.route === (v === 'science' ? 'goals' : v)) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    if (current !== v) {
      if (current !== null) {
        window.scrollTo(0, 0);
        el.focus({ preventScroll: true });
      }
      current = v;
    }
  }

  R.route = route;
  R.applyTheme();
  window.addEventListener('hashchange', route);
  startupNotices();
  route();
  R.cloud.start();
})(window.R);
