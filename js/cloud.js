/* Recomp: sign-in and syncing with the account server.
   The browser copy stays the working copy, so the app also works offline. `base` is the last
   version both sides agreed on; comparing against it shows what changed on each side. */
(function (R) {
  'use strict';
  (R.loaded = R.loaded || {})['cloud'] = '2026-12-26.2';

  const API = (R.API_URL || '').replace(/\/$/, '');
  const AKEY = 'recomp:account:v1'; // {token, user}
  const BKEY = 'recomp:base:v1'; // {username, rev, data}

  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full or blocked */ } };

  let acct = API ? read(AKEY) : null;
  let base = read(BKEY);
  // If the browser lost the data but kept the base, an empty copy must not look like deletions
  if (R.store.loadedEmpty || R.store.loadProblem) base = null;

  /* Same content gives the same text, whatever the key order */
  function canon(v) {
    if (Array.isArray(v)) return `[${v.map((x) => canon(x === undefined ? null : x)).join()}]`;
    if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join()}}`;
    return JSON.stringify(v);
  }
  const same = (a, b) => canon(a === undefined ? null : a) === canon(b === undefined ? null : b);

  /** Three-way merge. Objects merge key by key; where both sides changed one value, this device wins. */
  function merge(b, mine, theirs, depth) {
    if (same(mine, b)) return theirs;
    if (same(theirs, b) || same(mine, theirs)) return mine;
    const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
    if (depth > 0 && obj(mine) && obj(theirs)) {
      const out = {};
      const bb = obj(b) ? b : {};
      new Set(Object.keys(theirs).concat(Object.keys(mine))).forEach((k) => {
        const v = merge(bb[k], mine[k], theirs[k], depth - 1);
        if (v !== undefined) out[k] = v;
      });
      return out;
    }
    // Lists of things with ids (foods, custom exercises): keep additions from both sides
    if (Array.isArray(mine) && Array.isArray(theirs) && mine.concat(theirs).every((x) => obj(x) && x.id) && new Set(mine.map((x) => x.id)).size === mine.length) {
      const was = new Map((Array.isArray(b) ? b : []).map((x) => [x.id, x]));
      const other = new Map(theirs.map((x) => [x.id, x]));
      const out = [];
      mine.forEach((x) => {
        const o = other.get(x.id);
        const w = was.get(x.id);
        if (o) out.push(merge(w, x, o, 0));
        else if (!w || !same(w, x)) out.push(x); // new or edited here
      });
      const have = new Set(mine.map((x) => x.id));
      theirs.forEach((x) => { if (!have.has(x.id) && (!was.has(x.id) || !same(was.get(x.id), x))) out.push(x); });
      return out;
    }
    return mine === undefined ? theirs : mine; // an edit beats a deletion
  }

  async function call(name, body, query) {
    let res;
    try {
      res = await fetch(`${API}?r=${name}${query || ''}`, {
        method: body ? 'POST' : 'GET',
        headers: Object.assign(body ? { 'Content-Type': 'application/json' } : {}, acct ? { Authorization: `Bearer ${acct.token}` } : {}),
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      const err = new Error('The server could not be reached. Check your connection.');
      err.status = 0;
      throw err;
    }
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(out.error || 'The server had a problem. Try again in a moment.');
      err.status = res.status;
      throw err;
    }
    return out;
  }

  let status = { state: acct ? 'waiting' : 'off', at: null, message: '' };
  function setStatus(state, message) {
    status = { state, at: state === 'synced' ? new Date() : status.at, message: message || '' };
    const nav = document.getElementById('nav-status');
    if (nav) nav.textContent = !acct ? 'Your data stays in this browser.' : { synced: 'Saved to your account.', syncing: 'Saving to your account…', waiting: 'Changes not saved to your account yet.', error: 'Not saved to your account yet.', signin: 'Sign in again to save your data.' }[state] || '';
    if (C.onstatus) C.onstatus();
  }

  const typing = () => {
    const a = document.activeElement;
    return !!(a && a.closest && a.closest('#view') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  };

  function setBase(rev, data) {
    base = { username: acct.user.username, rev, data };
    write(BKEY, base);
  }

  let running = null;
  let again = false;
  let timer = null;

  function sync() {
    if (!acct || R.store.loadProblem === 'blocked') return Promise.resolve(false);
    if (running) { again = true; return running; }
    clearTimeout(timer);
    running = run().finally(() => {
      running = null;
      if (again) { again = false; C.syncSoon(); }
    });
    return running;
  }

  async function run() {
    const who = acct.token;
    setStatus('syncing');
    try {
      for (let i = 0; i < 4; i++) {
        const got = await call('data', null, `&app=recomp&rev=${base ? base.rev : -1}`);
        if (!acct || acct.token !== who) return false;
        const theirs = got.data === undefined ? base.data : got.data;
        let mine = JSON.parse(JSON.stringify(R.store.snapshot()));
        if (theirs) {
          const from = base ? base.data : JSON.parse(JSON.stringify(R.store.defaults()));
          const merged = merge(from, mine, theirs, 4);
          if (!same(merged, mine)) {
            // Changes from another device: do not redraw the page under someone's fingers
            if (typing()) { setStatus('waiting'); C.syncSoon(4000); return false; }
            R.store.adopt(merged);
            mine = JSON.parse(JSON.stringify(R.store.snapshot()));
            R.route();
          }
          setBase(got.rev, theirs);
          if (same(mine, theirs)) { setStatus('synced'); return true; }
        }
        try {
          const put = await call('data', { rev: got.rev, data: mine }, '&app=recomp');
          if (!acct || acct.token !== who) return false;
          setBase(put.rev, mine);
          setStatus('synced');
          return true;
        } catch (e) {
          if (e.status !== 409) throw e; // another device saved first: fetch, merge, retry
        }
      }
      throw new Error('Another device keeps saving at the same time.');
    } catch (e) {
      if (e.status === 401) { setStatus('signin', e.message); return false; }
      setStatus('error', e.message);
      C.syncSoon(60000);
      return false;
    }
  }

  function signedIn(out) {
    const name = out.user.username;
    if (base && base.username !== name) {
      if (!confirm(`This browser still holds data from the account "${base.username}". Replace it with the data of "${name}"? Export a backup first if you want to keep it.`)) {
        const t = out.token;
        acct = { token: t, user: out.user };
        call('logout', {}).catch(() => {});
        acct = null;
        throw new Error('Not signed in.');
      }
      R.store.reset();
      base = null;
      write(BKEY, null);
    }
    acct = { token: out.token, user: out.user };
    write(AKEY, acct);
    return sync();
  }
  function setUser(out) { if (out.user && acct) { acct.user = out.user; write(AKEY, acct); } return out; }

  const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return 'UTC'; } };

  const C = R.cloud = {
    available: !!API,
    merge,
    get user() { return acct && acct.user; },
    get status() { return status; },
    onstatus: null,
    tz,
    sync,
    syncSoon(ms) { if (!acct) return; clearTimeout(timer); timer = setTimeout(sync, ms || 2000); },
    /** Called by the store after every local save */
    changed() { if (acct) { if (status.state === 'synced') setStatus('waiting'); C.syncSoon(); } },
    async signup(username, password) { await signedIn(await call('signup', { username, password, tz: tz() })); },
    async login(username, password) { await signedIn(await call('login', { username, password })); },
    forgot: (username) => call('forgot', { username }),
    async reset(username, code, password) { await signedIn(await call('reset', { username, code, password })); },
    async refresh() { return setUser(await call('me')); },
    async setEmail(email) { return setUser(await call('email', { email })); },
    async verify(code) { return setUser(await call('verify', { code })); },
    async setReminders(r) { return setUser(await call('reminders', Object.assign({}, r, { tz: tz() }))); },
    testMail: () => call('testmail', {}),
    /** Data stays in this browser; signing in again carries on where it stopped */
    async logout() {
      const ok = await sync();
      if (!ok && !confirm('Your latest changes could not be saved to your account. Sign out anyway? They stay in this browser.')) return false;
      await call('logout', {}).catch(() => {});
      acct = null;
      write(AKEY, null);
      setStatus('off');
      return true;
    },
    async deleteAccount(password) {
      await call('delete', { password });
      acct = null; base = null;
      write(AKEY, null); write(BKEY, null);
      setStatus('off');
    },
    start() {
      setStatus(status.state);
      if (!acct) return;
      sync();
      document.addEventListener('visibilitychange', () => sync());
      window.addEventListener('online', () => sync());
    },
  };

  // Two open tabs: take over what the other one saved instead of overwriting it
  window.addEventListener('storage', (e) => {
    if (e.key === BKEY) base = read(BKEY);
    if (e.key === AKEY && API) { acct = read(AKEY); setStatus(acct ? 'waiting' : 'off'); }
    if (e.key === R.store.KEY && e.newValue && !typing()) { R.store.adoptFromTab(e.newValue); R.route(); }
  });
})(window.R);
