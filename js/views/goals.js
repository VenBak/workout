/* Recomp: training goals, this week's targets, personal targets and strength trend. */
(function (R) {
  'use strict';
  (R.loaded = R.loaded || {})['views/goals'] = '2026-12-26.2';

  const U = R.util;
  const why = (rule) => `<a class="why" href="#science/${rule}">Why?</a>`;
  const bar = (pct, label, done) => `<div class="meter${done ? ' meter-done' : ''}" role="meter" aria-label="${U.esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(Math.max(0, Math.min(100, pct)))}"><span style="width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%"></span></div>`;

  function goalRow(g, full) {
    return `<li class="wg${g.done ? ' wg-done' : ''}">
      <p class="wg-top"><strong>${g.title}</strong><span>${g.done ? '<span class="tag tag-good">Done</span> ' : ''}${R.coach.fmt(g.cur)} of ${R.coach.fmt(g.target)} ${g.unit}</span></p>
      ${bar((g.cur / g.target) * 100, g.title, g.done)}
      ${full ? `<p class="small muted">${U.esc(g.hint)} ${why(g.rule)}</p>` : ''}
      ${full && g.muscles ? `<details class="ex-more"><summary>Sets per muscle</summary><ul class="mus-list">${g.muscles.map((m) => `<li><span>${U.esc(m.name)}</span>${bar((m.cur / m.target) * 100, m.name, m.cur >= m.target)}<span class="mus-n">${R.coach.fmt(m.cur)} of ${m.target}</span></li>`).join('')}</ul></details>` : ''}
    </li>`;
  }

  /** Short version for the overview */
  function cardHTML() {
    if (!R.state.settings.goals.length) {
      return `<section class="panel goal-card"><h2 class="panel-title">Set a goal</h2><p class="muted">Pick what you train for and get weekly targets that fit what you already do.</p><p class="actions"><a class="btn btn-primary" href="#goals">Choose a goal</a></p></section>`;
    }
    const rv = R.coach.review(U.today());
    const w = rv.week;
    const next = w.goals.find((g) => !g.done);
    return `<section class="panel goal-card"><div class="panel-head"><h2 class="panel-title">This week's goals</h2><a class="small" href="#goals">${w.met} of ${w.goals.length} met</a></div>
      <ul class="wg-list wg-short">${w.goals.map((g) => goalRow(g)).join('')}</ul>
      <p class="goal-next">${U.esc(rv.extra ? rv.extra.text : next.hint)}</p></section>`;
  }

  const tipFor = (g) => g.tips[Math.floor(U.dayNum('2026-01-01', U.today())) % g.tips.length];

  function targetHTML(t) {
    const f = R.coach.forecast(t, U.today());
    const unit = t.type === 'weight' ? 'kg body weight' : 'kg estimated maximum';
    return `<li class="tgt${f.done ? ' wg-done' : ''}">
      <p class="wg-top"><strong>${t.type === 'weight' ? 'Body weight' : U.esc(t.name)}: ${U.n(t.value, t.value % 1 ? 1 : 0)} kg</strong><span>${f.done ? '<span class="tag tag-good">Reached</span>' : `by ${U.fmtDate(t.by, { day: 'numeric', month: 'short', year: 'numeric' })}`}</span></p>
      ${f.unsafe ? '' : bar(f.pct, 'Progress', f.done)}
      <p class="small ${f.state === 'warn' ? '' : 'muted'}">${f.unsafe ? '' : `Started at ${U.n(t.start, 1)}${f.cur != null ? `, now ${U.n(f.cur, 1)}` : ''} ${unit}. `}${f.done ? 'Well done. Set a new one when you are ready.' : `${f.text} ${f.next || ''}`} ${why(t.type === 'weight' ? 'gainrate' : 'pace')}</p>
      <p class="actions">${!f.done && f.state === 'warn' && f.realistic && f.realistic > t.by ? `<button class="btn btn-small" type="button" data-redate="${t.id}" data-date="${f.realistic}">Move to ${U.fmtDate(f.realistic, { day: 'numeric', month: 'short', year: 'numeric' })}</button>` : ''}${!f.done && f.reach ? `<button class="btn btn-small" type="button" data-rekg="${t.id}" data-kg="${f.reach}">Aim for ${U.n(f.reach, f.reach % 1 ? 1 : 0)} kg by then</button>` : ''}<button class="btn btn-small btn-quiet btn-del" type="button" data-del="${t.id}">Remove</button></p>
    </li>`;
  }

  function render(el) {
    const s = R.state.settings;
    const today = U.today();
    const sel = s.goals;
    const chosen = R.TRAINING_GOALS.filter((g) => sel.includes(g.id));
    const rv = sel.length ? R.coach.review(today) : null;
    const run = R.coach.streak(today);
    const lastSun = U.addDays(U.monday(today), -1);
    const hadLast = U.range(U.addDays(lastSun, -6), lastSun).some(R.metrics.trained);
    const last = sel.length && hadLast ? R.coach.week(lastSun) : null;
    const tr = R.coach.trend(today);
    const lifts = R.EXERCISES.filter((e) => e.type === 'compound');

    el.innerHTML = `
      <header class="page-head"><div><h1 class="h1">Goals</h1>
        <p class="lede">Weekly targets one step ahead of what you already do. <a href="#science">See the sources and calculations</a></p></div></header>
      <div class="grid-2 grid-settings${sel.length ? ' goals-chosen' : ''}"><div class="stack">
        <section class="panel">
          <fieldset class="goal-pick"><legend class="panel-title">What do you train for?</legend>
            <p class="small muted">Choose up to three. Goals compete for recovery, so fewer works better.</p>
            ${R.TRAINING_GOALS.map((g) => `<label class="split-card"><input type="checkbox" name="goal" value="${g.id}"${sel.includes(g.id) ? ' checked' : ''}><span class="split-body"><span class="split-name">${g.name}</span><span class="split-why">${g.about}</span></span></label>`).join('')}
          </fieldset>
          ${sel.includes('rehab') ? '<p class="notice small">Get checked first if you have pain at night or at rest, weakness, numbness, or pain after a fall. This app cannot examine you.</p>' : ''}
          <label class="switch tips-switch"><input type="checkbox" role="switch" id="tips-on"${s.tips ? ' checked' : ''}><span class="switch-ui" aria-hidden="true"></span><span>Show next-set targets in the log</span></label>
        </section>
        ${chosen.length ? `<section class="panel"><h2 class="panel-title">Tips for today</h2><ul class="tip-list">${chosen.map((g) => { const t = tipFor(g); return `<li><strong>${g.name}</strong><span>${t[1]} ${why(t[0])}</span></li>`; }).join('')}</ul></section>` : ''}
      </div><div class="stack">
        ${rv ? `<section class="panel"><div class="panel-head"><h2 class="panel-title">This week</h2><span class="small muted">${run ? `${U.plural(run, 'week')} in a row` : ''}</span></div>
          <ul class="wg-list">${rv.week.goals.map((g) => goalRow(g, true)).join('')}</ul>
          ${rv.extra ? `<p class="extra${rv.extra.rest ? ' extra-rest' : ''}">${U.esc(rv.extra.text)} ${why('extra')}</p>` : ''}
          ${rv.notes.length ? `<h3 class="h3 notes-h">Worth knowing</h3><ul class="note-list">${rv.notes.map(([r, t]) => `<li>${U.esc(t)} ${why(r)}</li>`).join('')}</ul>` : ''}
          ${last ? `<p class="small muted last-week">Last week you met ${last.met} of ${last.goals.length}.</p>` : ''}</section>`
          : '<section class="panel"><p class="empty">Choose a goal to get your targets for this week.</p></section>'}
        <section class="panel"><h2 class="panel-title">Your own targets</h2>
          ${R.state.targets.length ? `<ul class="wg-list">${R.state.targets.map(targetHTML).join('')}</ul>` : '<p class="small muted">Set a lift or a body weight with a date. You will see whether the date fits your pace.</p>'}
          <form id="tgt-form" class="form-row tgt-form" novalidate>
            <label class="field"><span class="field-label">Target</span><select id="tgt-type"><option value="lift"${R.ui.tgtType === 'weight' ? '' : ' selected'}>Lift</option><option value="weight"${R.ui.tgtType === 'weight' ? ' selected' : ''}>Body weight</option></select></label>
            <label class="field grow" id="tgt-ex-field"${R.ui.tgtType === 'weight' ? ' hidden' : ''}><span class="field-label">Exercise</span><select id="tgt-ex">${lifts.map((e) => `<option value="${e.id}"${e.id === (tr[0] ? tr[0].id : 'bench-press') ? ' selected' : ''}>${U.esc(e.name)}</option>`).join('')}</select></label>
            <label class="field"><span class="field-label">Weight (kg)</span><input type="text" inputmode="decimal" id="tgt-kg"></label>
            <label class="field"><span class="field-label">By</span><input type="date" id="tgt-by" min="${U.addDays(today, 7)}" value="${U.addDays(today, 84)}"></label>
            <button class="btn btn-primary" type="submit">Add target</button>
          </form>
          <p class="small muted">For a lift, the weight is your best single repetition, estimated from your sets.</p>
        </section>
        ${tr.length ? `<section class="panel"><h2 class="panel-title">Strength, last 4 weeks</h2><ul class="trend">${tr.map((t) => `<li><span>${U.esc(t.name)}</span><strong>${U.n(t.now.v, 1)} kg</strong>${t.pct == null ? '<span class="delta delta-neutral">New</span>' : Math.abs(t.pct) < 0.5 ? '<span class="delta delta-neutral">Steady</span>' : `<span class="delta delta-${t.pct > 0 ? 'good' : 'bad'}">${t.pct > 0 ? '↑' : '↓'} ${U.n(Math.abs(t.pct), 1)}%</span>`}</li>`).join('')}</ul><p class="small muted">Estimated maximum against the 4 weeks before. ${why('e1rm')}</p></section>` : ''}
      </div></div>`;

    const $ = (q) => el.querySelector(q);
    el.onchange = (e) => {
      const t = e.target;
      if (t.name === 'goal') {
        const list = Array.from(el.querySelectorAll('input[name="goal"]:checked')).map((x) => x.value);
        if (list.length > 3) { t.checked = false; R.toast('Choose up to three. Untick one first.'); return; }
        s.goals = list;
        R.store.save();
        render(el);
        const f = $(`input[name="goal"][value="${t.value}"]`);
        if (f) f.focus({ preventScroll: true });
      } else if (t.id === 'tips-on') { s.tips = t.checked; R.store.save(); }
      else if (t.id === 'tgt-type') { R.ui.tgtType = t.value; $('#tgt-ex-field').hidden = t.value === 'weight'; }
    };
    el.onsubmit = (e) => {
      e.preventDefault();
      const type = $('#tgt-type').value;
      const value = U.num($('#tgt-kg').value);
      const by = $('#tgt-by').value;
      if (!(value >= 1 && value <= 600) || (type === 'weight' && value < 30)) { R.toast('Enter a weight in kg.'); $('#tgt-kg').focus(); return; }
      if (!U.isKey(by) || by <= today) { R.toast('Pick a date in the future.'); $('#tgt-by').focus(); return; }
      const exId = type === 'lift' ? $('#tgt-ex').value : '';
      const lift = exId && R.coach.currentLift(exId, today);
      const start = type === 'weight' ? R.coach.currentWeight(today) : lift && lift.top.v;
      if (start == null || start === false) { R.toast(type === 'weight' ? 'Log your weight first.' : 'Log this lift first, with a set of 1–10 repetitions.'); return; }
      if (type === 'weight' && R.coach.tooLight(value)) { R.toast('That is below the healthy range for your height. Choose a higher weight.'); return; }
      if (type === 'lift' && start >= value) { R.toast(`Your estimate is already ${U.n(start, 1)} kg. Aim higher.`); return; }
      R.state.targets.push({ id: `target-${U.uid()}`, type, exId, name: exId ? R.exById[exId].name : '', value, by, start: Math.round(start * 10) / 10 });
      R.store.save();
      render(el);
    };
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.del) { R.state.targets = R.state.targets.filter((t) => t.id !== b.dataset.del); R.store.save(); render(el); }
      if (b.dataset.rekg) { const t = R.state.targets.find((x) => x.id === b.dataset.rekg); t.value = Number(b.dataset.kg); R.store.save(); render(el); }
      if (b.dataset.redate) { const t = R.state.targets.find((x) => x.id === b.dataset.redate); t.by = b.dataset.date; R.store.save(); render(el); }
    };
  }

  R.goalCardHTML = cardHTML;
  R.views.goals = { title: 'Goals', render };
})(window.R);
