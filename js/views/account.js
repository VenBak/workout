/* Recomp: account page: sign-in, email address and reminders. */
(function (R) {
  'use strict';
  (R.loaded = R.loaded || {})['views/account'] = '2026-12-26.2';

  const U = R.util;
  const C = R.cloud;
  let mode = 'login'; // login | signup | forgot | reset
  let resetName = '';

  const field = (id, label, type, extra) => `<label class="field"><span class="field-label">${label}</span><input type="${type}" id="${id}" ${extra || ''}></label>`;

  function guestHTML() {
    const name = (auto) => field('ac-user', 'Username', 'text', `autocomplete="${auto}" autocapitalize="none" spellcheck="false" value="${U.esc(resetName)}"`);
    const forms = {
      login: ['Sign in', name('username') + field('ac-pass', 'Password', 'password', 'autocomplete="current-password"'), 'Sign in'],
      signup: ['Create an account', name('username') + field('ac-pass', 'Password, at least 8 characters', 'password', 'autocomplete="new-password"'), 'Create account'],
      forgot: ['Reset your password', name('username'), 'Email me a code'],
      reset: ['Enter the code', `<p class="small muted">If this account has a confirmed email address, a 6-digit code is on its way.</p>${name('username')}${field('ac-code', 'Code', 'text', 'inputmode="numeric" autocomplete="one-time-code"')}${field('ac-pass', 'New password', 'password', 'autocomplete="new-password"')}`, 'Save new password'],
    };
    const [title, inner, cta] = forms[mode];
    const link = (m, l) => `<button class="link-btn" type="button" data-mode="${m}">${l}</button>`;
    return `<section class="panel account-guest">
      <h2 class="panel-title">${title}</h2>
      <form id="ac-form" novalidate>${inner}<p class="form-error" id="ac-err" role="alert" hidden></p><button class="btn btn-primary" type="submit">${cta}</button></form>
      <p class="small account-links">${mode === 'login' ? `${link('signup', 'Create an account')} ${link('forgot', 'Forgot your password?')}` : link('login', 'Back to sign in')}</p>
      <p class="small muted">What you have already logged in this browser is added to your account.</p>
    </section>`;
  }

  function statusText() {
    const s = C.status;
    if (s.state === 'synced') return `Everything is saved to your account${s.at ? ` (${s.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })})` : ''}.`;
    if (s.state === 'syncing') return 'Saving…';
    if (s.state === 'signin') return 'You have been signed out on this device. Sign out and in again to go on saving.';
    return `Your latest changes are in this browser and not in your account yet.${s.message ? ' ' + s.message : ''}`;
  }

  const hours = (sel) => Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === sel ? ' selected' : ''}>${U.pad(h)}:00</option>`).join('');

  function remindersHTML(u) {
    const r = u.reminders;
    const row = (k, title, note, extra) => `<div class="rem">
      <label class="switch"><input type="checkbox" role="switch" data-rem="${k}"${r[k].on ? ' checked' : ''}${u.email ? '' : ' disabled'}><span class="switch-ui" aria-hidden="true"></span><span>${title}</span></label>
      <label class="rem-time"><span class="sr-only">Time for: ${title}</span><select data-hour="${k}"${u.email ? '' : ' disabled'}>${hours(r[k].hour)}</select></label>
      <p class="small muted">${note}</p>${extra || ''}
    </div>`;
    const days = `<div class="chips" role="group" aria-label="Days for the weigh-in reminder">${U.WD.map((w, i) => `<button type="button" class="chip" data-wday="${i}" aria-pressed="${r.weight.days.includes(i)}" aria-label="${U.WD_LONG[i]}"${u.email ? '' : ' disabled'}>${w}</button>`).join('')}</div>`;
    return `<section class="panel">
      <h2 class="panel-title">Email reminders</h2>
      <p class="small muted">${u.email ? 'Each one is skipped on days when you have already done it.' : 'Confirm your email address first, then choose what to be reminded of.'}</p>
      ${row('gym', 'Go to the gym', 'On the training days in your plan, if no session is logged.')}
      ${row('weight', 'Log your weight', 'On the days you pick, if there is no weigh-in.', days)}
      ${row('log', 'Log your food', 'Every day, if no food is logged.')}
      <p class="small muted">Times are in ${U.esc(C.tz().replace(/_/g, ' '))} time. Emails arrive within about an hour of the time you choose.</p>
      ${u.email ? '<button class="btn btn-small" type="button" data-action="test">Send a test email</button>' : ''}
    </section>`;
  }

  function userHTML(u) {
    const email = u.pendingEmail
      ? `<p class="small">A 6-digit code was sent to <strong>${U.esc(u.pendingEmail)}</strong>. Check your spam folder too.</p>
        <form id="ac-verify" class="form-row" novalidate>${field('ac-code', 'Code', 'text', 'inputmode="numeric" autocomplete="one-time-code"')}<button class="btn btn-primary" type="submit">Confirm</button></form>`
      : '';
    return `<div class="grid-2 grid-settings"><div class="stack">
      <section class="panel">
        <h2 class="panel-title">${U.esc(u.username)}${u.admin ? ' <span class="tag tag-blue">Admin</span>' : ''}</h2>
        <p id="ac-status" role="status">${U.esc(statusText())}</p>
        <div class="button-row"><button class="btn" type="button" data-action="sync">Save now</button><button class="btn" type="button" data-action="logout">Sign out</button></div>
      </section>
      <section class="panel">
        <h2 class="panel-title">Email address</h2>
        <form id="ac-email" class="form-row" novalidate>${field('ac-mail', u.email ? 'Confirmed address' : 'Used for reminders and to reset your password', 'email', `autocomplete="email" value="${U.esc(u.email || u.pendingEmail)}"`)}<button class="btn" type="submit">${u.email ? 'Change' : u.pendingEmail ? 'Send a new code' : 'Send code'}</button></form>
        ${email}
        <p class="form-error" id="ac-err" role="alert" hidden></p>
        ${u.mailReady ? '' : '<p class="notice small">Email is not set up on the server yet, so codes and reminders cannot be sent.</p>'}
      </section>
    </div><div class="stack">
      ${remindersHTML(u)}
      <section class="panel"><details><summary>Delete account</summary>
        <p class="small">Removes your account and everything saved in it. The copy in this browser stays.</p>
        <form id="ac-delete" class="form-row" novalidate>${field('ac-delpass', 'Password', 'password', 'autocomplete="current-password"')}<button class="btn btn-danger" type="submit">Delete account</button></form>
      </details></section>
    </div></div>`;
  }

  function render(el) {
    const u = C.user;
    el.innerHTML = `<header class="page-head"><div><h1 class="h1">Account</h1>
      <p class="lede">${u ? 'Your logs are saved to your account and follow you to every device.' : 'Sign in to keep your logs safe in a database and use them on every device.'}</p></div></header>
      ${!C.available ? `<section class="panel"><p class="empty">Accounts are not switched on for this site yet. The steps are in README.md under "Accounts, database and reminders". Until then everything is saved in this browser.</p></section>` : u ? userHTML(u) : guestHTML()}`;
    if (!C.available) return;

    const $ = (q) => el.querySelector(q);
    const val = (q) => ($(q) ? $(q).value : '');
    const here = () => location.hash.replace(/^#\/?/, '').split('/')[0] === 'account';
    const redraw = () => { if (here()) render(el); };
    const fail = (e) => {
      const box = $('#ac-err');
      if (box && here()) { box.textContent = e.message; box.hidden = false; } else R.toast(e.message);
    };
    async function busy(btn, fn) {
      if (btn) btn.disabled = true;
      if ($('#ac-err')) $('#ac-err').hidden = true;
      try { await fn(); } catch (e) { fail(e); } finally { if (btn) btn.disabled = false; }
    }
    C.onstatus = () => { const s = document.getElementById('ac-status'); if (s) s.textContent = statusText(); };

    async function saveReminders(change) {
      const r = JSON.parse(JSON.stringify(C.user.reminders));
      change(r);
      try { await C.setReminders(r); R.toast('Reminders saved.'); } catch (e) { R.toast(e.message); redraw(); }
    }

    el.onsubmit = (e) => {
      e.preventDefault();
      const id = e.target.id;
      busy(e.target.querySelector('[type="submit"]'), async () => {
        if (id === 'ac-form') {
          const name = val('#ac-user').trim();
          if (mode === 'login') await C.login(name, val('#ac-pass'));
          else if (mode === 'signup') await C.signup(name, val('#ac-pass'));
          else if (mode === 'forgot') { await C.forgot(name); resetName = name; mode = 'reset'; redraw(); return; }
          else await C.reset(name, val('#ac-code'), val('#ac-pass'));
          mode = 'login'; resetName = '';
          R.toast(`Signed in as ${C.user.username}.`);
          redraw();
        } else if (id === 'ac-email') {
          await C.setEmail(val('#ac-mail').trim());
          R.toast(C.user.pendingEmail ? 'Code sent.' : 'Email address removed.');
          redraw();
        } else if (id === 'ac-verify') {
          await C.verify(val('#ac-code'));
          R.toast('Email address confirmed.');
          redraw();
        } else if (id === 'ac-delete') {
          if (!confirm('Delete your account and everything saved in it? This cannot be undone.')) return;
          await C.deleteAccount(val('#ac-delpass'));
          R.toast('Account deleted.');
          redraw();
        }
      });
    };
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.mode) { mode = b.dataset.mode; resetName = val('#ac-user').trim(); redraw(); }
      else if (b.dataset.wday != null) {
        const on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(on));
        const days = Array.from(el.querySelectorAll('[data-wday][aria-pressed="true"]')).map((x) => Number(x.dataset.wday));
        if (!days.length) { b.setAttribute('aria-pressed', 'true'); R.toast('Keep at least one day, or switch the reminder off.'); return; }
        saveReminders((r) => { r.weight.days = days; });
      } else if (b.dataset.action === 'sync') busy(b, async () => { await C.sync(); });
      else if (b.dataset.action === 'logout') busy(b, async () => { if (await C.logout()) redraw(); });
      else if (b.dataset.action === 'test') busy(b, async () => { await C.testMail(); R.toast('Test email sent.'); });
    };
    el.onchange = (e) => {
      const t = e.target;
      if (t.dataset.rem) saveReminders((r) => { r[t.dataset.rem].on = t.checked; });
      if (t.dataset.hour) saveReminders((r) => { r[t.dataset.hour].hour = Number(t.value); });
    };
  }

  R.views.account = { title: 'Account', render };
})(window.R);
