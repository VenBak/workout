/* Recomp: state, persistence and derived numbers.
   The working copy lives in localStorage under one key; cloud.js syncs it when signed in. */
(function (R) {
  'use strict';
  (R.loaded = R.loaded || {})['store'] = '2026-12-26.2';

  const U = R.util;
  const KEY = 'recomp:data:v1';

  function defaults() {
    return {
      version: 1,
      settings: {
        name: '',
        goals: [], // training goals, up to three; see js/data/science.js
        tips: true, // next-set targets in the log
        goal: 'lose', // lose | maintain | gain
        bmr: null,
        baseline: 0, // everyday activity on top of BMR, kcal/day
        proteinPerKg: 2.0,
        theme: 'auto',
        compareMode: 'rolling', // rolling | calendar
        lastBackup: null, // date of the last exported backup
        calc: { sex: 'male', age: '', height: '', bf: '' },
      },
      plan: { days: 4, weekdays: [0, 1, 3, 4], splitId: 'ul4', session: 60, overrides: {} },
      logs: {},
      customFoods: [],
      customExercises: [],
      customSessions: [],
      targets: [],
    };
  }

  let droppedSwaps = 0;

  const numOrNull = (v) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v));

  function normalizeDay(d) {
    d = d && typeof d === 'object' ? d : {};
    const w = d.workout && typeof d.workout === 'object' ? d.workout : {};
    return {
      workout: {
        done: !!w.done,
        title: typeof w.title === 'string' ? w.title : '',
        notes: typeof w.notes === 'string' ? w.notes : '',
        exercises: Array.isArray(w.exercises)
          ? w.exercises.filter((e) => e && typeof e === 'object').map((e) => ({
              id: typeof e.id === 'string' ? e.id : '',
              name: typeof e.name === 'string' ? e.name : (R.exById[e.id] ? R.exById[e.id].name : 'Exercise'),
              target: typeof e.target === 'string' ? e.target : '',
              sets: Array.isArray(e.sets) ? e.sets.map((s) => ({ kg: s && s.kg != null ? String(s.kg) : '', reps: s && s.reps != null ? String(s.reps) : '' })) : [],
            }))
          : [],
      },
      foods: Array.isArray(d.foods)
        ? d.foods
            .filter((f) => f && isFinite(Number(f.kcal)))
            .map((f) => ({
              id: typeof f.id === 'string' ? f.id : U.uid(),
              name: typeof f.name === 'string' ? f.name : 'Food',
              qty: numOrNull(f.qty),
              unit: typeof f.unit === 'string' ? f.unit : '',
              kcal: Number(f.kcal),
              p: numOrNull(f.p) || 0,
            }))
        : [],
      burned: numOrNull(d.burned),
      weight: numOrNull(d.weight),
    };
  }

  function normalizeExercise(c) {
    const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    return {
      id: typeof c.id === 'string' && /^custom-[a-z0-9]+$/.test(c.id) ? c.id : `custom-${U.uid()}`,
      name: text(c.name, 80),
      muscle: R.muscleById[c.muscle] ? c.muscle : 'mobility',
      sec: [],
      equip: R.EQUIPMENT[c.equip] ? c.equip : 'other',
      type: R.TYPES[c.type] ? c.type : 'isolation',
      tip: text(c.tip, 500),
      dose: text(c.dose, 30),
    };
  }

  function normalizeSession(c) {
    const int = (v, max, def) => (Number(v) >= 1 && Number(v) <= max ? Math.round(Number(v)) : def);
    return {
      id: typeof c.id === 'string' && /^session-[a-z0-9]+$/.test(c.id) ? c.id : `session-${U.uid()}`,
      name: c.name.trim().slice(0, 60),
      items: (Array.isArray(c.items) ? c.items : []).filter((x) => x && typeof x.id === 'string').map((x) => ({
        id: x.id,
        name: typeof x.name === 'string' && x.name ? x.name : R.exById[x.id] ? R.exById[x.id].name : 'Exercise',
        sets: int(x.sets, 20, 3),
        reps: (typeof x.reps === 'string' ? x.reps.trim().slice(0, 30) : '') || '8–12',
        min: x.min == null ? null : int(x.min, 300, 20),
      })),
    };
  }

  function normalize(raw) {
    const base = defaults();
    if (!raw || typeof raw !== 'object') return base;
    const s = Object.assign({}, base.settings, raw.settings || {});
    s.calc = Object.assign({}, base.settings.calc, (raw.settings && raw.settings.calc) || {});
    s.bmr = numOrNull(s.bmr);
    s.baseline = numOrNull(s.baseline) || 0;
    s.proteinPerKg = numOrNull(s.proteinPerKg) || 2.0;
    if (!['lose', 'maintain', 'gain'].includes(s.goal)) s.goal = 'lose';
    if (!['auto', 'light', 'dark'].includes(s.theme)) s.theme = 'auto';
    if (!['rolling', 'calendar'].includes(s.compareMode)) s.compareMode = 'rolling';
    s.goals = Array.from(new Set(Array.isArray(s.goals) ? s.goals : [])).filter((g) => R.TRAINING_GOALS.some((x) => x.id === g)).slice(0, 3);
    s.tips = s.tips !== false;
    if (!U.isKey(s.lastBackup)) s.lastBackup = null;

    const p = Object.assign({}, base.plan, raw.plan || {});
    p.days = Math.min(7, Math.max(1, parseInt(p.days, 10) || 4));
    p.session = [45, 60, 75, 90].includes(Number(p.session)) ? Number(p.session) : 60;
    p.weekdays = R.program.weekdaysFor({ days: p.days, weekdays: Array.isArray(p.weekdays) ? p.weekdays.map(Number) : [] });
    if (!R.SPLITS.some((x) => x.id === p.splitId && x.days === p.days)) p.splitId = R.program.recommended(p.days).id;
    // Swap keys are split:day:pattern:n. Older keys used slot positions, which no longer line up.
    const ov = p.overrides && typeof p.overrides === 'object' ? p.overrides : {};
    p.overrides = {};
    droppedSwaps = 0;
    Object.keys(ov).forEach((k) => {
      if (k.split(':').length === 4 && typeof ov[k] === 'string') p.overrides[k] = ov[k];
      else droppedSwaps++;
    });

    const logs = {};
    if (raw.logs && typeof raw.logs === 'object') {
      Object.keys(raw.logs).forEach((k) => { if (U.isKey(k)) logs[k] = normalizeDay(raw.logs[k]); });
    }

    const customFoods = Array.isArray(raw.customFoods)
      ? raw.customFoods
          .filter((c) => c && c.name && isFinite(Number(c.kcal)))
          .map((c) => ({
            id: typeof c.id === 'string' ? c.id : U.uid(),
            name: String(c.name),
            unit: c.unit || 'g',
            per: numOrNull(c.per) || 100,
            kcal: Number(c.kcal),
            p: numOrNull(c.p) || 0,
            def: numOrNull(c.def) || numOrNull(c.per) || 100,
          }))
      : [];

    const customExercises = (Array.isArray(raw.customExercises) ? raw.customExercises : [])
      .filter((c) => c && typeof c.name === 'string' && c.name.trim())
      .map(normalizeExercise);

    const customSessions = (Array.isArray(raw.customSessions) ? raw.customSessions : [])
      .filter((c) => c && typeof c.name === 'string' && c.name.trim())
      .map(normalizeSession);

    const targets = (Array.isArray(raw.targets) ? raw.targets : [])
      .filter((t) => t && ['lift', 'weight'].includes(t.type) && Number(t.value) > 0 && Number(t.start) > 0 && U.isKey(t.by))
      .map((t) => ({
        id: typeof t.id === 'string' && /^target-[a-z0-9]+$/.test(t.id) ? t.id : `target-${U.uid()}`,
        type: t.type, exId: typeof t.exId === 'string' ? t.exId : '', name: typeof t.name === 'string' ? t.name.slice(0, 80) : '',
        value: Number(t.value), by: t.by, start: Number(t.start),
      }));

    // Unknown parts come from a newer release on another device: carry them along untouched
    return Object.assign({}, raw, { version: 1, settings: s, plan: p, logs, customFoods, customExercises, customSessions, targets });
  }

  function isEmptyDay(d) {
    const w = d.workout;
    const noWorkout = !w || (!w.done && !w.title && !w.notes && !w.exercises.length);
    return noWorkout && !d.foods.length && d.burned == null && d.weight == null;
  }

  /** Copy of state without empty days, for saving and export */
  function serializable() {
    const st = R.state;
    const logs = {};
    Object.keys(st.logs).sort().forEach((k) => { if (!isEmptyDay(st.logs[k])) logs[k] = st.logs[k]; });
    return Object.assign({}, st, { logs });
  }

  let loadProblem = null; // null | 'blocked' | 'unreadable'
  let readOnly = false;

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch (e) {
      loadProblem = 'blocked';
      return defaults();
    }
    if (!raw) return defaults();
    try {
      return normalize(JSON.parse(raw));
    } catch (e) {
      // Never let the next save overwrite data that could not be read: set it aside first
      loadProblem = 'unreadable';
      try {
        let already = false;
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(`${KEY}:unreadable:`) && localStorage.getItem(k) === raw) already = true;
        }
        if (!already) localStorage.setItem(`${KEY}:unreadable:${Date.now()}`, raw);
      } catch (e2) {
        readOnly = true; // no room for a copy, so leave the original untouched
      }
      return defaults();
    }
  }

  const hasData = () => Object.keys(R.state.logs).length > 0;

  /* Ask the browser not to clear this site's storage on its own (Chrome and Safari decide
     silently; Firefox asks the person once). */
  let persistAsked = false;
  function askToPersist() {
    if (persistAsked || !hasData()) return;
    persistAsked = true;
    try {
      if (navigator.storage && navigator.storage.persisted && navigator.storage.persist) {
        navigator.storage.persisted().then((p) => (p ? true : navigator.storage.persist())).catch(() => {});
      }
    } catch (e) { /* not supported */ }
  }

  let timer = null;
  let warned = false;

  function save() {
    clearTimeout(timer);
    timer = null;
    if (readOnly) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(serializable()));
      askToPersist();
      if (R.cloud) R.cloud.changed();
    } catch (e) {
      if (!warned) {
        warned = true;
        R.toast('Changes could not be saved in this browser. Export a backup from Settings.');
      }
    }
  }

  /* Every change of the whole state goes through here, so custom exercises are always registered */
  function setState(next) {
    R.state = next;
    R.registerCustomExercises(next.customExercises);
  }

  setState(load());
  let loadedEmpty = true;
  try { loadedEmpty = !localStorage.getItem(KEY); } catch (e) { /* blocked */ }

  R.store = {
    KEY,
    defaults,
    normalize,
    save,
    saveSoon() { clearTimeout(timer); timer = setTimeout(save, 300); },
    flush() { if (timer) save(); },
    day(k) { return R.state.logs[k] || null; },
    ensureDay(k) {
      if (!R.state.logs[k]) R.state.logs[k] = normalizeDay(null);
      return R.state.logs[k];
    },
    replace(data) { setState(normalize(data)); R.store.droppedSwaps = droppedSwaps; save(); },
    reset() { setState(defaults()); save(); },
    loadedEmpty,
    snapshot: serializable,
    /** Take over a merged copy from the account */
    adopt(data) { setState(normalize(data)); save(); },
    /** Another tab saved: show its version without saving it back */
    adoptFromTab(text) {
      clearTimeout(timer);
      timer = null;
      try { setState(normalize(JSON.parse(text))); } catch (e) { /* keep ours */ }
    },
    addExercise(c) {
      const ex = normalizeExercise(c);
      R.state.customExercises.push(ex);
      R.registerCustomExercises(R.state.customExercises);
      save();
      return ex;
    },
    removeExercise(id) {
      R.state.customExercises = R.state.customExercises.filter((x) => x.id !== id);
      const ov = R.state.plan.overrides;
      Object.keys(ov).forEach((k) => { if (ov[k] === id) delete ov[k]; });
      R.registerCustomExercises(R.state.customExercises);
      save();
    },
    /** Add a session, or replace the one with the same id */
    saveSession(c) {
      const s = normalizeSession(c);
      const list = R.state.customSessions;
      const at = list.findIndex((x) => x.id === s.id);
      if (at < 0) list.push(s); else list[at] = s;
      save();
      return s;
    },
    removeSession(id) {
      R.state.customSessions = R.state.customSessions.filter((x) => x.id !== id);
      save();
    },
    /** One row per logged day, for a spreadsheet */
    exportCSV() {
      const q = (v) => (/[",\n]/.test(v) || /^[=+@-]/.test(v) ? `"${(/^[=+@-]/.test(v) ? "'" : '') + v.replace(/"/g, '""')}"` : v);
      const rows = [['date', 'weight_kg', 'eaten_kcal', 'protein_g', 'burned_kcal', 'deficit_kcal', 'trained', 'session', 'sets']];
      const logs = serializable().logs;
      Object.keys(logs).forEach((k) => {
        const w = logs[k].workout;
        const num = (v) => (v == null ? '' : String(v));
        const sets = w.exercises.map((e) => {
          const done = e.sets.filter((s) => s.kg !== '' || s.reps !== '').map((s) => `${s.kg || 0}x${s.reps || 0}`);
          return done.length ? `${e.name}: ${done.join(' ')}` : '';
        }).filter(Boolean).join('; ');
        rows.push([k, num(M.weight(k)), num(M.consumed(k)), num(M.protein(k)), num(M.burned(k)), M.deficit(k) == null ? '' : String(M.deficit(k)), w.done ? 'yes' : 'no', q(w.title), q(sets)]);
      });
      return rows.map((r) => r.join(',')).join('\r\n');
    },
    exportJSON() { return JSON.stringify(serializable(), null, 2); },
    normalizeDay,
    droppedSwaps,
    loadProblem,

    /** What is saved in this browser right now */
    stats() {
      const logs = R.state.logs;
      const keys = Object.keys(logs).filter((k) => !isEmptyDay(logs[k])).sort();
      let bytes = 0;
      try { bytes = (localStorage.getItem(KEY) || '').length; } catch (e) { /* blocked */ }
      return {
        days: keys.length,
        workouts: keys.filter((k) => logs[k].workout.done).length,
        weighIns: keys.filter((k) => logs[k].weight != null).length,
        foodDays: keys.filter((k) => logs[k].foods.length).length,
        first: keys[0] || null,
        last: keys[keys.length - 1] || null,
        bytes,
      };
    },

    /** Storage keys holding data that could not be read */
    unreadableCopies() {
      const out = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(KEY + ':unreadable:')) out.push(k);
        }
      } catch (e) { /* blocked */ }
      if (readOnly) out.push(KEY);
      return out.sort();
    },

    rawCopy(k) {
      try { return localStorage.getItem(k); } catch (e) { return null; }
    },

    /** 'kept' | 'may-clear' | 'unknown' */
    persistence() {
      try {
        if (!(navigator.storage && navigator.storage.persisted)) return Promise.resolve('unknown');
        return navigator.storage.persisted().then((p) => (p ? 'kept' : 'may-clear')).catch(() => 'unknown');
      } catch (e) {
        return Promise.resolve('unknown');
      }
    },

    requestPersist() {
      try {
        if (!(navigator.storage && navigator.storage.persist)) return Promise.resolve(false);
        return navigator.storage.persist().catch(() => false);
      } catch (e) {
        return Promise.resolve(false);
      }
    },
  };

  if (hasData()) askToPersist();

  // Write the cleaned-up plan back once, so cleared swaps are not reported again
  if (R.store.droppedSwaps) save();

  window.addEventListener('pagehide', () => R.store.flush());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') R.store.flush(); });

  /* ---------- Derived numbers ---------- */
  const M = {
    bmr() { return R.state.settings.bmr; },

    consumed(k) {
      const d = R.state.logs[k];
      if (!d || !d.foods.length) return null;
      return Math.round(U.sum(d.foods.map((f) => f.kcal)));
    },

    protein(k) {
      const d = R.state.logs[k];
      if (!d || !d.foods.length) return null;
      return Math.round(U.sum(d.foods.map((f) => f.p)));
    },

    burned(k) {
      const d = R.state.logs[k];
      return d && d.burned != null ? d.burned : null;
    },

    /** Total energy out: BMR + everyday activity + logged exercise */
    expenditure(k) {
      const bmr = M.bmr();
      if (bmr == null) return null;
      return bmr + (R.state.settings.baseline || 0) + (M.burned(k) || 0);
    },

    /** Positive = deficit, negative = surplus. Null without intake or BMR. */
    deficit(k) {
      const c = M.consumed(k);
      const e = M.expenditure(k);
      return c == null || e == null ? null : Math.round(e - c);
    },

    trained(k) {
      const d = R.state.logs[k];
      return !!(d && d.workout && d.workout.done);
    },

    weight(k) {
      const d = R.state.logs[k];
      return d && d.weight != null ? d.weight : null;
    },

    /** Sorted [{k, w}] of all weigh-ins */
    weights() {
      return Object.keys(R.state.logs)
        .filter((k) => R.state.logs[k].weight != null)
        .sort()
        .map((k) => ({ k, w: R.state.logs[k].weight }));
    },

    latestWeight(upTo) {
      const ws = M.weights().filter((x) => !upTo || x.k <= upTo);
      return ws.length ? ws[ws.length - 1] : null;
    },

    proteinTarget() {
      const lw = M.latestWeight();
      return lw ? Math.round(lw.w * R.state.settings.proteinPerKg) : null;
    },

    /** Summary over an inclusive date range */
    period(a, b) {
      const keys = U.range(a, b);
      const deficits = keys.map(M.deficit).filter((x) => x != null);
      const weights = keys.map(M.weight).filter((x) => x != null);
      return {
        keys,
        visits: keys.filter(M.trained).length,
        deficitAvg: deficits.length ? U.mean(deficits) : null,
        deficitDays: deficits.length,
        weightAvg: weights.length ? U.mean(weights) : null,
        weighIns: weights.length,
      };
    },
  };

  R.metrics = M;
})(window.R);
