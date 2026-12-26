/* Recomp: the person's own sessions. Built on the Plan page, picked in the Log. */
(function (R) {
  'use strict';
  (R.loaded = R.loaded || {})['views/sessions'] = '2026-12-26.2';

  const U = R.util;
  const CORE = ['abs', 'obliques', 'lowerback'];

  /** How an exercise is dosed when it is added on its own */
  function roleOf(ex) {
    if (!ex) return 'iso';
    if (ex.type === 'cardio') return 'cardio';
    if (ex.type === 'stretch') return 'stretch';
    if (ex.type === 'power') return 'secondary';
    if (ex.muscle === 'rotatorcuff') return 'prehab';
    if (ex.type === 'compound') return ex.equip === 'barbell' ? 'main' : 'secondary';
    return CORE.includes(ex.muscle) ? 'core' : 'iso';
  }

  /** Average of the numbers in "30–45 s" */
  const mid = (text) => { const m = (String(text || '').match(/\d+/g) || []).map(Number); return m.length ? U.mean(m.slice(0, 2)) : null; };

  function defaults(ex) {
    const role = roleOf(ex);
    if (role === 'cardio') return { sets: 1, reps: '', min: (/min/.test(ex.dose || '') && !/×/.test(ex.dose) && mid(ex.dose)) || 20 };
    if (role === 'stretch') return { sets: 2, reps: ex.dose || '30 s', min: null };
    return { sets: R.ROLES[role].sets, reps: ex.dose || R.ROLES[role].reps, min: null };
  }

  /** Minutes for one exercise, rest included; the same time per set as the plan uses */
  function itemMinutes(it) {
    const ex = R.exById[it.id];
    const role = roleOf(ex);
    if (role === 'cardio') return it.min || 20;
    if (role === 'stretch') {
      const n = mid(it.reps) || 30;
      const work = /\bs\b/.test(it.reps) ? n : n * 4; // slow reps take about 4 s
      return (it.sets * (work * (ex.side ? 2 : 1) + 15)) / 60;
    }
    return it.sets * (R.ROLES[role].min + (ex && ex.side ? 0.5 : 0));
  }

  /** Whole session, with a warm-up when there is lifting in it */
  function minutes(items) {
    if (!items.length) return { total: 0, warmup: 0 };
    const lifting = items.some((it) => !['cardio', 'stretch'].includes(roleOf(R.exById[it.id])));
    const warmup = lifting ? R.program.WARMUP_MIN : 0;
    const total = U.sum(items.map(itemMinutes)) + warmup;
    return { total: Math.max(5, Math.round(total / 5) * 5), warmup };
  }

  const doseOf = (it) => (roleOf(R.exById[it.id]) === 'cardio' ? `${U.n(it.min || 20)} min` : `${it.sets} × ${it.reps}${R.exById[it.id] && R.exById[it.id].side ? ' ' + R.exById[it.id].side : ''}`);

  const timeText = (items) => {
    const m = minutes(items);
    return items.length ? `About ${m.total} minutes${m.warmup ? `, including ${m.warmup} minutes to warm up` : ''}` : 'Add exercises to see how long it takes';
  };

  function cardHTML(s) {
    return `<article class="day-card session-card">
      <header class="session-head"><h3>${U.esc(s.name)}</h3><p class="muted small">${timeText(s.items)}.</p></header>
      <ul class="mini-list">${s.items.map((it) => `<li><span>${U.esc(it.name)}</span><span class="dose">${U.esc(doseOf(it))}</span></li>`).join('')}</ul>
      <p class="actions">
        <button class="btn btn-small" type="button" data-ses="log" data-id="${s.id}">Log this today</button>
        <button class="btn btn-small btn-quiet" type="button" data-ses="edit" data-id="${s.id}">Edit</button>
        <button class="btn btn-small btn-quiet btn-del" type="button" data-ses="delete" data-id="${s.id}">Delete</button>
      </p>
    </article>`;
  }

  function rowHTML(it, i, n) {
    const cardio = roleOf(R.exById[it.id]) === 'cardio';
    const name = U.esc(it.name);
    return `<li class="ses-row">
      <span class="ses-name">${name}</span>
      ${cardio
        ? `<label class="ses-in"><span>Minutes</span><input type="text" inputmode="numeric" data-si="${i}" data-sk="min" value="${it.min || ''}" aria-label="Minutes of ${name}"></label>`
        : `<label class="ses-in"><span>Sets</span><input type="text" inputmode="numeric" data-si="${i}" data-sk="sets" value="${it.sets}" aria-label="Sets of ${name}"></label>
           <label class="ses-in ses-reps"><span>Reps or time</span><input type="text" maxlength="30" data-si="${i}" data-sk="reps" value="${U.esc(it.reps)}" aria-label="Reps or time for ${name}"></label>`}
      <span class="ses-btns">
        <button class="icon-btn" type="button" data-ses="up" data-i="${i}" aria-label="Move ${name} up"${i ? '' : ' disabled'}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 10 5-5 5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button class="icon-btn" type="button" data-ses="down" data-i="${i}" aria-label="Move ${name} down"${i < n - 1 ? '' : ' disabled'}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button class="icon-btn" type="button" data-ses="remove" data-i="${i}" aria-label="Remove ${name}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
      </span>
    </li>`;
  }

  function editorHTML(d) {
    return `<section class="panel session-edit" aria-label="${d.id ? 'Edit session' : 'New session'}">
      <h3 class="panel-title">${d.id ? 'Edit session' : 'New session'}</h3>
      <label class="field"><span class="field-label">Name</span><input type="text" id="ses-name" maxlength="60" value="${U.esc(d.name)}" placeholder="For example: Quick push"></label>
      ${d.items.length ? `<ol class="ses-list">${d.items.map((it, i) => rowHTML(it, i, d.items.length)).join('')}</ol>` : ''}
      <div class="inline-group add-ex">
        <label class="sr-only" for="ses-add">Exercise to add</label>
        <select id="ses-add">${R.exerciseOptionsHTML(R.ui.sessionPick)}</select>
        <button class="btn btn-small" type="button" data-ses="add">Add exercise</button>
      </div>
      <p class="ses-time" id="ses-time" aria-live="polite">${timeText(d.items)}</p>
      <p class="actions"><button class="btn btn-primary" type="button" data-ses="save">Save session</button><button class="btn btn-quiet" type="button" data-ses="cancel">Cancel</button></p>
    </section>`;
  }

  function sectionHTML() {
    const list = R.state.customSessions;
    const d = R.ui.sessionDraft;
    return `<div class="week-head"><h2 class="h2">Your own sessions</h2>${d ? '' : '<button class="btn btn-small" type="button" data-ses="new">Create a session</button>'}</div>
      ${d ? editorHTML(d) : ''}
      ${list.length ? `<div class="session-grid">${list.filter((s) => !d || s.id !== d.id).map(cardHTML).join('')}</div>`
        : d ? '' : '<p class="muted small session-empty">Put together a session from any exercises, give it a name and see how long it takes. You can then pick it in the log.</p>'}`;
  }

  /** Wire up the section inside `box`. Listeners sit on the box, so the page's own handlers are untouched. */
  function mount(box) {
    const draw = (sel) => {
      box.innerHTML = sectionHTML();
      const f = sel && box.querySelector(sel);
      if (f) f.focus();
    };
    draw();

    box.addEventListener('input', (e) => {
      const d = R.ui.sessionDraft;
      const t = e.target;
      if (!d) return;
      if (t.id === 'ses-name') d.name = t.value;
      if (t.dataset.sk) {
        const it = d.items[Number(t.dataset.si)];
        if (t.dataset.sk === 'reps') it.reps = t.value;
        else {
          const n = Math.round(U.num(t.value) || 0);
          const max = t.dataset.sk === 'sets' ? 20 : 300;
          if (n >= 1 && n <= max) it[t.dataset.sk] = n;
        }
        box.querySelector('#ses-time').textContent = timeText(d.items);
      }
    });

    box.addEventListener('change', (e) => {
      if (e.target.id === 'ses-add') R.ui.sessionPick = e.target.value;
      // Show the value that is really used if something unusable was typed
      const d = R.ui.sessionDraft;
      if (d && e.target.dataset.sk && e.target.dataset.sk !== 'reps') e.target.value = d.items[Number(e.target.dataset.si)][e.target.dataset.sk];
    });

    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ses]');
      if (!b) return;
      e.stopPropagation();
      const a = b.dataset.ses;
      const d = R.ui.sessionDraft;
      const saved = R.state.customSessions.find((s) => s.id === b.dataset.id);
      const i = Number(b.dataset.i);
      if (a === 'new') { R.ui.sessionDraft = { id: '', name: '', items: [] }; draw('#ses-name'); }
      else if (a === 'edit') {
        if (d && d.items.length && !confirm('Discard the session you are working on?')) return;
        R.ui.sessionDraft = JSON.parse(JSON.stringify(saved));
        draw('#ses-name');
      } else if (a === 'cancel') { R.ui.sessionDraft = null; draw('[data-ses="new"]'); }
      else if (a === 'add') {
        const ex = R.exById[box.querySelector('#ses-add').value];
        if (!ex) return;
        R.ui.sessionPick = ex.id;
        d.items.push(Object.assign({ id: ex.id, name: ex.name }, defaults(ex)));
        draw('#ses-add');
      } else if (a === 'remove') { d.items.splice(i, 1); draw('#ses-add'); }
      else if (a === 'up' || a === 'down') {
        const j = i + (a === 'up' ? -1 : 1);
        d.items.splice(j, 0, d.items.splice(i, 1)[0]);
        draw(`[data-ses="${a}"][data-i="${j}"]:not(:disabled), [data-ses="remove"][data-i="${j}"]`);
      } else if (a === 'save') {
        if (!d.name.trim()) { R.toast('Give the session a name.'); box.querySelector('#ses-name').focus(); return; }
        if (!d.items.length) { R.toast('Add at least one exercise.'); box.querySelector('#ses-add').focus(); return; }
        const s = R.store.saveSession(d);
        R.ui.sessionDraft = null;
        R.toast(`${s.name} saved.`);
        draw('[data-ses="new"]');
      } else if (a === 'delete') {
        if (!confirm(`Delete ${saved.name}? Days where you logged it keep it.`)) return;
        R.store.removeSession(saved.id);
        R.toast(`${saved.name} deleted.`);
        draw('[data-ses="new"]');
      } else if (a === 'log') {
        if (R.actions.logSession(U.today(), saved.id)) location.hash = `#log/${U.today()}`;
      }
    });
  }

  R.sessions = { mount, minutes, itemMinutes, doseOf };
})(window.R);
