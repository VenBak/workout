/* Recomp: turns the log into weekly targets, next-set targets and forecasts.
   The rules are described in js/data/science.js and shown on the "How it works" page. */
(function (R) {
  'use strict';
  (R.loaded = R.loaded || {})['coach'] = '2026-12-26.2';

  const U = R.util;
  const M = R.metrics;
  const BIG = ['chest', 'lats', 'upperback', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps'];
  const ALL = ['chest', 'lats', 'upperback', 'frontdelts', 'sidedelts', 'reardelts', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];
  const PREVENTION = ['nordic-curl', 'glute-ham-raise', 'copenhagen-plank', 'bulgarian-split-squat', 'walking-lunge', 'reverse-lunge', 'step-up', 'single-leg-balance',
    'side-plank', 'bird-dog', 'tibialis-raise', 'pallof-press', 'cable-external-rotation', 'side-lying-external-rotation'];
  const SETS_GOAL = 10;
  const SETS_HIGH = 20;

  const r1 = (v) => Math.round(v * 10) / 10;
  const fmt = (v) => U.n(v, r1(v) % 1 ? 1 : 0);
  const goals = () => R.state.settings.goals;
  const has = (g) => goals().includes(g);
  const exs = (k) => { const d = R.state.logs[k]; return d ? d.workout.exercises : []; };
  const repsOf = (s) => U.num(s.reps);
  const kgOf = (s) => U.num(s.kg);
  const filled = (s) => repsOf(s) > 0;
  const liftType = (ex) => !!ex && (ex.type === 'compound' || ex.type === 'isolation');

  /** Hard sets per muscle over some days: {muscle: {direct, indirect}} */
  function muscleSets(keys) {
    const out = {};
    const add = (m, f, n) => { (out[m] = out[m] || { direct: 0, indirect: 0 })[f] += n; };
    keys.forEach((k) => exs(k).forEach((e) => {
      const ex = R.exById[e.id];
      if (!liftType(ex) || ex.muscle === 'rotatorcuff') return;
      const n = e.sets.filter(filled).length;
      if (!n) return;
      add(ex.muscle, 'direct', n);
      ex.sec.forEach((m) => add(m, 'indirect', n));
    }));
    return out;
  }
  const total = (x) => (x ? x.direct + x.indirect / 2 : 0);

  /* ---------- Estimated maximum ---------- */
  const epley = (kg, reps) => kg * (1 + reps / 30);
  function best(e) {
    let top = null;
    e.sets.forEach((s) => {
      const kg = kgOf(s);
      const reps = repsOf(s);
      if (kg > 0 && reps >= 1 && reps <= 10) {
        const v = epley(kg, reps);
        if (!top || v > top.v) top = { v, kg, reps };
      }
    });
    return top;
  }

  /** Earlier days with this exercise filled in, newest first */
  function history(id, before, n) {
    const out = [];
    const keys = Object.keys(R.state.logs).filter((k) => k < before).sort().reverse();
    for (const k of keys) {
      const e = exs(k).find((x) => x.id === id && x.sets.some(filled));
      if (e) { out.push({ k, e, sets: e.sets.filter(filled), best: best(e) }); if (out.length >= n) break; }
    }
    return out;
  }

  /** Compound lifts with an estimate in the last `days` days, most practised first */
  function lifts(upTo, days) {
    const from = U.addDays(upTo, -days);
    const map = {};
    Object.keys(R.state.logs).filter((k) => k > from && k <= upTo).sort().forEach((k) => exs(k).forEach((e) => {
      const ex = R.exById[e.id];
      const b = ex && ex.type === 'compound' && best(e);
      if (b) (map[e.id] = map[e.id] || { id: e.id, name: ex.name, points: [] }).points.push({ k, v: b.v, kg: b.kg, reps: b.reps });
    }));
    return Object.values(map).sort((a, b) => b.points.length - a.points.length);
  }
  const topOf = (points) => points.reduce((a, p) => (!a || p.v > a.v ? p : a), null);

  /* ---------- Target for the next set ---------- */
  function rangeOf(ex, target) {
    const after = String(target || '').split('×').pop();
    const src = /\d/.test(after) ? after : (ex.dose || (ex.type === 'compound' ? '8–12' : '10–15'));
    if (/\d\s*(s|m|min)\b/.test(src)) return null; // timed or measured in metres
    const n = (src.match(/\d+/g) || []).map(Number);
    return n.length ? [n[0], n[1] || n[0]] : null;
  }
  function stepFor(ex, kg) {
    if (ex.equip === 'barbell') return 2.5;
    if (ex.equip === 'dumbbell') return kg < 10 ? 1 : 2;
    return kg >= 50 ? 5 : 2.5;
  }

  /** What to aim for with this exercise on day k: {text, sets, kind} or null */
  function aim(entry, k) {
    const ex = R.exById[entry.id];
    if (!liftType(ex) || ex.muscle === 'rotatorcuff') return null;
    const past = history(entry.id, k, 3);
    if (!past.length) return null;
    const range = rangeOf(ex, entry.target);
    if (!range) return null;
    const last = past[0].sets.map((s) => ({ kg: kgOf(s), reps: repsOf(s) }));
    const careful = has('rehab');
    const show = (sets) => {
      const same = sets.every((s) => s.kg === sets[0].kg);
      return same ? `${sets[0].kg ? `${fmt(sets[0].kg)} kg × ` : ''}${sets.map((s) => s.reps).join(', ')}${sets[0].kg ? '' : ' reps'}` : sets.map((s) => `${s.kg ? fmt(s.kg) + ' kg × ' : ''}${s.reps}`).join('; ');
    };

    const drop = past.length === 3 && past.every((p) => p.best) && past[0].best.v < past[1].best.v && past[1].best.v < past[2].best.v;
    if (drop) {
      const sets = last.map((s) => ({ kg: s.kg ? Math.round((s.kg * 0.9) / 0.5) * 0.5 : s.kg, reps: Math.min(s.reps, range[1]) }));
      return { kind: 'deload', sets, text: `Easier day: ${show(sets)}. Your last two sessions went down, so recover first.` };
    }

    const kg = Math.max(...last.map((s) => s.kg || 0));
    const step = kg ? stepFor(ex, kg) : 0;
    const top = kg && step / kg > 0.1 ? range[1] + 2 : range[1];
    if (last.every((s) => s.reps >= top)) {
      if (!kg) {
        const sets = last.map((s) => ({ kg: s.kg, reps: s.reps + 1 }));
        return { kind: 'harder', sets, text: `${show(sets)}, or add a little weight or a harder variation.` };
      }
      const sets = last.map((s) => ({ kg: s.kg ? s.kg + step : s.kg, reps: range[0] }));
      return { kind: 'load', sets, text: careful
        ? `If last time felt fine that day and the next: ${show(sets)}. Otherwise repeat ${show(last)}.`
        : `${show(sets)} or more. You filled the range, so the weight goes up ${fmt(step)} kg.` };
    }
    const sets = last.map((s) => ({ kg: s.kg, reps: s.reps }));
    const i = sets.findIndex((s) => s.reps < top);
    sets[i].reps += 1;
    return { kind: 'reps', sets, text: careful ? `${show(last)} again, or one more repetition if it stays comfortable.` : `${show(sets)}. One more repetition than last time.` };
  }

  /** Has the target been reached with what is filled in now? */
  function beaten(entry, a) {
    if (!a || a.kind === 'deload') return false;
    const now = entry.sets.filter(filled);
    if (now.length < a.sets.length) return false;
    const work = (list, f) => U.sum(list.map(f));
    const minKg = Math.min(...a.sets.map((s) => s.kg || 0));
    return now.every((s) => (kgOf(s) || 0) >= minKg) && work(now, repsOf) >= work(a.sets, (s) => s.reps);
  }

  /* ---------- Weekly targets ---------- */
  const firstLog = () => Object.keys(R.state.logs).filter((k) => M.trained(k) || exs(k).length).sort()[0] || null;

  function context(day) {
    const mon = U.monday(day);
    const keys = U.range(mon, day);
    const first = firstLog();
    // Full weeks of history before this one, at most four
    const weeks = first && first < mon ? Math.min(4, Math.max(1, Math.ceil(U.dayNum(first, mon) / 7))) : 0;
    const past = weeks ? U.range(U.addDays(mon, -7 * weeks), U.addDays(mon, -1)) : [];
    return { day, mon, keys, weeks, past };
  }

  function sessionsGoal(c) {
    const plan = R.state.plan.days;
    const avg = c.weeks ? c.past.filter(M.trained).length / c.weeks : null;
    const target = avg == null ? Math.min(plan, 2) : Math.min(plan, Math.floor(avg) + 1);
    const cur = c.keys.filter(M.trained).length;
    const left = target - cur;
    return { id: 'sessions', rule: 'sessions', title: 'Train', cur, target, unit: target === 1 ? 'session' : 'sessions', vals: avg == null ? null : [plan, fmt(avg), target],
      hint: left > 0 ? `${U.plural(left, 'session')} to go.${avg != null ? ` You average ${fmt(avg)} a week.` : ' A gentle start; the target grows with you.'}` : 'Done for this week.' };
  }

  function volumeGoal(c) {
    const list = has('bodybuilding') ? ALL : BIG;
    const now = muscleSets(c.keys);
    const before = muscleSets(c.past);
    const muscles = list.map((m) => {
      const avg = c.weeks ? total(before[m]) / c.weeks : null;
      const target = avg == null ? 6 : Math.min(SETS_GOAL, Math.ceil(avg) + 2);
      return { id: m, name: R.muscleName(m), x: now[m] || { direct: 0, indirect: 0 }, cur: total(now[m]), target, avg };
    });
    const need = Math.ceil(muscles.length * 0.8);
    const met = muscles.filter((m) => m.cur >= m.target).length;
    const behind = muscles.filter((m) => m.cur < m.target).sort((a, b) => a.cur / a.target - b.cur / b.target || a.cur - b.cur);
    let hint = 'Every muscle is on target.';
    if (behind.length) {
      const m = behind[0];
      const left = m.target - m.cur;
      const ex = R.EXERCISES.find((e) => e.muscle === m.id && e.type === 'isolation' && !e.custom) || R.EXERCISES.find((e) => e.muscle === m.id);
      hint = `${m.name}: ${fmt(m.cur)} of ${m.target} sets. ${U.plural(Math.min(4, Math.ceil(left)), 'set')} of ${ex.name.toLowerCase()} ${left > 4 ? 'gets you closer' : 'gets you there'}.`;
    }
    return { id: 'volume', rule: 'volume', title: has('bodybuilding') ? 'Train every muscle' : 'Train the big muscles', cur: met, target: need, unit: 'muscles on target', hint, muscles, vals: null };
  }

  function strengthGoal(c) {
    const target = Math.min(2, R.state.plan.days);
    const refs = {};
    lifts(U.addDays(c.mon, -1), 56).forEach((l) => { refs[l.id] = topOf(l.points); });
    const heavy = c.keys.filter((k) => exs(k).some((e) => refs[e.id] && e.sets.some((s) => filled(s) && kgOf(s) >= 0.8 * refs[e.id].v)));
    const main = lifts(c.day, 56).find((l) => refs[l.id]);
    const ref = main && refs[main.id];
    const unit = main && R.exById[main.id].equip === 'dumbbell' ? 2 : 2.5;
    const w = ref && Math.ceil((0.8 * ref.v) / unit) * unit;
    return { id: 'heavy', rule: 'heavy', title: 'Lift heavy', cur: heavy.length, target, unit: target === 1 ? 'heavy day' : 'heavy days', vals: ref ? [fmt(ref.v), fmt(0.8 * ref.v)] : null,
      hint: ref ? `For ${main.name.toLowerCase()}, heavy means ${fmt(w)} kg or more.` : 'Log a compound lift with a hard set of 3–10 repetitions first. That gives your estimated maximum.' };
  }

  function daysWith(c, test) { return c.keys.filter((k) => exs(k).some((e) => { const ex = R.exById[e.id]; return ex && e.sets.some(filled) && test(ex); })).length; }

  function powerGoal(c) {
    const target = Math.min(2, R.state.plan.days);
    return { id: 'power', rule: 'power', title: 'Move fast', cur: daysWith(c, (x) => x.type === 'power' || x.id === 'sled-push'), target, unit: 'days with jumps, throws or sprints',
      hint: 'Three sets of box jumps or broad jumps before lifting are enough.' };
  }
  const isPrevention = (x) => PREVENTION.includes(x.id);
  function preventionGoal(c) {
    return { id: 'prevention', rule: 'prevention', title: 'Protect your joints', cur: daysWith(c, isPrevention), target: 2, unit: 'days with prevention work',
      hint: 'Try Nordic curls, single-leg balance or side planks for ten minutes.' };
  }
  function rehabGoal(c) {
    return { id: 'rehab', rule: 'rehab', title: 'Careful loading', cur: daysWith(c, (x) => isPrevention(x) || x.type === 'stretch' || x.muscle === 'rotatorcuff'), target: 2, unit: 'days with control or mobility work',
      hint: 'Leave a day between heavy work for the sore area.' };
  }

  function proteinGoal(c) {
    const lw = M.latestWeight(c.day);
    const prots = (keys) => keys.map(M.protein).filter((v) => v != null);
    const now = prots(c.keys);
    const past = prots(c.past);
    if (!lw || (!now.length && !past.length)) return null;
    const full = 1.6 * lw.w;
    const target = Math.round(Math.min(full, past.length ? Math.max(U.mean(past) + 15, 0) : full));
    const cur = now.length ? Math.round(U.mean(now)) : 0;
    const left = target - cur;
    return { id: 'protein', rule: 'protein', title: 'Eat enough protein', cur, target, unit: 'g a day on average', vals: [fmt(lw.w), Math.round(full), target],
      hint: !now.length ? 'Log your food to see where you are.' : left > 0 ? `${left} g more a day is about ${Math.round((left * 10) / 25) * 25 || 25} g of low-fat quark.` : 'You are there.' };
  }

  /** The week that contains `day`, up to and including that day */
  function week(day) {
    const c = context(day);
    const g = goals();
    const list = g.length ? [sessionsGoal(c)] : [];
    if (has('growth') || has('bodybuilding')) list.push(volumeGoal(c));
    if (has('strength')) list.push(strengthGoal(c));
    if (has('sport')) list.push(powerGoal(c));
    if (has('resilience')) list.push(preventionGoal(c));
    if (has('rehab')) list.push(rehabGoal(c));
    if (g.length) { const p = proteinGoal(c); if (p) list.push(p); }
    list.forEach((x) => { x.done = x.cur >= x.target; if (x.done && !x.muscles) x.hint = 'Done for this week.'; });
    return { c, goals: list, met: list.filter((x) => x.done).length };
  }

  /** Weeks in a row, before this one, with two or more sessions; this week adds one once it qualifies */
  function streak(day) {
    const min = Math.min(2, R.state.plan.days);
    const n = (mon) => U.range(mon, U.addDays(mon, 6)).filter((k) => k <= day && M.trained(k)).length;
    let mon = U.monday(day);
    let count = n(mon) >= min ? 1 : 0;
    for (mon = U.addDays(mon, -7); n(mon) >= min; mon = U.addDays(mon, -7)) count++;
    return count;
  }

  /* ---------- Warnings, extra mile and strength trend ---------- */
  function review(day) {
    const w = week(day);
    const c = w.c;
    const notes = [];
    const vol = muscleSets(c.keys);
    const over = Object.keys(vol).filter((m) => total(vol[m]) > SETS_HIGH);
    if (over.length) notes.push(['volume', `${U.list(over.map(R.muscleName))} ${over.length === 1 ? 'is' : 'are'} above ${SETS_HIGH} sets this week. More is unlikely to help; let it recover.`]);
    const packed = c.keys.map((k) => { const s = muscleSets([k]); const m = Object.keys(s).sort((a, b) => total(s[b]) - total(s[a]))[0]; return m && total(s[m]) > 11 ? [k, m, total(s[m])] : null; }).filter(Boolean).pop();
    if (packed) notes.push(['persession', `${U.WD_LONG[U.wd(packed[0])]} had ${fmt(packed[2])} sets for ${R.muscleName(packed[1]).toLowerCase()}. Split them over two days next time.`]);
    const push = total(vol.chest) + total(vol.frontdelts);
    const pull = total(vol.lats) + total(vol.upperback) + total(vol.reardelts);
    if (push >= 6 && pull < push) notes.push(['balance', `${fmt(push)} sets for chest and front delts against ${fmt(pull)} for the back. Add a row or face pulls.`]);
    const def = U.mean(U.range(U.addDays(day, -6), day).map(M.deficit));
    if (def != null && def > 500 && goals().some((g) => ['growth', 'bodybuilding', 'strength'].includes(g))) {
      notes.push(['deficit', `Your deficit averages ${U.n(def)} kcal a day. Around 300–500 keeps more muscle.`]);
    }
    const noReps = c.keys.filter((k) => M.trained(k) && !exs(k).some((e) => e.sets.some(filled))).length;
    if (noReps && goals().length) notes.push(['volume', `${U.plural(noReps, 'session')} this week ${noReps === 1 ? 'has' : 'have'} no repetitions filled in, so ${noReps === 1 ? 'it does' : 'they do'} not count towards sets.`]);

    let run = 0;
    for (let k = day; M.trained(k); k = U.addDays(k, -1)) run++;
    const tired = lifts(day, 28).some((l) => { const p = l.points.slice(-3); return p.length === 3 && p[2].v < p[1].v && p[1].v < p[0].v; });
    let extra = null;
    if (w.goals.length && w.met === w.goals.length) {
      if (has('rehab')) extra = { rest: true, text: 'Everything on your list is done. Let it settle; doing more is not the goal here.' };
      else if (run >= 4 || tired || over.length || (def != null && def > 1000)) {
        extra = { rest: true, text: `Everything is done. ${run >= 4 ? `You trained ${run} days in a row` : tired ? 'One of your lifts is dropping' : over.length ? 'Your volume is already high' : 'Your deficit is large'}, so a rest day is the best next step.` };
      } else {
        const v = w.goals.find((g) => g.muscles);
        const low = v && v.muscles.slice().sort((a, b) => a.cur - b.cur)[0];
        extra = { rest: false, text: low
          ? `Everything is done. Want an extra mile? Two more sets for your ${low.name.toLowerCase()}, now at ${fmt(low.cur)}.`
          : 'Everything is done. Want an extra mile? Beat one next-set target in your log by a single repetition.' };
      }
    }
    return { week: w, notes, extra, push, pull, def };
  }

  function trend(day) {
    const split = U.addDays(day, -28);
    return lifts(day, 56).map((l) => {
      const now = topOf(l.points.filter((p) => p.k > split));
      const was = topOf(l.points.filter((p) => p.k <= split));
      return now && { id: l.id, name: l.name, now, was, pct: was ? ((now.v - was.v) / was.v) * 100 : null };
    }).filter(Boolean).slice(0, 4);
  }

  /* ---------- Personal targets ---------- */
  function slope(points) {
    if (points.length < 3 || U.dayNum(points[0].k, points[points.length - 1].k) < 14) return null;
    const xs = points.map((p) => U.dayNum(points[0].k, p.k) / 7);
    const mx = U.mean(xs);
    const my = U.mean(points.map((p) => p.v));
    const den = U.sum(xs.map((x) => (x - mx) ** 2));
    return den ? U.sum(points.map((p, i) => (xs[i] - mx) * (p.v - my))) / den : null;
  }

  function currentWeight(day) {
    const ws = M.weights().filter((p) => p.k <= day);
    if (!ws.length) return null;
    const recent = ws.filter((p) => U.dayNum(p.k, day) < 7);
    return recent.length ? U.mean(recent.map((p) => p.w)) : ws[ws.length - 1].w;
  }
  function currentLift(id, day) { const l = lifts(day, 84).find((x) => x.id === id); return l ? { top: topOf(l.points), slope: slope(l.points) } : null; }

  /** Below a healthy weight for the height in Settings? */
  function tooLight(kg) {
    const h = U.num(R.state.settings.calc.height);
    return h >= 120 && h <= 230 && kg / (h / 100) ** 2 < 18.5;
  }

  /** Progress and an honest forecast for one target */
  function forecast(t, day) {
    const weeks = Math.max(0, U.dayNum(day, t.by) / 7);
    const out = { cur: null, pct: 0, done: false, state: 'ok', text: '', realistic: null, next: null, vals: null };
    if (t.type === 'weight') {
      const cur = currentWeight(day);
      if (cur == null) { out.text = 'Log your weight to start.'; return out; }
      out.cur = r1(cur);
      const diff = t.value - cur;
      const down = t.value < t.start;
      out.done = down ? cur <= t.value : cur >= t.value;
      out.pct = t.value === t.start ? 100 : ((cur - t.start) / (t.value - t.start)) * 100;
      if (tooLight(t.value)) { out.state = 'warn'; out.text = 'This is below the healthy range for your height, so there is no plan for it here. Please choose a higher weight, or talk to a doctor or dietitian.'; out.unsafe = true; return out; }
      if (out.done) return out;
      const limit = diff < 0 ? 0.01 : 0.005;
      const min = Math.abs(diff) / (cur * limit);
      out.realistic = U.addDays(day, Math.ceil(min * 7));
      out.next = `Next step: ${fmt(diff < 0 ? Math.max(t.value, Math.floor(cur - 0.5)) : Math.min(t.value, Math.ceil(cur + 0.5)))} kg.`;
      if (weeks > 0) out.vals = [fmt(t.value), fmt(cur), fmt(weeks), U.signed((diff / cur / weeks) * 100, 2)];
      if (t.by <= day) { out.state = 'warn'; out.text = 'The date has passed.'; }
      else if (weeks < min * 0.98) { out.state = 'warn'; out.text = `That needs ${U.n((Math.abs(diff) / cur / weeks) * 100, 1)}% of your weight a week. Up to ${limit * 100}% is a better limit.`; }
      else out.text = `That is ${U.n((Math.abs(diff) / cur / weeks) * 100, 1)}% of your weight a week, within the recommended pace.`;
      return out;
    }
    const l = currentLift(t.exId, day);
    if (!l) { out.text = 'Log this lift with a set of 1–10 repetitions to start.'; return out; }
    const cur = l.top.v;
    out.cur = r1(cur);
    out.done = cur >= t.value;
    out.pct = t.value <= t.start ? 100 : ((cur - t.start) / (t.value - t.start)) * 100;
    if (out.done) return out;
    out.next = `Next step: ${fmt(Math.min(t.value, Math.floor(cur / 2.5) * 2.5 + 2.5))} kg.`;
    if (l.slope == null) { out.text = 'Three sessions over two weeks are needed for a forecast.'; return out; }
    if (l.slope <= 0.02) { out.state = 'warn'; out.text = 'Your estimate is not rising at the moment. Follow the next-set targets in the log for a few weeks.'; return out; }
    const need = (t.value - cur) / l.slope;
    out.vals = [fmt(t.value), fmt(cur), U.n(l.slope, 2), U.n(need, 0)];
    // Forecasts beyond a year say little; suggest a weight for the chosen date instead
    out.realistic = need <= 52 ? U.addDays(day, Math.ceil(need * 7)) : null;
    const reach = Math.floor((cur + l.slope * weeks) / 2.5) * 2.5;
    if (need > weeks * 1.05 && reach > cur && reach < t.value) out.reach = reach;
    if (t.by <= day) { out.state = 'warn'; out.text = 'The date has passed.'; }
    else if (need > weeks * 1.05) { out.state = 'warn'; out.text = `You gain about ${U.n(l.slope, 1)} kg a week, so this date is ahead of your pace.`; }
    else out.text = `You gain about ${U.n(l.slope, 1)} kg a week, so this is within reach.`;
    return out;
  }

  /** Numbers for the formulas on the "How it works" page */
  function numbers(day) {
    const rv = review(day);
    const c = rv.week.c;
    const out = {};
    if (c.weeks) { const s = sessionsGoal(c); out.sessions = { vals: s.vals }; }
    const v = volumeGoal(c).muscles.slice().sort((a, b) => b.cur - a.cur)[0];
    if (v && v.cur) out.volume = { vals: [fmt(v.x.direct), fmt(v.x.indirect), fmt(v.cur), v.target], note: `${v.name}, this week` };
    let big = null;
    c.keys.forEach((k) => { const s = muscleSets([k]); Object.keys(s).forEach((m) => { if (!big || total(s[m]) > big[2]) big = [k, m, total(s[m])]; }); });
    if (big) out.persession = { vals: [fmt(big[2])], note: `${R.muscleName(big[1])} on ${U.WD_LONG[U.wd(big[0])]}` };
    const l = lifts(day, 56)[0];
    if (l) {
      const t = topOf(l.points);
      out.e1rm = { vals: [fmt(t.kg), fmt(t.reps), fmt(t.v)], note: `${l.name}, ${U.fmtDate(t.k)}` };
      out.heavy = { vals: [fmt(t.v), fmt(0.8 * t.v)], note: l.name };
    }
    if (rv.push) out.balance = { vals: [fmt(rv.pull), fmt(rv.push), U.n(rv.pull / rv.push, 2)], note: 'This week' };
    const p = proteinGoal(c);
    if (p) out.protein = { vals: p.vals };
    if (rv.def != null) out.deficit = { vals: [U.signed(rv.def)] };
    R.state.targets.forEach((t) => { const f = forecast(t, day); if (f.vals) out[t.type === 'weight' ? 'gainrate' : 'pace'] = { vals: f.vals, note: t.type === 'weight' ? 'Your weight target' : t.name }; });
    return out;
  }

  R.coach = { week, review, streak, trend, aim, beaten, forecast, numbers, currentWeight, currentLift, tooLight, fmt };
})(window.R);
