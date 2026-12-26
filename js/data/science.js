/* Recomp: the training goals, the rules behind the targets and the papers they come from.
   kind: research = from a study or review; reported = figure read in a secondary source; practice = coaching judgement. */
(function (R) {
  'use strict';
  (R.loaded = R.loaded || {})['data/science'] = '2026-12-26.2';

  R.TRAINING_GOALS = [
    { id: 'growth', name: 'Build muscle', about: 'Enough hard sets for the big muscle groups, taken close to failure.',
      tips: [['effort', 'End most sets with 0–3 repetitions left in you. Stopping much earlier gives less growth.'], ['volume', 'Rows also train your biceps and presses your triceps, so those sets count half for them.'], ['persession', 'Split a muscle over two days instead of doing everything in one long session.']] },
    { id: 'bodybuilding', name: 'Bodybuilding', about: 'Growth for every muscle, with extra attention for the ones that lag. Judged on size, definition and symmetry.',
      tips: [['volume', 'Side delts, rear delts and calves are easy to skip. Give your smallest number the first fresh set of the day.'], ['gainrate', 'In a gaining phase, 0.25–0.5% of body weight a week adds muscle without needless fat.'], ['protein', 'Spread protein over 3–6 meals, about 0.4–0.55 g per kg in each.']] },
    { id: 'strength', name: 'Get stronger', about: 'Heavy, crisp sets of your main lifts on at least two days a week.',
      tips: [['effort', 'For strength you can stop 3–5 repetitions before failure. Weight on the bar matters more than exhaustion.'], ['persession', 'One or two heavy sets of a lift give most of the strength benefit of that session. Come back to it later in the week.'], ['heavy', 'Do the heavy lift first, while you are fresh.']] },
    { id: 'sport', name: 'Sport performance', about: 'Jumps, throws and sprints next to your lifting, for speed and power.',
      tips: [['power', 'Do jumps and sprints before lifting and stop when you slow down. Quality beats quantity here.'], ['power', 'Plyometrics suit jumping best; resisted sprints help sprinting.']] },
    { id: 'resilience', name: 'Injury resistance', about: 'Short, regular work for balance, hamstrings, single legs and shoulders.',
      tips: [['prevention', 'Ten minutes twice a week is enough to start. Make it your warm-up.'], ['prevention', 'Hamstring-specific exercise such as the Nordic curl has the clearest effect on hamstring injuries.'], ['balance', 'Match your pressing with at least as many pulling sets.']] },
    { id: 'rehab', name: 'Ease back from pain', about: 'Careful loading with recovery in between. Targets never push you to do more than planned.',
      tips: [['rehab', 'Tendons respond to load that rises over time, with rest between heavy days.'], ['rehab', 'If pain is worse the next day, repeat or lower the weight instead of adding.'], ['rehab', 'See a physiotherapist for pain at night or at rest, weakness, numbness, or pain that lasts more than a few weeks.']] },
  ];

  R.SOURCES = {
    pelland: ['Pelland et al. 2026, Sports Medicine', 'Weekly volume and frequency: 67 studies, 2,058 people', 'https://doi.org/10.1007/s40279-025-02344-w', 'abstract'],
    acsm: ['ACSM position stand 2026, Med Sci Sports Exerc', 'Overview of 137 systematic reviews', 'https://doi.org/10.1249/MSS.0000000000003897', 'abstract'],
    acsmsum: ['Move Your Bones 2026', 'Summary that reports the ACSM set and load figures', 'https://www.moveyourbonespt.com/blog/2026-acsm-resistance-training-guidelines', 'secondary source'],
    persession: ['Per-session volume meta-regressions, SportRxiv 2025', 'Preprint, not peer reviewed when read', 'https://sportrxiv.org/index.php/server/preprint/view/537', 'preprint record'],
    robinson: ['Robinson et al. 2024, Sports Medicine', 'How close to failure to train: 55 studies', 'https://doi.org/10.1007/s40279-024-02069-2', 'abstract'],
    fau: ['Florida Atlantic University 2024', 'Press release on the study above', 'https://www.eurekalert.org/news-releases/1053119', 'press release'],
    plotkin: ['Plotkin et al. 2022, PeerJ', 'Adding load or adding reps: 43 trained people, 8 weeks', 'https://doi.org/10.7717/peerj.14142', 'abstract and excerpts'],
    chaves: ['Chaves et al. 2024, Int J Sports Med', 'Adding load or adding reps: 39 untrained people, 10 weeks', 'https://doi.org/10.1055/a-2256-5857', 'abstract'],
    mayhew: ['Mayhew et al. 2008, J Strength Cond Res', 'Estimates of the one-repetition maximum are better below 10 reps', 'https://pubmed.ncbi.nlm.nih.gov/18714230/', 'abstract'],
    reynolds: ['J Strength Cond Res 2006;20:584–592', 'Advises no more than 10 reps in linear formulas', 'https://www.unm.edu/~rrobergs/478RMStrengthPrediction.pdf', 'excerpt'],
    track: ['Plyometrics in track and field, 2026', 'Meta-analysis of randomised trials', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13599290/', 'abstract'],
    rst: ['Resisted sprint training meta-analysis', 'Better sprinting and jumping than regular training', 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12689304/', 'abstract'],
    chen: ['Chen et al. 2025, Orthop J Sports Med', 'Injury prevention: 16 trials, 7,459 people', 'https://doi.org/10.1177/23259671251331134', 'article'],
    fair: ['Bullock et al. 2025, Br J Sports Med', 'Prevention in female athletes: at least 10 minutes, twice a week', 'https://doi.org/10.1136/bjsports-2025-109910', 'accepted manuscript'],
    pavlova: ['Pavlova et al. 2023, Br J Sports Med', 'Loading for tendon pain: 110 studies', 'https://doi.org/10.1136/bjsports-2022-105754', 'abstract'],
    naunton: ['Naunton et al. 2020, Clin Rehabil', 'Exercise for rotator-cuff pain: uncertain benefit', 'https://doi.org/10.1177/0269215520934147', 'abstract'],
    nunes: ['Nunes et al. 2022, J Cachexia Sarcopenia Muscle', 'Protein and lean mass: 74 trials', 'https://doi.org/10.1002/jcsm.12922', 'abstract'],
    murphy: ['Murphy and Koehler, Scand J Med Sci Sports', 'Energy deficit and lean mass', 'https://pubmed.ncbi.nlm.nih.gov/34623696/', 'abstract'],
    iraki: ['Iraki et al. 2019, Sports', 'Off-season nutrition for natural bodybuilders', 'https://doi.org/10.3390/sports7070154', 'abstract'],
    mcewan: ['McEwan et al. 2016, Health Psychol Rev', 'Goal setting raises physical activity: 45 articles, 5,912 people, d = 0.55', 'https://doi.org/10.1080/17437199.2015.1104258', 'abstract'],
    graded: ['Behaviour change techniques in digital programmes', 'Goal setting and graded tasks may help', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8365685', 'abstract'],
  };

  R.RULES = [
    { id: 'sessions', title: 'Sessions this week', kind: 'practice', src: ['mcewan', 'graded', 'pelland'],
      text: 'Your target is one session more than your average of the last four weeks, and never more than your plan. Research supports goals and small steps; the exact step is a judgement. Weeks with two or more sessions build your run of weeks, so rest days never break it.' },
    { id: 'volume', title: 'Hard sets per muscle', kind: 'reported', src: ['pelland', 'acsm', 'acsmsum'],
      text: 'Sets count fully for the main muscle and half for muscles that assist. The aim is 10 a week. If you are below that, your target is two more than your four-week average, or 6 when you are new. You meet the weekly goal when four out of five muscles reach their target. Those steps are a judgement. Only sets with repetitions filled in count; warm-ups for the rotator cuff, stretches, jumps and cardio do not.' },
    { id: 'persession', title: 'Not too much at once', kind: 'research', src: ['persession'],
      text: 'Extra growth becomes hard to detect beyond about 11 sets for one muscle in one session. Beyond that, the app suggests splitting the work over two days.' },
    { id: 'aim', title: 'Your target for the next set', kind: 'practice', src: ['plotkin', 'chaves'],
      text: 'Fill the repetition range first, then add weight. Trials show that adding repetitions and adding weight both work. The weight steps are practical: 2.5 kg on a barbell, 1–2 kg on dumbbells, 2.5–5 kg on machines and cables. If a step would be more than 10% of the weight, you first go two repetitions past the range.' },
    { id: 'effort', title: 'How hard to push', kind: 'research', src: ['robinson', 'fau'],
      text: 'Growth improves when sets end closer to failure. For strength, distance from failure hardly matters, and the authors suggest stopping about 3–5 repetitions short.' },
    { id: 'heavy', title: 'Heavy days', kind: 'reported', src: ['acsm', 'acsmsum', 'pelland', 'persession'],
      text: 'A set is heavy when the weight is at least 80% of your best estimated maximum for that lift in the eight weeks before. The aim is two days a week with a heavy compound set, because strength improves with practising often.' },
    { id: 'e1rm', title: 'Estimated one-repetition maximum', kind: 'practice', src: ['mayhew', 'reynolds'],
      text: 'The Epley formula turns a set into an estimate of your best single. It only uses sets of 1–10 repetitions, where such formulas are most accurate. It reads low if you stop well before failure.' },
    { id: 'deload', title: 'Easier week', kind: 'practice', src: [],
      text: 'When your estimated maximum for an exercise drops two sessions in a row, the next target is 10% lighter. This is common coaching practice and not a tested rule.' },
    { id: 'power', title: 'Jumps, throws and sprints', kind: 'research', src: ['track', 'rst'],
      text: 'Plyometrics improve jumping and sprinting, and resisted sprints improve sprinting. Two days a week is a practical target.' },
    { id: 'prevention', title: 'Injury prevention work', kind: 'research', src: ['fair', 'chen'],
      text: 'Strength-based programmes cut injuries by about 30% in 16 trials. The minimum of 10 minutes, twice a week comes from research in female athletes. For the shoulder the results were unclear. The app counts days with a balance, hamstring, single-leg, side-plank or rotator-cuff exercise.' },
    { id: 'balance', title: 'Pull at least as much as you press', kind: 'practice', src: [],
      text: 'Compares sets for lats, upper back and rear delts with sets for chest and front delts. This is common coaching practice.' },
    { id: 'rehab', title: 'Coming back from pain', kind: 'research', src: ['pavlova', 'naunton'],
      text: 'Tendon pain improves more with higher loads and time to recover. For rotator-cuff pain the benefit of exercise is less certain. With this goal the app never offers an extra mile, and only suggests more weight if the last session felt fine that day and the next.' },
    { id: 'protein', title: 'Protein', kind: 'research', src: ['nunes', 'iraki'],
      text: 'The lean-mass benefit in adults under 65 appeared from 1.6 g per kg a day. If you eat less, the target rises by 15 g over your recent average until you get there. That step is a judgement.' },
    { id: 'deficit', title: 'Energy deficit', kind: 'research', src: ['murphy'],
      text: 'A deficit of about 500 kcal a day was enough to stop lean-mass gains, so the authors advise staying at or below it if you want to keep muscle.' },
    { id: 'gainrate', title: 'Weight targets', kind: 'research', src: ['iraki'],
      text: 'Gaining: up to 0.5% of body weight a week, from recommendations for bodybuilders. Losing: up to 1% a week, a common coaching limit. A faster target gets a more realistic date.' },
    { id: 'pace', title: 'Lift targets', kind: 'practice', src: [],
      text: 'Your own pace is a straight line through your estimated maximums of the last 12 weeks. The forecast assumes that pace continues, but progress slows as you get stronger, so read it as a best case.' },
    { id: 'extra', title: 'The extra mile', kind: 'practice', src: ['pelland', 'graded'],
      text: 'Offered only when every weekly target is met. It is never offered with the pain goal, after four training days in a row, when a muscle is already at 20 sets, when a lift is dropping, or when your deficit is above 1,000 kcal. In those cases rest is the better choice.' },
  ];
  R.ruleById = {};
  R.RULES.forEach((r) => { R.ruleById[r.id] = r; });
})(window.R);
