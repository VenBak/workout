/* Recomp: every rule with its formula, the person's own numbers and the sources. */
(function (R) {
  'use strict';
  (R.loaded = R.loaded || {})['views/science'] = '2026-12-26.2';

  const U = R.util;
  const KIND = { research: ['From research', 'tag-good'], reported: ['Research, figure from a summary', 'tag-blue'], practice: ['Practical rule', ''] };

  function render(el, param) {
    const now = R.coach.numbers(U.today());
    el.innerHTML = `
      <header class="page-head"><div><h1 class="h1">How it works</h1>
        <p class="lede">Every target in the app, how it is calculated and where it comes from.</p></div></header>
      <section class="panel sci-intro">
        <p><span class="tag tag-good">From research</span> The number or direction comes from a study or review.</p>
        <p><span class="tag tag-blue">Research, figure from a summary</span> The study exists, but the exact figure was read in someone else's summary.</p>
        <p><span class="tag">Practical rule</span> Common coaching practice or a judgement made for this app.</p>
        <p class="small muted">For most papers only the abstract could be read; the source list says which. Studies describe averages of mostly young, healthy adults. This is general information and not medical advice. <a href="docs/training-and-nutrition-review.pdf">Read the full review (PDF)</a></p>
      </section>
      <div class="sci-list">${R.RULES.map((r) => {
        const n = now[r.id];
        return `<section class="panel sci" id="rule-${r.id}" tabindex="-1">
          <h2 class="panel-title">${r.title} <span class="tag ${KIND[r.kind][1]}">${KIND[r.kind][0]}</span></h2>
          <p>${r.text}</p>
          ${R.formula(r.id)}
          ${n ? `<div class="sci-you"><p class="small"><strong>Your numbers</strong>${n.note ? ` <span class="muted">${U.esc(n.note)}</span>` : ''}</p>${R.formula(r.id + '_n', n.vals)}</div>` : ''}
          ${r.src.length ? `<p class="small muted">Sources: ${r.src.map((s) => `<a href="${R.SOURCES[s][2]}" target="_blank" rel="noopener">${R.SOURCES[s][0]}</a>`).join('; ')}.</p>` : ''}
        </section>`;
      }).join('')}</div>
      <section class="panel"><h2 class="panel-title">All sources</h2><ul class="src-list">${Object.values(R.SOURCES).map((s) => `<li><a href="${s[2]}" target="_blank" rel="noopener">${s[0]}</a><span class="small muted">${s[1]}. Read: ${s[3]}.</span></li>`).join('')}</ul></section>`;
    const target = param && /^[a-z0-9]+$/.test(param) && el.querySelector(`#rule-${param}`);
    if (target) setTimeout(() => { target.scrollIntoView({ block: 'start' }); target.focus({ preventScroll: true }); }, 0);
  }

  R.views.science = { title: 'How it works', render };
})(window.R);
