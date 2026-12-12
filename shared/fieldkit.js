/* ==========================================================================
   Photojournalism Field Trainer — shared field kit · version 2.1.0 (December 2026)
   Loaded by the hub (shared/fieldkit.js) and by every trainer (../shared/fieldkit.js),
   before the trainer's own script. It is a classic script, not an ES module, so window.PJT
   exists before each trainer's block-scoped main script runs and calls its hooks.

   Modules (sections below):
     Util · Catalog · Settings · SaveManager (IndexedDB) · Ledger · ScoringEngine
     CompositionAnalyzer (geo) · CoverageAnalyzer · Notebook · CaptionChecker
     AssignmentManager · Drills · SkillTracker · Exporter · UI (Gallery, StartPanel, Hud)
     Trainer integration · Hub integration

   Every call from a trainer into this file is wrapped in try/catch on the trainer side,
   so a failure here can't stop the 3D trainer.
   ========================================================================== */
(function () {
'use strict';
if (window.PJT) return;
const PJT = window.PJT = { version: '2.1.0' };

/* ---------------------------------- Util ---------------------------------- */
const U = {
  clamp: (v, a, b) => v < a ? a : v > b ? b : v,
  esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  uid: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
  fmtSS: t => !t ? '—' : t >= 0.3 ? (Math.round(t * 10) / 10) + '"' : '1/' + Math.round(1 / t),
  fmtAv: a => a ? 'f/' + (a < 10 ? (+a).toFixed(1) : Math.round(a)) : '—',
  mmss: s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); },
  mean: a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0,
  r1: v => Math.round(v * 10) / 10,
  r2: v => Math.round(v * 100) / 100,
  cap: s => s ? s[0].toUpperCase() + s.slice(1) : s,
  date: d => new Date(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
  dateShort: d => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
  ls: {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } },
  },
  h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; },
  // Generic person descriptions ("an audience member", "a coach") are not names.
  isName: s => !!s && s !== '—' && !/^(a|an|the|someone|somebody)\b/i.test(s),
};
PJT.util = U;

/* --------------------------------- Catalog -------------------------------- */
// Same order and copy as the hub cards. `fence` marks venues that have a net or fence to shoot through.
const TRAINERS = [
  ['football', 'Football', 'Sports', 'Friday night lights: sideline moves, plays, touchdowns.', 'Night lights · sideline etiquette'],
  ['soccer', 'Soccer', 'Sports', 'Continuous flow, shots, keeper saves, celebrations.', 'Anticipation · long glass', 1],
  ['baseball', 'Baseball', 'Sports', 'Pitches, plays at the plate, double plays, homers.', 'Shooting through fences', 1],
  ['track', 'Track & field', 'Sports', 'Sprints, hurdles, relays, jumps, vault and throws at once.', 'Choosing where to be'],
  ['cross-country', 'Cross country', 'Sports', 'Rolling 5K course, packs, hills and the finish chute.', 'Moving with the race'],
  ['golf', 'Golf', 'Sports', 'Tee, fairway and green without breaking golf’s rules.', 'Silence · line of play'],
  ['tennis', 'Tennis', 'Sports', 'Serves, rallies and reactions courtside.', 'Timing · fence melt', 1],
  ['volleyball', 'Volleyball', 'Sports', 'Kills, blocks, digs and huddles in the gym.', 'Gym light · flicker', 1],
  ['basketball', 'Basketball', 'Sports', 'Drives, dunks, threes and the bench.', 'Baseline positioning', 1],
  ['wrestling', 'Wrestling', 'Sports', 'Takedowns, near-falls, pins and the hand raise.', 'Mat-side angles'],
  ['water-polo', 'Water polo', 'Sports', 'Shots, saves and spray from the pool deck.', 'Lens fog · glare', 1],
  ['swim', 'Swimming', 'Sports', 'Starts, every stroke, relay exchanges, the touch.', 'Silence at the start'],
  ['diving', 'Diving', 'Sports', 'Hurdle, tuck, twist, rip entry and the scores.', 'Split-second peaks'],
  ['bowling', 'Bowling', 'Sports', 'Six lanes, real scoring, strikes and leaves.', 'Approach etiquette'],
  ['cheer', 'Cheer competition', 'Sports', 'Tumbling, stunts, basket tosses and pyramids.', 'No flash, ever'],
  ['science', 'Science lab day', 'School life', 'Flame tests, rockets, dry ice and a teacher demo.', 'Goggles · opt-outs'],
  ['shop', 'Shop & art class', 'School life', 'Welding, sparks, sawdust, pottery and painting.', 'Safety zones · detail'],
  ['cafeteria', 'Cafeteria lunch', 'School life', 'Small, real moments at every table.', 'Being invisible'],
  ['student-council', 'Student Council', 'School life', 'A meeting with several things happening at once.', 'Layering · embargo'],
  ['pep-rally', 'Pep rally', 'School life', 'Banner run-through, yell-off, tug-of-war, confetti.', 'Turn around: the crowd'],
  ['theater', 'Theater rehearsal', 'School life', 'A musical’s final dress under stage light.', 'Dim light · silent shutter'],
  ['homecoming-dance', 'Homecoming dance', 'School life', 'DJ lights, slow song, the court in the spotlight.', 'Colored light · consent'],
  ['graduation', 'Graduation', 'School life', 'Stadium, coliseum or amphitheater: 40 names, the handshake, the cap toss.', 'Fixed press positions'],
  ['school-board', 'School board meeting', 'News', 'Public comment, signs, an outburst and a split vote.', 'Media area · restraint'],
  ['walkout', 'Student walkout', 'News', 'Rally, march, counter-protest and an emotional moment.', 'Safety · anonymity'],
].map(([id, name, group, blurb, skill, fence]) => ({ id, name, group, blurb, skill, fence: !!fence }));
const TBYID = Object.fromEntries(TRAINERS.map(t => [t.id, t]));

const LENS_LIST = [
  ['1535', 'RF 15-35mm F2.8'], ['2470', 'RF 24-70mm F2.8'], ['70200', 'RF 70-200mm F2.8'], ['100500', 'RF 100-500mm F4.5-7.1'],
  ['400', 'EF 400mm f/2.8'], ['85', 'RF 85mm F1.2'], ['50', 'RF 50mm F1.8'],
];

// WARMED-TI coverage checklist. Instructors can require any subset.
const COVER = {
  W: { n: 'Wide', d: 'An establishing frame that shows the place and the scale of the event.', tip: 'Go wide (35mm or less) or get high, and show the whole scene with people in it.' },
  A: { n: 'Action', d: 'The activity at its peak: the play, the performance, the experiment, the vote.', tip: 'Pre-focus where the action will peak, and fire as it happens rather than after.' },
  R: { n: 'Reaction', d: 'People responding to what just happened.', tip: 'After the big moment, turn to the bench, the crowd or the room.' },
  M: { n: 'Medium', d: 'One or two people, about waist-up to full figure, doing something.', tip: 'Frame a person from about the waist up while they work, play or talk.' },
  E: { n: 'Emotion', d: 'A face that shows how someone feels.', tip: 'Stay with one person through the moment: emotion often arrives a few seconds late.' },
  D: { n: 'Detail', d: 'A close-up of hands, equipment, signs or objects that carries part of the story.', tip: 'Move in tight on hands, tools, signs or gear until they fill the frame.' },
  T: { n: 'Tight', d: 'A face, or head and shoulders, filling the frame.', tip: 'Use the long lens and fill the frame with one face, eyes sharp.' },
  I: { n: 'Interaction', d: 'Two or more people engaging with each other, both readable.', tip: 'Find two people talking, helping or reacting together, and get both faces.' },
};
const COVER_KEYS = Object.keys(COVER);

// Hand-written assignment briefs for the three representative trainers. Others get a brief built
// from their own start screen, so every fact in a notebook comes from what the game shows.
const BRIEFS = {
  football: {
    slug: 'Hawks vs. Eagles',
    brief: 'Cover tonight’s varsity game for the sports section and the web gallery. The editor wants the game’s story, not just plays: who made the difference, how the sideline and the stands reacted, and one frame that says “Friday night.”',
    desk: ['Event: Ridgeview Hawks vs. the Eagles, varsity football, home game.', 'Venue: Ridgeview High School stadium (“Home of the Ridgeview Hawks”).', 'Media rules: stay behind the dashed limit line, out of the team areas, and off the field during live plays.'],
    where: ['stadium', 'ridgeview', 'field'], when: 'Friday night',
  },
  cafeteria: {
    slug: 'Fourth period lunch',
    brief: 'The features editor wants a photo story on what lunch is really like. Nothing big will happen, and that is the assignment: find the small, real moments at each table without changing them.',
    desk: ['Event: fourth-period lunch, Ridgeview High School cafeteria.', 'Approach: candid. If a table starts mugging for the camera, back off and wait.', 'Story angle: lunch as the one unstructured half hour of the school day.'],
    where: ['cafeteria', 'lunch', 'ridgeview'], when: 'fourth period',
  },
  'school-board': {
    slug: 'Board votes on staffing cuts',
    brief: 'News assignment for tonight’s web story and tomorrow’s front page. The board takes up item 7, proposed staffing cuts. Show the public comment, the decision and its consequences fairly, from the media area, and respect the room’s restrictions.',
    desk: ['Event: Ridgeview Unified School District Board of Education, regular meeting, Tuesday 7 p.m.', 'Agenda: item 7, proposed staffing cuts including reading specialists. Public comment is limited to three minutes per speaker.', 'Venue: district boardroom. Media work from the media area along the side wall and the back of the room.'],
    where: ['boardroom', 'board', 'district', 'meeting'], when: 'Tuesday',
  },
};
function briefFor(id) {
  if (BRIEFS[id]) return BRIEFS[id];
  const t = TBYID[id] || { name: id };
  const h1 = document.querySelector('#start h1');
  const lead = document.querySelector('#start .lead');
  const leadTxt = lead ? lead.textContent.replace(/\s*The camera works like a Canon EOS R6[^.]*\.\s*/, ' ').trim() : '';
  const first = (leadTxt.match(/[^.!?]+[.!?]/g) || []).slice(0, 2).join(' ').trim();
  return {
    slug: t.name,
    brief: `Cover ${t.name.toLowerCase()} for the school paper: a complete photo story with variety, not one strong frame.`,
    desk: [`Event: ${h1 ? h1.textContent.trim() : t.name}.`].concat(first ? ['From the assignment desk: ' + first] : []),
    where: (t.name.toLowerCase().match(/[a-z]{4,}/g) || []).slice(0, 3), when: '',
  };
}

/* --------------------------------- Settings -------------------------------- */
const DIFF = {
  beginner: { n: 'Beginner', feedback: 'instant', teleport: true, hints: true, limit: 0, d: 'Scores and the top fix appear right after each frame. Map jumps and event hints stay on.' },
  intermediate: { n: 'Intermediate', feedback: 'review', teleport: true, hints: true, limit: 0, d: 'No score after each frame: review your photos (P) to see feedback.' },
  advanced: { n: 'Advanced', feedback: 'submit', teleport: false, hints: false, limit: 20, d: 'Real pace: no event forecasts, no map jumps, and feedback only after you submit the assignment.' },
};
const MODES = {
  free: { n: 'Free practice', d: 'Explore, change gear and experiment. Every frame is scored; nothing is graded.' },
  guided: { n: 'Guided drills', d: 'One skill at a time. Each drill explains the technique and checks your frames until you get it.' },
  assignment: { n: 'Assignment', d: 'A professional brief: shoot, select, caption and submit a set that covers the story.' },
};
const DEFAULT_CFG = {
  mode: 'free', difficulty: 'intermediate', lock: false,
  feedback: 'auto', teleport: 'auto', hints: 'auto', limit: -1,
  required: COVER_KEYS.slice(), beats: 2, submit: 8, lenses: [],
  wTech: 50, wJour: 50, wCap: 15, ethicsFail: true, pass: 70,
};
const Settings = {
  KEY: 'pjt.cfg', STUDENT: 'pjt.student',
  all() { return U.ls.get(this.KEY, { defaults: {}, byTrainer: {} }); },
  save(all) { return U.ls.set(this.KEY, all); },
  cfgFor(id) { const a = this.all(); return Object.assign({}, DEFAULT_CFG, a.defaults || {}, (a.byTrainer || {})[id] || {}); },
  // Resolve the "auto" values from the difficulty.
  eff(cfg, difficulty) {
    const D = DIFF[difficulty] || DIFF.intermediate;
    return Object.assign({}, cfg, {
      difficulty,
      feedback: cfg.feedback === 'auto' ? D.feedback : cfg.feedback,
      teleport: cfg.teleport === 'auto' ? D.teleport : cfg.teleport === 'on',
      hints: cfg.hints === 'auto' ? D.hints : cfg.hints === 'on',
      limit: cfg.limit < 0 ? D.limit : cfg.limit,
    });
  },
  student() { return U.ls.get(this.STUDENT, { name: '' }); },
  setStudent(s) { U.ls.set(this.STUDENT, Object.assign(this.student(), s)); },
};
PJT.settings = Settings;

/* ------------------------------ SaveManager ------------------------------- */
// IndexedDB: 'photos' (one record per frame, JPEG blobs included) and 'sessions'.
// Falls back to memory if the browser refuses storage; the UI says so.
const DB = {
  db: null, ok: false, mem: { photos: new Map(), sessions: new Map() },
  open() {
    if (this._p) return this._p;
    this._p = new Promise(res => {
      try {
        const r = indexedDB.open('pjt-fieldkit', 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          const p = d.createObjectStore('photos', { keyPath: 'id' }); p.createIndex('trainer', 'trainer'); p.createIndex('session', 'session');
          const s = d.createObjectStore('sessions', { keyPath: 'id' }); s.createIndex('trainer', 'trainer');
        };
        r.onsuccess = () => { this.db = r.result; this.ok = true; res(true); };
        r.onerror = () => res(false);
        r.onblocked = () => res(false);
        setTimeout(() => res(this.ok), 4000);
      } catch (e) { res(false); }
    });
    return this._p;
  },
  _req(store, mode, fn) {
    return new Promise((res, rej) => {
      try {
        const tx = this.db.transaction(store, mode), st = tx.objectStore(store), r = fn(st);
        tx.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
        tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
      } catch (e) { rej(e); }
    });
  },
  async put(store, obj) {
    if (!this.ok) { this.mem[store].set(obj.id, obj); return; }
    try { await this._req(store, 'readwrite', st => st.put(obj)); }
    catch (e) { console.warn('PJT db put', e); this.mem[store].set(obj.id, obj); }
  },
  async get(store, id) {
    if (!this.ok) return this.mem[store].get(id);
    try { return await this._req(store, 'readonly', st => st.get(id)); } catch (e) { return this.mem[store].get(id); }
  },
  async all(store, index, key) {
    const memAll = [...this.mem[store].values()].filter(o => !index || o[index] === key);
    if (!this.ok) return memAll;
    try {
      const r = await this._req(store, 'readonly', st => index ? st.index(index).getAll(key) : st.getAll());
      return (r || []).concat(memAll);
    } catch (e) { return memAll; }
  },
  async del(store, id) {
    this.mem[store].delete(id);
    if (!this.ok) return;
    try { await this._req(store, 'readwrite', st => st.delete(id)); } catch (e) { console.warn('PJT db del', e); }
  },
  async clear() {
    this.mem.photos.clear(); this.mem.sessions.clear();
    if (!this.ok) return;
    for (const s of ['photos', 'sessions']) { try { await this._req(s, 'readwrite', st => st.clear()); } catch (e) { /* ignore */ } }
  },
  async estimate() { try { return await navigator.storage.estimate(); } catch (e) { return null; } },
};
PJT.db = DB;


/* --------------------------------- Ledger --------------------------------- */
// Each trainer's analyze() adds every score change here with its category (see the
// __c(...) wrappers the build tool put around each deduction). The sum per category
// is what the scoring engine splits into technical and journalistic scores.
const Ledger = {
  e: [],
  reset() { this.e = []; },
  add(k, v) { if (typeof v === 'number' && isFinite(v) && v !== 0) this.e.push([k, v]); },
  sum() { return this.e.reduce((a, b) => a + b[1], 0); },
};
PJT.led0 = () => Ledger.reset();
PJT.led = (k, v) => Ledger.add(k, v);
PJT.ledSum = () => Ledger.sum();
// Scene hooks (SCEN.tag / SCEN.post) return a total; record the part not already itemized.
PJT.agg = (k, mark, v) => { const r = (+v || 0) - (Ledger.sum() - mark); if (Math.abs(r) > 1e-9) Ledger.add(k, r); };

const TECH = ['exposure', 'focus', 'motion', 'shake', 'pan', 'flicker', 'noise', 'optics', 'framing', 'position', 'light', 'wb', 'comp'];
const JOUR = ['clarity', 'face', 'moment', 'story'];
const ETH = ['privacy', 'rules', 'safety', 'authenticity'];
const CAT_NAME = {
  exposure: 'Exposure', focus: 'Focus', motion: 'Motion blur', shake: 'Camera shake', pan: 'Panning', flicker: 'Flicker banding',
  noise: 'Noise (ISO)', optics: 'Shooting through glass, nets, fog', framing: 'Framing', position: 'Camera position', light: 'Light on the subject',
  wb: 'White balance', comp: 'Composition', clarity: 'Visual clarity', face: 'Faces', moment: 'Decisive moment', story: 'Storytelling',
  privacy: 'Privacy and consent', rules: 'Venue rules', safety: 'Safety', authenticity: 'Authenticity', other: 'Other',
};
const groupOf = k => TECH.includes(k) ? 'tech' : JOUR.includes(k) ? 'jour' : ETH.includes(k) ? 'ethics' : 'other';

/* ------------------------ Freeze-the-action advice ------------------------- */
// From the measured subject blur (px) during exposure T, the shutter speed that would hold it
// under ~1.2 px, and what that costs in light.
const SS_STEPS = [8000, 6400, 5000, 4000, 3200, 2500, 2000, 1600, 1250, 1000, 800, 640, 500, 400, 320, 250, 200, 160, 125, 100, 80, 60, 50, 40, 30, 25, 20, 15, 13, 10, 8, 6, 5, 4].map(d => 1 / d);
const ISO_STEPS = [100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800, 16000, 20000, 25600, 32000, 40000, 51200, 64000, 80000, 102400];
function freezeTip(T, mb, job) {
  if (!(mb > 0) || !(T > 0)) return '';
  const need = T * 1.2 / mb;
  let s = SS_STEPS[0];
  for (const v of SS_STEPS) if (v <= need * 1.0001) s = v;
  const stops = Math.log2(T / s);
  if (stops < 0.15) return '';
  const e = (job && job.e) || {};
  let tip = ` To freeze it, use about ${U.fmtSS(s)} or faster (${stops.toFixed(1)} stops less light).`;
  const iso = (e.iso || 100) * Math.pow(2, stops);
  const isoR = ISO_STEPS.find(v => v >= iso * 0.97) || 102400;
  const roomAv = e.amin && e.av ? 2 * Math.log2(e.av / e.amin) : 0;
  if (roomAv > 0.3) tip += ` Open up toward ${U.fmtAv(e.amin)} first, then let ISO make up the rest.`;
  else if (isoR <= 12800) tip += ` ${job && !job.iso0 ? 'Auto ISO will take' : 'Raise ISO to'} about ${isoR} to keep the exposure.`;
  else tip += ` That needs about ISO ${isoR}: very noisy. A slightly slower shutter, timed at the peak when motion pauses, may be the better trade.`;
  return tip;
}
PJT.freezeTip = (T, mb, job) => { try { return freezeTip(T, mb, job); } catch (e) { return ''; } };

/* -------------------------- CompositionAnalyzer --------------------------- */
// Reads the trainer's 3D state at mid-exposure (projected subject, other people, headings)
// and returns plain numbers: where the subject sits, how big, who faces whom, what is behind.
function cocPx(focal, av, fd, d, pxmm) {
  const f = focal * 0.001, A = f / av, s = Math.max(fd, f * 1.05);
  return Math.abs(A * f * (d - s) / (d * (s - f)) * 1000 * pxmm);
}
const Geo = {
  compute({ S, cands, cam, W, H, job, fd, fv, nm }) {
    const vis = F => { try { return !!fv(F, cam); } catch (e) { return false; } };
    const name = F => { try { return nm(F) || ''; } catch (e) { return ''; } };
    const list = (cands || []).map(c => ({
      c, F: c.F, x: c.n.x, y: c.n.y, h: c.hPx / H, face: vis(c.F), d: c.d, name: name(c.F), kind: c.F.kind || '',
      hx: c.nh.x, hy: c.nh.y, fy: c.nf.y, opt: !!c.F.optout, wx: c.F.x, wz: c.F.z, hd: c.F.h,
    })).filter(p => isFinite(p.x) && isFinite(p.h) && p.h > 0.01);
    const inF = p => Math.abs(p.x) < 1 && p.y > -1.1 && p.hy > -1;
    const prom = list.filter(p => p.h > 0.12 && inF(p)).sort((a, b) => b.h - a.h);
    const sub = S ? list.find(p => p.F === S.F) || null : null;
    // Lead room: is the subject near an edge and facing out of the frame?
    let lead = null;
    if (sub && isFinite(sub.hd) && sub.c.c && sub.c.c.clone) {
      const a = sub.c.c.clone(), b = a.clone();
      b.x += Math.sin(sub.hd) * 0.8; b.z += Math.cos(sub.hd) * 0.8;
      a.project(cam); b.project(cam);
      const dx = b.x - a.x;
      if (Math.abs(dx) > 0.03) {
        const toward = Math.sign(dx);
        if (Math.abs(sub.x) > 0.4 && Math.sign(sub.x) === toward) lead = 'out';
        else if (Math.abs(sub.x) > 0.25 && Math.sign(sub.x) === -toward) lead = 'into';
      }
    }
    // Interaction: two prominent people within 2.4 m, one facing the other, at least one face readable.
    let inter = null;
    const facesTo = (p, q) => { const dx = q.wx - p.wx, dz = q.wz - p.wz, l = Math.hypot(dx, dz) || 1; return (Math.sin(p.hd) * dx + Math.cos(p.hd) * dz) / l > 0.5; };
    const P = prom.filter(p => p.h > 0.22).slice(0, 10);
    for (let i = 0; i < P.length && !inter; i++) for (let j = i + 1; j < P.length && !inter; j++) {
      const A = P[i], B = P[j];
      if (Math.hypot(A.wx - B.wx, A.wz - B.wz) > 2.4) continue;
      if ((facesTo(A, B) || facesTo(B, A)) && (A.face || B.face)) inter = [A.name || 'one person', B.name || 'another'];
    }
    // Layering: two readable people at clearly different depths.
    let layered = false;
    for (let i = 0; i < P.length && !layered; i++) for (let j = 0; j < P.length && !layered; j++) {
      if (i !== j && P[j].d / P[i].d > 1.8 && P[i].h > 0.15 && P[j].h > 0.15 && (P[i].face || P[j].face)) layered = true;
    }
    // Background blur: how soft are the people behind the subject at this aperture and focus?
    let bg = null;
    const pxmm = W / (job.vert ? 24 : 36);
    if (sub && job.e && job.e.av && fd) {
      const behind = list.filter(p => p !== sub && p.d > sub.d * 1.3 && inF(p));
      if (behind.length) {
        const dm = behind.map(p => p.d).sort((a, b) => a - b)[Math.floor(behind.length / 2)];
        bg = { d: U.r1(dm), px: U.r1(cocPx(job.focal, job.e.av, fd, dm, pxmm)), n: behind.length };
      }
    }
    const box = p => ({ x: U.r2(p.hx), top: U.r2(p.hy), bot: U.r2(p.fy), face: p.face, s: p === sub, name: p.name });
    return {
      n: list.length, people: prom.length, faces: prom.filter(p => p.face).length,
      subj: sub ? { name: sub.name, kind: sub.kind, x: U.r2(sub.x), y: U.r2(sub.y), h: U.r2(sub.h), face: sub.face, d: U.r1(sub.d), opt: sub.opt, headIn: Math.abs(sub.hx) < 1 && Math.abs(sub.hy) < 1 } : null,
      boxes: prom.slice(0, 8).map(box).concat(sub && !prom.includes(sub) ? [box(sub)] : []),
      inter, layered, lead, bg, fd: fd ? U.r1(fd) : null,
    };
  },
};
PJT.geoSafe = o => { try { return Geo.compute(o); } catch (e) { console.warn('PJT geo', e); return null; } };

/* ----------------------------- ScoringEngine ------------------------------ */
const Scoring = {
  // White balance error in mired, from the scene's colour temperature and the camera setting.
  wb(job) {
    const L = job.LI || {}, w = job.wb || {};
    if (!L.K || !w.k || job.style === 'MONO') return { pen: 0, mired: 0, dir: '' };
    const d = 1e6 / L.K - 1e6 / w.k; // > 0: warm (orange) cast, < 0: cool (blue)
    const g = w.g || [1, 1, 1], green = g[1] / ((g[0] + g[2]) / 2) - 1;
    const a = Math.abs(d), dir = d > 0 ? 'warm (orange)' : 'cool (blue)';
    let pen = a < 20 ? 0 : a < 50 ? 3 : a < 100 ? 8 : 15, text = '';
    const fix = `Set Kelvin to about ${Math.round(L.K / 100) * 100} K, or take a custom white balance off something neutral.`;
    if (pen) text = `White balance: ${a < 50 ? 'slight ' : a < 100 ? '' : 'strong '}${dir} cast, about ${Math.round(a)} mired (scene ≈ ${Math.round(L.K / 100) * 100} K, camera set to ${Math.round(w.k / 100) * 100} K). ${fix}`;
    if (green > 0.04) { pen += 5; text += (text ? ' ' : '') + `The lights add a green tint (${Math.round(green * 100)}%): the Fluorescent preset or a custom white balance removes it.`; }
    if (!pen) text = `White balance close to neutral (${Math.round(a)} mired off the ${Math.round(L.K / 100) * 100} K scene).`;
    return { pen, mired: Math.round(d), dir: pen ? dir : '', text };
  },
  // Turn the ledger, the scene geometry and the camera data into technical and journalistic scores.
  score(an, job, cfg, labels) {
    const cats = {};
    for (const [k, v] of Ledger.e) cats[k] = (cats[k] || 0) + v;
    const g = an.geo || null, notes = an.notes || [], tags = an.tags || [], extra = [];
    const wb = this.wb(job);
    if (wb.pen) { cats.wb = -wb.pen; extra.push([0, wb.text, 'wb']); } else if (wb.text) extra.push([1, wb.text, 'wb']);
    const subj = g && g.subj;
    if (subj && g.lead === 'out' && subj.h > 0.3 && !tags.includes('wide')) {
      cats.comp = (cats.comp || 0) - 5;
      extra.push([0, `${U.cap(subj.name || 'Your subject')} faces out of the frame. Put the space on the side they face or move toward, so the eye follows them in.`, 'comp']);
    } else if (subj && g.lead === 'into') extra.push([1, 'Off-center, with room on the side your subject faces.', 'comp']);
    let T = 100;
    for (const k of TECH) if (cats[k]) T += cats[k];
    T = U.clamp(T, 0, 100);
    // Journalistic: earned from evidence, not assumed.
    const hasSub = subj ? true : U.isName(an.subject) || (an.subject && an.subject !== '—');
    let J = hasSub ? 45 : 10;
    if (subj && subj.face) J += 8;
    const mom = cats.moment || 0;
    J += mom > 0 ? Math.min(22, mom * 1.8) : mom;
    const beats = tags.filter(t => !['wide', 'low', 'high', 'crowd', 'fence', 'net'].includes(t));
    J += Math.min(18, beats.length * 6);
    if (g && (g.people >= 3 || tags.includes('wide'))) J += 5;
    const trainerLayer = notes.some(n => /Layered frame/.test(n[1]));
    if (g && g.layered && !trainerLayer) { J += 5; extra.push([1, 'Layered: people at two depths, both readable.', 'story']); }
    if (g && g.inter) { J += 8; extra.push([1, `Interaction: ${g.inter[0]} and ${g.inter[1]} are engaged with each other.`, 'story']); }
    J += (cats.story || 0) * 1.2 + (cats.clarity || 0) + (cats.face || 0);
    for (const k of ETH) J += cats[k] || 0;
    J = U.clamp(J, 0, 100);
    const wT = +cfg.wTech || 0, wJ = +cfg.wJour || 0;
    let overall = Math.round((wT * T + wJ * J) / Math.max(1, wT + wJ));
    const flags = notes.filter(n => !n[0] && ETH.includes(n[2])).map(n => n[1]);
    if (flags.length) overall = Math.min(overall, 50);
    const scale = Coverage.scale(g, job, tags);
    const types = Coverage.types({ tags, cats, geo: g, job, scale, labels });
    const rc = {};
    for (const k in cats) rc[k] = Math.round(cats[k] * 10) / 10;
    return { v: 1, T: Math.round(T), J: Math.round(J), overall, cats: rc, extra, scale, types, flags, wb: { mired: wb.mired, dir: wb.dir } };
  },
};
PJT.scoring = Scoring;

/* ---------------------------- CoverageAnalyzer ---------------------------- */
// Shot scale from how tall the main subject would be in the frame (full person height / frame height).
function tagType(id, label) {
  const s = id + ' ' + (label || '');
  if (id === 'wide' || /Scene-setter|Full stage/i.test(label || '')) return 'W';
  if (/^(low|high|fence|net|crowd)$/.test(id)) return null;
  if (/emotion|tears|overcome|exhaustion or joy|frustration|fist pump|Hugs/i.test(s)) return 'E';
  if (/reaction|react|celebrat|cheering|cracking up|wonder|surprise|going wild|huddle/i.test(s)) return 'R';
  if (/detail|tassel|scores up|Ball rolling|Brush on canvas|Shavings/i.test(s)) return 'D';
  if (/portrait|face fills|listening hard|concentration|focused|Eyes on the work|Reading the green/i.test(s)) return 'T';
  if (/Heads together|handshake|Two-character|Slow dance|handoff|exchange|Speaker and board|Layered|card game|Teammates|Singing to|with a player|with the crowd|between|comforted|Coach with/i.test(s)) return 'I';
  if (/^(coach|teacher|advisor|director|dj|speaker)$/.test(id)) return 'M';
  return 'A';
}
const Coverage = {
  tagType,
  scale(g, job, tags) {
    const s = g && g.subj;
    if (!s) return tags && tags.includes('wide') ? 'wide' : 'none';
    if (s.h < 0.35) return 'wide';
    if (s.h < 1.0) return 'full';
    if (s.h < 2.2) return 'medium';
    if (s.h < 6 && s.headIn) return 'tight';
    return 'detail';
  },
  types({ tags, cats, geo, job, scale, labels }) {
    const out = new Set(), lab = labels || {};
    for (const t of tags || []) { const ty = tagType(t, lab[t]); if (ty) out.add(ty); }
    const s = geo && geo.subj;
    if (scale === 'wide' && geo && geo.people >= 3) out.add('W');
    if (job && job.focal <= 28 && geo && geo.people >= 5) out.add('W');
    if (scale === 'medium' && s && s.face) out.add('M');
    if (scale === 'full' && s && s.face && !(tags || []).includes('wide')) out.add('M');
    if (scale === 'tight' && s && s.face) out.add('T');
    if (scale === 'detail') out.add('D');
    if (geo && geo.inter) out.add('I');
    if ((cats.moment || 0) > 0) out.add('A');
    return [...out];
  },
  // Each selected frame can fill one requirement (bipartite matching), so six near-identical
  // action frames fill one slot, not six.
  match(required, photos) {
    const ownerOf = {}, adj = photos.map(p => (p.pjt.types || []).filter(t => required.includes(t)));
    const tryAssign = (i, seen) => {
      for (const t of adj[i]) {
        if (seen.has(t)) continue; seen.add(t);
        if (ownerOf[t] == null || tryAssign(ownerOf[t], seen)) { ownerOf[t] = i; return true; }
      }
      return false;
    };
    photos.forEach((_, i) => tryAssign(i, new Set()));
    const res = {};
    for (const t of required) res[t] = ownerOf[t] != null ? photos[ownerOf[t]].id : null;
    return res;
  },
  duplicates(photos) {
    const dup = new Set(), sorted = photos.slice().sort((a, b) => a.simT - b.simT);
    for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i], b = sorted[j];
      if (b.simT - a.simT > 2.5) break;
      const sa = a.an.subject, sb = b.an.subject;
      const near = a.pose && b.pose ? Math.hypot(a.pose.x - b.pose.x, a.pose.z - b.pose.z) < 2 : true;
      const fr = Math.max(a.cam.focal, b.cam.focal) / Math.max(1, Math.min(a.cam.focal, b.cam.focal));
      if (sa && sa === sb && near && fr < 1.25 && !dup.has(a.id)) dup.add(b.id);
    }
    return dup;
  },
  variety(photos) {
    const pos = [];
    for (const p of photos) { if (!p.pose) continue; if (!pos.some(q => Math.hypot(q.x - p.pose.x, q.z - p.pose.z) < 4)) pos.push(p.pose); }
    const bins = new Set(photos.map(p => p.cam.focal <= 35 ? 'wide' : p.cam.focal <= 85 ? 'normal' : 'long'));
    return { positions: pos.length, focalBins: bins.size, score: 0.5 * Math.min(1, pos.length / 3) + 0.5 * Math.min(1, bins.size / 3) };
  },
};
PJT.coverage = Coverage;


/* -------------------------------- Notebook -------------------------------- */
// Facts the photographer actually gathered: the assignment desk's brief, what was announced
// or said on scene, what the scoreboard or agenda showed, and who was identified in frame.
// Students can add their own reporting, but only with a named source.
const NB_KIND = { desk: 'Assignment desk', heard: 'Heard on scene', board: 'Scoreboard / agenda', seen: 'Identified in frame', warn: 'Field-rule warning', student: 'Your reporting' };
const UI_TOASTS = /^(Moved\.|Ladder|Self-timer|Mounting|Body \d|Lens switch|Monopod|Prime lens|Switch the lens|Nothing to climb|Get down|Walk back|Not enough room|Can’t stand|Map jumps|That lens|Click the view|Changing lens|(M|Tv|Av|P)\s+(1\/|\d))/;
const Notebook = {
  add(sess, kind, text, src, t) {
    if (!sess || !text) return null;
    text = String(text).trim();
    const nb = sess.notebook || (sess.notebook = []);
    const now = t != null ? t : Trainer.simT();
    if (kind !== 'student' && nb.some(e => e.k === kind && e.x === text && Math.abs(e.t - now) < 30)) return null;
    const e = { id: U.uid(), t: now, w: new Date().toISOString(), k: kind, x: text, s: src || NB_KIND[kind] };
    nb.push(e);
    if (nb.length > 400) nb.splice(0, nb.length - 400);
    return e;
  },
  classify(msg) {
    if (UI_TOASTS.test(msg)) return null;
    if (/^(You’re|You were|You’ve|Inside the restricted|Flattened)/.test(msg)) return 'warn';
    return 'heard';
  },
  corpus(sess, brief) {
    const parts = (sess.notebook || []).filter(e => e.k !== 'warn').map(e => e.x);
    if (brief) parts.push(brief.brief, ...(brief.desk || []));
    return parts.join(' \n ').toLowerCase();
  },
};
// Normalize a HUD line so countdowns don't make every second a new fact.
const normHud = s => String(s || '').replace(/·?\s*next:[^·]*/gi, '').replace(/\b\d{1,2}:\d{2}\b/g, '').replace(/\bin \d+ s\b/g, '').replace(/\s+/g, ' ').trim();

/* ------------------------------ CaptionChecker ----------------------------- */
// A transparent checklist, not a grade from a language model: who, what, where, when, context,
// and whether every name and number can be traced to the notebook.
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan\\.|Feb\\.|Aug\\.|Sept?\\.|Oct\\.|Nov\\.|Dec\\.';
const DAYS = 'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday';
const WHEN_RE = new RegExp(`\\b(${DAYS}|${MONTHS}|today|tonight|this (morning|afternoon|evening)|yesterday|\\d{1,2}(:\\d{2})?\\s?(a\\.m\\.|p\\.m\\.|am|pm)|(first|second|third|fourth) (quarter|half|period|inning)|halftime|overtime|during (the|a|lunch|fourth|public))\\b`, 'i');
const VAGUE_RE = /\b(someone|somebody|some people|a guy|stuff|things|a lot of|really|very|pictured|this (photo|picture|image)|shown here|above)\b/i;
const STOP_CAPS = new RegExp(`^(The|A|An|At|In|On|During|After|Before|From|With|His|Her|Their|Its|This|That|When|While|As|Students?|Members?|${DAYS}|${MONTHS})$`);
const Captions = {
  check(text, photo, sess, brief) {
    const t = String(text || '').trim(), res = { score: 0, items: [], unverified: [], words: 0 };
    if (!t) { res.items.push([0, 'No caption yet.']); return res; }
    const words = t.split(/\s+/).filter(Boolean); res.words = words.length;
    const sentences = t.split(/(?:[.!?])\s+(?=[A-Z“"])/).filter(s => s.trim());
    const first = sentences[0] || t;
    const corpus = Notebook.corpus(sess, brief);
    const subj = photo.an.subject || '', named = U.isName(subj);
    const lower = t.toLowerCase();
    const optout = photo.an.geo && photo.an.geo.subj && photo.an.geo.subj.opt;
    // WHO
    let who = false;
    if (named) {
      const num = (subj.match(/#\s?(\d+)/) || [])[1];
      const nameParts = subj.replace(/#\s?\d+/, '').replace(/,.*/, '').split(/\s+/).filter(w => w.length > 2 && /^[A-Z]/.test(w));
      who = lower.includes(subj.toLowerCase()) || (num && new RegExp(`(#|No\\.\\s?|number\\s)${num}\\b`, 'i').test(t)) || (nameParts.length && nameParts.some(w => lower.includes(w.toLowerCase())));
      res.items.push([who ? 1 : 0, who ? 'Who: the main subject is identified.' : `Who: identify the main subject. Your notebook has them as “${subj}”.`]);
    } else {
      who = /\b[A-Z][a-z]+ [A-Z][a-z]+\b/.test(t) || /\b(students?|players?|members?|fans?|parents?|teachers?|graduates?|crowd|audience|team|class|board)\b/i.test(t);
      res.items.push([who ? 1 : 0, who ? 'Who: the people are described.' : 'Who: say who is in the frame (by name if you have it in your notebook, or by role).']);
    }
    if (optout && who) res.items.push([0, 'Privacy: this person asked not to be photographed or identified. Do not name them, and question whether the frame should run.']);
    // WHAT
    const verb = /\b\w{3,}(s|ed|ing)\b/i.test(first.replace(subj, ''));
    const what = verb && words.length >= 8;
    res.items.push([what ? 1 : 0, what ? 'What: the action is described.' : 'What: describe what is happening, in a full sentence with a verb.']);
    // WHERE
    const whereKeys = (brief && brief.where) || [];
    const where = whereKeys.some(k => lower.includes(k)) || /\b(at|in|inside|outside) (the )?[A-Z][a-z]+/.test(t);
    res.items.push([where ? 1 : 0, where ? 'Where: the place is named.' : `Where: name the place${whereKeys.length ? ` (for example: ${whereKeys.slice(0, 2).join(', ')})` : ''}.`]);
    // WHEN
    const when = WHEN_RE.test(t);
    res.items.push([when ? 1 : 0, when ? 'When: the day or time is given.' : `When: add the day or time${brief && brief.when ? ` (${brief.when})` : ''}.`]);
    // CONTEXT
    const ctx = sentences.length >= 2 || words.length >= 22;
    res.items.push([ctx ? 1 : 0, ctx ? 'Context: there is a second sentence or background.' : 'Context: add a second sentence with background: why it matters or what led to it.']);
    // ACCURACY: names and numbers must trace to the notebook
    const known = s => corpus.includes(s.toLowerCase()) || subj.toLowerCase().includes(s.toLowerCase());
    const names = (t.match(/\b[A-Z][a-z’'.-]+(?:\s+[A-Z][a-z’'.-]+)+\b/g) || [])
      .map(n => n.split(/\s+/).filter(w => !STOP_CAPS.test(w)).join(' ')).filter(n => n.split(' ').length >= 2);
    const nums = (t.match(/#\s?\d+|\b\d+[-–]\d+\b|\b\d+\b/g) || []).filter(n => !/^(19|20)\d\d$/.test(n));
    for (const n of names) if (!known(n)) res.unverified.push(n);
    for (const n of nums) { const bare = n.replace(/\s/g, ''); if (!known(bare) && !known(bare.replace('–', '-')) && !known(bare.replace('-', '–'))) res.unverified.push(n); }
    res.unverified = [...new Set(res.unverified)];
    if (res.unverified.length) res.items.push([0, `Accuracy: not in your notebook: ${res.unverified.map(x => '“' + x + '”').join(', ')}. Verify it, or add it to your notebook with its source.`]);
    else res.items.push([1, 'Accuracy: every name and number traces to your notebook.']);
    // SPECIFICITY / CLARITY
    const vague = t.match(VAGUE_RE);
    res.items.push([vague ? 0 : 1, vague ? `Specificity: “${vague[0]}” is vague or a caption cliché. Say exactly who and what.` : 'Specificity: no vague filler.']);
    const fw = first.split(/\s+/).length, past = /\b(was|were|had)\b/i.test(first);
    const clear = fw <= 35 && !past;
    res.items.push([clear ? 1 : 0, clear ? 'Clarity: the first sentence is present tense and readable.' : fw > 35 ? `Clarity: the first sentence runs ${fw} words. Keep it under about 35.` : 'Clarity: write the first sentence in the present tense (“shouts”, not “was shouting”).']);
    // Weighting: completeness 45, accuracy 30, specificity 10, clarity 15.
    let sc = (who ? 12 : 0) + (what ? 10 : 0) + (where ? 8 : 0) + (when ? 8 : 0) + (ctx ? 7 : 0);
    sc += Math.max(0, 30 - 10 * res.unverified.length) + (vague ? 0 : 10) + (clear ? 15 : 0);
    if (optout && who) sc = Math.min(sc, 40);
    res.score = Math.round(sc);
    return res;
  },
};
PJT.captions = Captions;

/* ----------------------------- AssignmentManager --------------------------- */
const Assign = {
  evaluate(sess, photos, cfg, brief) {
    const sel = (sess.selected || []).map(id => photos.find(p => p.id === id)).filter(Boolean);
    const dups = Coverage.duplicates(sel);
    const usable = sel.filter(p => !dups.has(p.id));
    const required = (cfg.required || []).filter(k => COVER[k]);
    const matched = Coverage.match(required, usable);
    const filled = required.filter(k => matched[k]);
    const cover = required.length ? filled.length / required.length : 1;
    const quality = U.mean(sel.map(p => p.pjt.overall));
    const capRes = sel.map(p => Captions.check((sess.captions || {})[p.id], p, sess, brief));
    const capScore = U.mean(capRes.map(c => c.score));
    const variety = Coverage.variety(sel);
    const beats = new Set(); sel.forEach(p => (p.an.tags || []).forEach(t => { if (!['wide', 'low', 'high'].includes(t)) beats.add(t); }));
    const beatsF = cfg.beats ? Math.min(1, beats.size / cfg.beats) : 1;
    const ethics = sel.filter(p => (p.pjt.flags || []).length);
    const wCap = U.clamp(+cfg.wCap || 0, 0, 50) / 100;
    // Photo part (out of 100): coverage 35%, quality 41%, variety 12%, story beats 12%; captions get wCap of the total.
    const photoPart = (100 * (0.30 * cover + 0.10 * variety.score + 0.10 * beatsF) + 0.35 * quality) / 0.85;
    const total = Math.round(photoPart * (1 - wCap) + capScore * wCap);
    const countOk = sel.length >= cfg.submit;
    const ethicsOk = !(cfg.ethicsFail && ethics.length);
    const pass = total >= cfg.pass && countOk && ethicsOk;
    const notes = [];
    if (!countOk) notes.push([0, `You selected ${sel.length} of the ${cfg.submit} frames the assignment asks for.`]);
    for (const k of required) if (!matched[k]) notes.push([0, `Missing ${COVER[k].n.toLowerCase()} coverage: ${COVER[k].tip}`]);
    if (dups.size) notes.push([0, `${dups.size} selected frame${dups.size > 1 ? 's are' : ' is a'} near-duplicate${dups.size > 1 ? 's' : ''} (same subject, same spot, within a few seconds). Duplicates don’t fill a second slot.`]);
    if (variety.positions < 3 && sel.length >= 4) notes.push([0, `Your set comes from ${variety.positions} position${variety.positions === 1 ? '' : 's'}. Move: change sides, height and distance.`]);
    if (variety.focalBins < 2 && sel.length >= 4) notes.push([0, 'Every frame uses a similar focal length. Mix wide, normal and long.']);
    if (cfg.beats && beats.size < cfg.beats) notes.push([0, `The set shows ${beats.size} of the ${cfg.beats} story moments from the shot list you were asked for.`]);
    for (const p of ethics) notes.push([0, `Frame #${p.frame}: ${p.pjt.flags[0]}`]);
    if (cover === 1 && required.length) notes.push([1, 'Every required kind of coverage is in the set.']);
    if (variety.positions >= 3) notes.push([1, `Shot from ${variety.positions} different positions.`]);
    return {
      at: new Date().toISOString(), total, pass, countOk, ethicsOk, cover: Math.round(cover * 100), quality: Math.round(quality),
      captions: Math.round(capScore), variety: Math.round(variety.score * 100), positions: variety.positions, focalBins: variety.focalBins,
      beats: [...beats], matched, dups: [...dups], selected: sel.map(p => p.id), capRes: Object.fromEntries(sel.map((p, i) => [p.id, capRes[i]])), notes,
      required, weights: { tech: cfg.wTech, jour: cfg.wJour, captions: Math.round(wCap * 100) }, passMark: cfg.pass,
    };
  },
};
PJT.assignments = Assign;

/* ---------------------------------- Drills --------------------------------- */
const noPen = (p, k) => !((p.pjt.cats || {})[k] < 0);
const DRILLS = [
  { id: 'expose', n: 'Nail the exposure', lesson: 'Get the exposure within a third of a stop. Watch the meter scale in the viewfinder and the histogram (I). Under gym and stadium lights, also avoid flicker banding: mechanical shutter, anti-flicker, or slower than 1/1000 s.', check: p => Math.abs(p.an.evErr) <= 0.34 && noPen(p, 'flicker') && p.an.geo && p.an.geo.subj },
  { id: 'face', n: 'Find the face', lesson: 'Faces carry the story. Move until your subject faces you, frame them waist-up or tighter, and get the eye sharp (Face + Tracking with eye detection helps).', check: p => p.an.geo && p.an.geo.subj && p.an.geo.subj.face && ['medium', 'tight'].includes(p.pjt.scale) && noPen(p, 'focus') },
  { id: 'freeze', n: 'Freeze the action', lesson: 'Fast action needs a fast shutter. The trainer measures how far your subject moved across the sensor during the exposure: under about 1.5 pixels reads as sharp. Fire at the peak of an action.', check: p => (p.pjt.cats.moment || 0) > 0 && noPen(p, 'motion') && noPen(p, 'focus') },
  { id: 'pan', n: 'Pan with a moving subject', lesson: 'Set a slower shutter (1/30 to 1/125 s), track a moving subject smoothly and keep swinging through the shot. The subject stays sharp while the background streaks.', check: p => (p.pjt.cats.pan || 0) > 0 || p.an.notes.some(n => n[2] === 'pan' && n[0]) },
  { id: 'dof', n: 'Isolate with shallow depth of field', lesson: 'Open the aperture (f/2.8 or wider), use a longer focal length, get closer to your subject and keep distance behind them. The people behind should melt into soft shapes (8 px of blur or more).', check: p => noPen(p, 'focus') && p.cam.av <= 2.8 && p.an.geo && p.an.geo.bg && p.an.geo.bg.px >= 8 },
  { id: 'wide', n: 'Establish the scene', lesson: 'A wide frame tells the reader where they are. Go to 35mm or wider, or get high, and include people so the frame has a subject.', check: p => p.pjt.types.includes('W') },
  { id: 'reaction', n: 'Catch a reaction', lesson: 'The best frame is often after the big moment. When something happens, turn to the people responding: the bench, the crowd, the room.', check: p => p.pjt.types.includes('R') || p.pjt.types.includes('E') },
  { id: 'lowlight', n: 'Work in low light', lesson: 'In dim light, balance all three settings: open the aperture first, keep the shutter just fast enough for the motion, then let ISO rise. Don’t just max out ISO.', check: p => (p.scene.ev < 7) && p.pjt.T >= 75 && Math.abs(p.an.evErr) <= 0.6 && noPen(p, 'motion') },
  { id: 'fence', n: 'Shoot through the fence or net', fence: true, lesson: 'Put the lens right against the mesh, open up to f/2.8 and zoom long. The closer the wire is to the lens and the farther the subject, the more completely it disappears.', check: p => p.an.notes.some(n => n[2] === 'optics' && n[0]) },
];
const Drills = {
  list(trainer) { const t = TBYID[trainer]; return DRILLS.filter(d => !d.fence || (t && t.fence)); },
};
PJT.drills = Drills;

/* ------------------------------ SkillTracker ------------------------------- */
// Skill levels come from demonstrated performance (rates), with a minimum amount of evidence.
const SKILLS = [
  ['exposure', 'Exposure accuracy', 'Frames within ±0.6 EV of correct exposure.'],
  ['focus', 'Focus accuracy', 'Frames with the subject in focus.'],
  ['timing', 'Action timing', 'Bursts that contain a peak moment.'],
  ['composition', 'Composition', 'Framing and composition with nothing to fix.'],
  ['lowlight', 'Low-light work', 'Technical score in scenes darker than EV 7.'],
  ['panning', 'Panning', 'Successful pans among slow-shutter frames of moving subjects.'],
  ['lens', 'Lens selection', 'Subject filled the frame well; more than one lens used.'],
  ['story', 'Storytelling', 'Best assignment coverage score.'],
  ['coverage', 'Coverage variety', 'Most WARMED-TI types reached in one session.'],
  ['ethics', 'Ethics and judgment', 'Frames without a rule, privacy or safety problem.'],
];
const MIN_N = 5;
const level = v => v == null ? '' : v >= 90 ? 'Expert' : v >= 75 ? 'Proficient' : v >= 50 ? 'Competent' : 'Developing';
const Skills = {
  compute(photos, sessions) {
    const withSub = photos.filter(p => p.an.geo ? p.an.geo.subj : U.isName(p.an.subject));
    const rate = (arr, f) => arr.length >= MIN_N ? { v: Math.round(100 * arr.filter(f).length / arr.length), n: arr.length } : { v: null, n: arr.length };
    const out = {};
    out.exposure = rate(photos, p => Math.abs(p.an.evErr) <= 0.6);
    out.focus = rate(withSub, p => noPen(p, 'focus'));
    // bursts: frames less than 0.6 s apart in the same session
    const bursts = [];
    const bySess = {};
    photos.forEach(p => (bySess[p.session] = bySess[p.session] || []).push(p));
    for (const arr of Object.values(bySess)) {
      arr.sort((a, b) => a.simT - b.simT);
      let cur = null;
      for (const p of arr) { if (cur && p.simT - cur.last < 0.6) { cur.ps.push(p); cur.last = p.simT; } else { cur = { ps: [p], last: p.simT }; bursts.push(cur); } }
    }
    out.timing = rate(bursts, b => b.ps.some(p => (p.pjt.cats.moment || 0) > 0));
    out.composition = rate(withSub, p => noPen(p, 'framing') && noPen(p, 'comp'));
    const dark = photos.filter(p => p.scene && p.scene.ev < 7);
    out.lowlight = dark.length >= MIN_N ? { v: Math.round(U.mean(dark.map(p => p.pjt.T))), n: dark.length } : { v: null, n: dark.length };
    const slow = withSub.filter(p => p.cam.tv >= 1 / 160 && ((p.pjt.cats.pan || 0) > 0 || (p.pjt.cats.motion || 0) < 0));
    out.panning = rate(slow, p => (p.pjt.cats.pan || 0) > 0);
    const lenses = new Set(photos.map(p => p.cam.lens));
    const lr = rate(withSub, p => noPen(p, 'framing'));
    out.lens = lr.v == null ? lr : { v: Math.min(100, lr.v + (lenses.size > 1 ? 5 : 0)), n: lr.n };
    const subm = sessions.filter(s => s.evaluation);
    out.story = subm.length ? { v: Math.max(...subm.map(s => s.evaluation.cover)), n: subm.length } : { v: null, n: 0 };
    let bestTypes = 0;
    for (const arr of Object.values(bySess)) { const ts = new Set(); arr.forEach(p => (p.pjt.types || []).forEach(t => ts.add(t))); bestTypes = Math.max(bestTypes, ts.size); }
    out.coverage = photos.length >= MIN_N ? { v: Math.round(100 * bestTypes / 8), n: photos.length } : { v: null, n: photos.length };
    out.ethics = rate(photos, p => !(p.pjt.flags || []).length);
    for (const k in out) out[k].level = level(out[k].v);
    return out;
  },
};
const ACH = [
  ['decisive', 'Decisive Moment', 'A peak-moment frame with technical 80+ and journalistic 75+.'],
  ['lowlight', 'Low-Light Specialist', 'Five frames darker than EV 6 with technical 80+.'],
  ['storyteller', 'Storyteller', 'A submitted assignment that fills 6 or more coverage types.'],
  ['anticipation', 'Anticipation', 'A peak moment caught in a burst of three frames or fewer.'],
  ['pro', 'Working Professional', 'A passed assignment with no rule, privacy or safety problem in the whole session.'],
  ['panner', 'Smooth Pan', 'Three successful pans.'],
];
const Achieve = {
  KEY: 'pjt.ach',
  got() { return U.ls.get(this.KEY, {}); },
  check(photos, sessions, latest) {
    const got = this.got(), now = [];
    const give = k => { if (!got[k]) { got[k] = new Date().toISOString(); now.push(k); } };
    for (const p of latest || []) {
      if ((p.pjt.cats.moment || 0) > 0 && p.pjt.T >= 80 && p.pjt.J >= 75) give('decisive');
      if ((p.pjt.cats.moment || 0) > 0) {
        const burst = photos.filter(q => q.session === p.session && q.simT <= p.simT && p.simT - q.simT < 1.0).length;
        if (burst <= 3) give('anticipation');
      }
    }
    if (photos.filter(p => p.scene && p.scene.ev < 6 && p.pjt.T >= 80).length >= 5) give('lowlight');
    if (photos.filter(p => (p.pjt.cats.pan || 0) > 0).length >= 3) give('panner');
    for (const s of sessions) {
      if (!s.evaluation) continue;
      if (Object.values(s.evaluation.matched || {}).filter(Boolean).length >= 6) give('storyteller');
      if (s.evaluation.pass && !photos.some(p => p.session === s.id && (p.pjt.flags || []).length)) give('pro');
    }
    if (now.length) U.ls.set(this.KEY, got);
    return now;
  },
};
PJT.skills = { SKILLS, ACH, compute: Skills.compute, achievements: Achieve };


/* --------------------------------- Exporter -------------------------------- */
// Downloads go through the artifact's `downloads` capability (the viewer confirms each file).
// Without it, the UI offers Copy for text and shows images for right-click / long-press saving.
const Exporter = {
  _cap: undefined,
  async cap() {
    if (this._cap !== undefined) return this._cap;
    this._cap = null;
    try {
      if (window.claude && typeof window.claude.use === 'function') {
        this._cap = await Promise.race([window.claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 4000))]);
      }
    } catch (e) { this._cap = null; }
    return this._cap;
  },
  async save(filename, data) {
    const d = await this.cap();
    if (!d) {
      // Self-hosted (outside claude.ai): an ordinary browser download.
      if (!window.claude) {
        try {
          const blob = data instanceof Blob ? data : new Blob([data]), u = URL.createObjectURL(blob), a = document.createElement('a');
          a.href = u; a.download = filename; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(u), 60000);
          return { ok: true, via: 'browser' };
        } catch (e) { return { ok: false, why: 'unavailable' }; }
      }
      return { ok: false, why: 'unavailable' };
    }
    try { await d.save({ filename, data }); return { ok: true }; }
    catch (err) { return { ok: false, why: (err && err.code) || 'error', msg: err && err.message }; }
  },
  dataURL(blob) {
    return new Promise(res => { try { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(''); r.readAsDataURL(blob); } catch (e) { res(''); } });
  },
  async bitmap(blob) {
    try { return await createImageBitmap(blob); } catch (e) {
      return await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = URL.createObjectURL(blob); });
    }
  },
  async thumb(blob, w) {
    try {
      const bm = await this.bitmap(blob); if (!bm) return null;
      const s = w / bm.width, c = document.createElement('canvas'); c.width = w; c.height = Math.round(bm.height * s);
      c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
      return await new Promise(r => c.toBlob(b => r(b), 'image/jpeg', 0.82));
    } catch (e) { return null; }
  },
  slug: s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'photos',
  photoMeta(p, showScores) {
    const o = {
      id: p.id, frame: p.frame, trainer: p.trainer, session: p.session, captured: p.created, gameTime: p.simT,
      settings: { shutter: U.fmtSS(p.cam.tv), aperture: U.fmtAv(p.cam.av), iso: p.cam.iso, isoAuto: p.cam.isoAuto, focalLength: p.cam.focal, lens: p.cam.lensName || p.cam.lens, mode: p.cam.mode, metering: p.cam.meter, shutterType: p.cam.shut, af: p.cam.af, whiteBalanceK: p.cam.wbK, orientation: p.cam.vert ? 'vertical' : 'horizontal', posture: p.cam.posture, hold: p.cam.hold },
      scene: p.scene, position: p.pose, subject: p.an.subject, shotList: p.an.tags,
    };
    if (showScores) Object.assign(o, { overall: p.pjt.overall, technical: p.pjt.T, journalistic: p.pjt.J, coverage: p.pjt.types, scale: p.pjt.scale, ethicsFlags: p.pjt.flags, notes: p.an.notes.concat(p.pjt.extra || []).map(n => ({ ok: !!n[0], text: n[1], category: n[2] })) });
    return o;
  },
  async package(sess, photos, opts) {
    const sel = opts.ids.map(id => photos.find(p => p.id === id)).filter(Boolean);
    const out = {
      format: 'pjt-submission/1', generator: 'Photojournalism Field Trainer ' + PJT.version, exported: new Date().toISOString(),
      student: opts.student || '', trainer: sess.trainer, trainerName: (TBYID[sess.trainer] || {}).name || sess.trainer,
      mode: sess.mode, difficulty: sess.difficulty, assignment: sess.cfg, startedAt: sess.started, submittedAt: sess.submittedAt || null,
      elapsedSeconds: Math.round(sess.elapsed || 0), evaluation: opts.showScores ? sess.evaluation || null : null,
      notebook: (sess.notebook || []).map(e => ({ kind: NB_KIND[e.k], gameTime: U.r1(e.t), text: e.x, source: e.s })),
      photos: [],
    };
    for (const p of sel) {
      const m = this.photoMeta(p, opts.showScores);
      m.caption = (sess.captions || {})[p.id] || '';
      if (opts.images !== false) m.image = await this.dataURL(p.blob);
      out.photos.push(m);
    }
    return out;
  },
  async contactSheet(photos, title, showScores) {
    const cols = 4, cw = 330, ch = 252, pad = 14, head = 64, rows = Math.max(1, Math.ceil(photos.length / cols));
    const c = document.createElement('canvas'); c.width = cols * cw + pad * 2; c.height = head + rows * ch + pad;
    const g = c.getContext('2d');
    g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#f2f2f0'; g.font = '700 26px "Barlow Condensed", Arial'; g.fillText(title, pad, 38);
    g.fillStyle = '#a2a29d'; g.font = '500 15px Barlow, Arial'; g.fillText(`${photos.length} frames · ${U.date(Date.now())}`, pad, 58);
    for (let i = 0; i < photos.length; i++) {
      const p = photos[i], x = pad + (i % cols) * cw, y = head + Math.floor(i / cols) * ch;
      const bm = await this.bitmap(p.thumb || p.blob);
      g.fillStyle = '#000'; g.fillRect(x, y, cw - 12, 200);
      if (bm) { const s = Math.min((cw - 12) / bm.width, 200 / bm.height), w = bm.width * s, h = bm.height * s; g.drawImage(bm, x + (cw - 12 - w) / 2, y + (200 - h) / 2, w, h); }
      g.fillStyle = '#f2f2f0'; g.font = '700 16px "Barlow Condensed", Arial';
      g.fillText(`#${p.frame}${showScores ? '  ' + p.pjt.overall + '  (T' + p.pjt.T + ' / J' + p.pjt.J + ')' : ''}${p.fav ? '  ★' : ''}`, x, y + 220);
      g.fillStyle = '#c8c8c3'; g.font = '500 13px Barlow, Arial';
      g.fillText(`${U.fmtSS(p.cam.tv)} · ${U.fmtAv(p.cam.av)} · ISO ${p.cam.iso} · ${p.cam.focal}mm`, x, y + 238);
    }
    return await new Promise(r => c.toBlob(b => r(b), 'image/jpeg', 0.88));
  },
  async report(sess, photos, opts) {
    const sel = opts.ids.map(id => photos.find(p => p.id === id)).filter(Boolean), ev = sess.evaluation, show = opts.showScores;
    const t = TBYID[sess.trainer] || { name: sess.trainer };
    const rows = [];
    for (const p of sel) {
      const img = await this.dataURL(p.thumb && !opts.full ? p.thumb : p.blob);
      const cap = (sess.captions || {})[p.id] || '';
      const cr = ev && ev.capRes ? ev.capRes[p.id] : null;
      const notes = show ? p.an.notes.concat(p.pjt.extra || []).map(n => `<li class="${n[0] ? 'ok' : 'no'}">${U.esc(n[1])}</li>`).join('') : '';
      rows.push(`<section class="ph"><img src="${img}" alt="Frame ${p.frame}"><div><h3>Frame #${p.frame}${show ? ` · ${p.pjt.overall} <small>technical ${p.pjt.T} · journalistic ${p.pjt.J}</small>` : ''}</h3>
<p class="cap">${cap ? U.esc(cap) : '<em>No caption</em>'}</p>
<p class="ex">${U.fmtSS(p.cam.tv)} · ${U.fmtAv(p.cam.av)} · ISO ${p.cam.iso} · ${p.cam.focal}mm · ${U.esc(p.cam.lensName || p.cam.lens)} · ${U.esc(p.cam.af || '')}</p>
${show && p.pjt.types.length ? `<p class="ex">Coverage: ${p.pjt.types.map(k => COVER[k] ? COVER[k].n : k).join(', ')}</p>` : ''}
${notes ? `<ul>${notes}</ul>` : ''}${cr && show ? `<p class="ex">Caption check: ${cr.score}/100</p><ul>${cr.items.map(i => `<li class="${i[0] ? 'ok' : 'no'}">${U.esc(i[1])}</li>`).join('')}</ul>` : ''}</div></section>`);
    }
    const sk = opts.skills ? Object.entries(opts.skills).filter(([, v]) => v.v != null).map(([k, v]) => `<li>${U.esc((SKILLS.find(s => s[0] === k) || [k, k])[1])}: ${v.v} (${v.level}, ${v.n} frames)</li>`).join('') : '';
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${U.esc(t.name)} assignment report</title><style>
body{font:15px/1.5 Georgia,serif;color:#111;max-width:900px;margin:32px auto;padding:0 20px}h1{font:700 30px/1.1 Arial,sans-serif;margin:0}h2{font:700 18px Arial,sans-serif;margin:28px 0 8px;border-bottom:2px solid #111}
.meta{color:#555;font-family:Arial,sans-serif;font-size:13px}.big{font:700 44px Arial,sans-serif}.pass{color:#0a7a2a}.fail{color:#b3261e}
.ph{display:grid;grid-template-columns:300px 1fr;gap:16px;margin:18px 0;break-inside:avoid}.ph img{width:300px;border:1px solid #ccc}.ph h3{margin:0;font:700 17px Arial,sans-serif}.ph small{font-weight:400;color:#555}
.cap{margin:6px 0}.ex{font:13px Arial,sans-serif;color:#444;margin:4px 0}ul{padding-left:18px;margin:6px 0;font-size:13.5px}li.ok::marker{content:"✓  "}li.no::marker{content:"!  "}
@media(max-width:640px){.ph{grid-template-columns:1fr}.ph img{width:100%}}</style></head><body>
<h1>${U.esc(t.name)}: ${U.esc((opts.brief && opts.brief.slug) || 'assignment')}</h1>
<p class="meta">${U.esc(opts.student || 'Student')} · ${U.esc(MODES[sess.mode] ? MODES[sess.mode].n : sess.mode)} · ${U.esc(DIFF[sess.difficulty] ? DIFF[sess.difficulty].n : '')} · started ${U.esc(U.dateShort(sess.started))}${sess.submittedAt ? ' · submitted ' + U.esc(U.dateShort(sess.submittedAt)) : ''} · ${U.mmss(sess.elapsed || 0)} on assignment</p>
${ev && show ? `<p class="big ${ev.pass ? 'pass' : 'fail'}">${ev.total}/100 · ${ev.pass ? 'Pass' : 'Not yet'}</p>
<p class="meta">Pass mark ${ev.passMark} · coverage ${ev.cover}% · photo quality ${ev.quality} · captions ${ev.captions} · variety ${ev.variety}% (${ev.positions} positions, ${ev.focalBins} focal ranges) · story moments: ${ev.beats.length}</p>
<h2>Editor’s notes</h2><ul>${ev.notes.map(n => `<li class="${n[0] ? 'ok' : 'no'}">${U.esc(n[1])}</li>`).join('')}</ul>` : ''}
<h2>Selected frames</h2>${rows.join('')}
${sk ? `<h2>Skills demonstrated (all sessions in this browser)</h2><ul>${sk}</ul>` : ''}
<p class="meta">Generated by Photojournalism Field Trainer ${PJT.version}. Scores come from the simulated scene and camera; caption checks are an automated checklist, and your instructor makes the final call.</p></body></html>`;
  },
};
PJT.exporter = Exporter;


/* ----------------------------------- UI ----------------------------------- */
const CSS = `
.pjt,.pjt *{box-sizing:border-box}
.pjt{font:15px/1.45 Barlow,system-ui,sans-serif;color:#f2f2f0}
.pjt .g{color:#3fdc5f}.pjt .m{color:#f0b93a}.pjt .b{color:#ff5a4a}.pjt .dim{color:#a2a29d}
.pjt-btn{display:inline-flex;align-items:center;gap:6px;background:#17171a;border:1px solid #38383c;border-radius:4px;color:#f2f2f0;min-height:36px;padding:0 12px;font:600 15px "Barlow Condensed",sans-serif;cursor:pointer;text-decoration:none}
.pjt-btn:hover{border-color:#666}.pjt-btn.on{background:#d7262e;border-color:#d7262e}.pjt-btn.pri{background:#7a1418;border-color:#d7262e}
.pjt-btn:disabled{opacity:.45;cursor:default}.pjt-btn:focus-visible,.pjt-in:focus-visible,.pjt-card:focus-visible{outline:2px solid #fff;outline-offset:1px}
.pjt-in{background:#121214;border:1px solid #38383c;border-radius:4px;color:#f2f2f0;min-height:38px;padding:6px 9px;font:16px Barlow,sans-serif;width:100%}
select.pjt-in{width:auto}textarea.pjt-in{min-height:84px;resize:vertical;line-height:1.4}
.pjt-seg{display:flex;flex-wrap:wrap;gap:4px}
.pjt-note{color:#a2a29d;font-size:13.5px;margin:6px 0}
.pjt-h3{font:700 19px/1.1 "Barlow Condensed",sans-serif;margin:18px 0 8px}
#pjt-gal{position:fixed;inset:0;z-index:26;background:#0a0a0b;display:none;flex-direction:column;-webkit-user-select:text;user-select:text}
#pjt-gal.open{display:flex}
.pjt-head{display:flex;align-items:center;gap:8px 12px;padding:10px max(14px,2.5vw);border-bottom:1px solid #2c2c2f;flex-wrap:wrap}
.pjt-head h2{margin:0 auto 0 0;font:700 24px/1 "Barlow Condensed",sans-serif}
.pjt-body{flex:1;overflow:auto;padding:14px max(14px,2.5vw) 48px}
.pjt-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
.pjt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
.pjt-grid.dense{grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:6px}
.pjt-card{position:relative;display:block;background:#141416;border:1px solid #2a2a2d;border-radius:4px;overflow:hidden;cursor:pointer;text-align:left;padding:0;color:inherit;font:inherit}
.pjt-card img{display:block;width:100%;aspect-ratio:3/2;object-fit:cover;background:#000}
.pjt-card.vert img{object-fit:contain}
.pjt-card .mt{display:flex;justify-content:space-between;gap:6px;padding:5px 8px;white-space:nowrap;font:500 13px "Barlow Condensed",sans-serif;color:#a2a29d}
.pjt-card .mt span:first-child{overflow:hidden;text-overflow:ellipsis}
.pjt-card .bd{position:absolute;left:6px;top:6px;font:700 17px "Barlow Condensed",sans-serif;background:rgba(0,0,0,.78);padding:0 7px;border-radius:3px}
.pjt-card .bd small{font-size:12px;color:#c8c8c3;margin-left:4px}
.pjt-card .fl{position:absolute;right:6px;top:6px;display:flex;gap:3px;font:700 14px "Barlow Condensed",sans-serif}
.pjt-card .fl span{background:rgba(0,0,0,.78);border-radius:3px;padding:0 5px}
.pjt-card.sel{outline:3px solid #3fdc5f;outline-offset:-3px}.pjt-card.cmp{outline:3px solid #4aa3ff;outline-offset:-3px}
.pjt-mist{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}.pjt-mist button{background:#1d1012;border:1px solid #5a2a2d;color:#f2d0cf;border-radius:14px;padding:3px 11px;font:600 14px "Barlow Condensed",sans-serif;cursor:pointer}.pjt-mist button.on{background:#d7262e;color:#fff}
.pjt-empty{color:#a2a29d;font-size:16px;max-width:60ch}
#pjt-view{position:fixed;inset:0;z-index:31;background:#050506;display:none;grid-template-columns:minmax(0,1fr) min(420px,38vw)}
#pjt-view.open{display:grid}
#pjt-view .im{position:relative;display:flex;align-items:center;justify-content:center;padding:54px 16px 16px;min-height:0}
#pjt-view .im .wrap{position:relative;max-width:100%;max-height:100%}
#pjt-view .im img{display:block;max-width:100%;max-height:calc(100vh - 80px)}
#pjt-view .im canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#pjt-view .inf{overflow:auto;padding:56px 18px 30px;border-left:1px solid #2c2c2f;background:#0e0e0f}
.pjt-vnav{position:fixed;top:10px;left:12px;right:12px;display:flex;gap:6px;z-index:32;flex-wrap:wrap}
.pjt-big{font:700 54px/1 "Barlow Condensed",sans-serif}.pjt-big small{font-size:19px;color:#a2a29d}
.pjt-meter{display:grid;grid-template-columns:7.5em 1fr 2.4em;gap:8px;align-items:center;font:600 15px "Barlow Condensed",sans-serif;margin:4px 0}
.pjt-meter i{display:block;height:8px;background:#232327;border-radius:4px;overflow:hidden}.pjt-meter i b{display:block;height:100%;background:#f2f2f0}
.pjt-exif{font:500 15px/1.5 "Barlow Condensed",sans-serif;color:#cfcfca}
.pjt-tags span{display:inline-block;background:#1f3a24;color:#bff3c9;border-radius:3px;padding:1px 8px;margin:0 4px 4px 0;font:600 14px "Barlow Condensed",sans-serif}
.pjt-tags span.cv{background:#1c2a44;color:#cfe0ff}
.pjt ul.nt{padding-left:0;list-style:none;margin:4px 0 10px}.pjt ul.nt li{padding:6px 0 6px 22px;border-bottom:1px solid #222;position:relative;font-size:14.5px}
.pjt ul.nt li:before{position:absolute;left:0;font-weight:700}.pjt ul.nt li.ok:before{content:"✓";color:#3fdc5f}.pjt ul.nt li.no:before{content:"!";color:#ff5a4a;left:4px}
.pjt-cmp{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px}
.pjt-cmp img{width:100%;display:block;background:#000}
.pjt-cmp table{width:100%;border-collapse:collapse;font:500 15px "Barlow Condensed",sans-serif;margin-top:8px}.pjt-cmp td{padding:4px 6px;border-bottom:1px solid #222}.pjt-cmp td:last-child{text-align:right}
.pjt-cv{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;margin:8px 0 6px}
.pjt-cv div{display:flex;gap:9px;align-items:center;background:#141416;border:1px solid #2a2a2d;border-radius:4px;padding:7px 9px;min-height:62px}
.pjt-cv div.ok{border-color:#2f6a3b}.pjt-cv img{width:64px;height:43px;object-fit:cover;border-radius:2px;flex:none}
.pjt-cv b{display:block;font:700 16px "Barlow Condensed",sans-serif}.pjt-cv span{font-size:13px;color:#a2a29d}
.pjt-pick{display:grid;grid-template-columns:150px minmax(0,1fr);gap:12px;padding:12px 0;border-bottom:1px solid #222}
.pjt-pick img{width:150px;border-radius:3px;display:block}
.pjt-ev{background:#141416;border:1px solid #2c2c2f;border-left:3px solid #d7262e;border-radius:4px;padding:12px 14px;margin:10px 0}
.pjt-nb{border-bottom:1px solid #222;padding:7px 0;display:grid;grid-template-columns:4.2em minmax(0,1fr);gap:10px}
.pjt-nb small{display:block;color:#8a8a86;font-size:12.5px}
.pjt-sk{display:grid;grid-template-columns:minmax(9em,13em) minmax(0,1fr) 5.5em;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid #1d1d20}
.pjt-sk i{display:block;height:10px;background:#232327;border-radius:5px;overflow:hidden}.pjt-sk i b{display:block;height:100%;background:#d7262e}
.pjt-ach{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}
.pjt-ach div{background:#141416;border:1px solid #2a2a2d;border-radius:4px;padding:9px 11px;opacity:.55}.pjt-ach div.got{opacity:1;border-color:#d7262e}
.pjt-ach b{display:block;font:700 17px "Barlow Condensed",sans-serif}
#pjt-hud{position:fixed;left:12px;top:104px;z-index:19;display:none;max-width:min(560px,calc(100vw - 340px));background:rgba(8,8,9,.86);border:1px solid #333;border-left:3px solid #d7262e;border-radius:3px;padding:4px 12px;font:600 15px "Barlow Condensed",sans-serif;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f2f2f0}
#pjt-hud .dim{color:#a2a29d}
#pjt-last{position:fixed;right:16px;bottom:150px;width:220px;z-index:19;background:#0b0b0c;border:1px solid #333;border-radius:3px;opacity:0;transition:opacity .3s;pointer-events:none;font:500 13.5px/1.35 Barlow,sans-serif;color:#f2f2f0}
body.ovon.bar #pjt-last{bottom:196px}
#pjt-last img{display:block;width:100%}#pjt-last .t{padding:6px 8px}#pjt-last b{font:700 22px "Barlow Condensed",sans-serif}
.pjt-start{margin:18px 0 6px;padding:14px 16px;background:rgba(20,20,22,.9);border:1px solid #2c2c2f;border-radius:5px;max-width:760px}
.pjt-start .row{display:grid;grid-template-columns:6.6em minmax(0,1fr);gap:10px;align-items:center;margin:6px 0}
.pjt-start .row>span{font:600 15px "Barlow Condensed",sans-serif;color:#a2a29d}
.pjt-brief{margin-top:10px;padding:10px 12px;border-left:3px solid #d7262e;background:#111113}
.pjt-brief b{font:700 18px "Barlow Condensed",sans-serif}
.pjt-fsoffer{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.72);display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;cursor:pointer}
.pjt-fsoffer .pri{min-height:64px;padding:0 30px;font-size:26px}
.pjt-fsgo{margin:20px 0 8px 10px;min-height:52px;vertical-align:top;font-size:19px}
.pjt-msg{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:40;background:#141416;border:1px solid #444;border-left:3px solid #d7262e;padding:8px 14px;border-radius:3px;font:600 15px "Barlow Condensed",sans-serif;color:#f2f2f0;opacity:0;transition:opacity .25s;pointer-events:none;max-width:90vw}
.pjt-sheet{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.82);display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:4vh 12px}
.pjt-sheet.open{display:flex}.pjt-sheet>div{background:#0e0e0f;border:1px solid #2c2c2f;border-radius:6px;width:min(980px,100%);padding:0 18px 26px}
.pjt-out{white-space:pre-wrap;font:12.5px/1.4 ui-monospace,Menlo,monospace;background:#111;border:1px solid #333;padding:10px;max-height:40vh;overflow:auto}
@media(max-width:760px){#pjt-view{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}#pjt-view .inf{border-left:0;padding-top:12px}#pjt-view .im img{max-height:46vh}.pjt-cmp{grid-template-columns:minmax(0,1fr)}.pjt-pick{grid-template-columns:minmax(0,1fr)}.pjt-sk{grid-template-columns:minmax(0,1fr) 5.5em}.pjt-sk i{grid-column:1/-1}}
@media(prefers-reduced-motion:reduce){#pjt-last,.pjt-msg{transition:none}}
`;
const UI = {
  inject() {
    if (document.getElementById('pjt-css')) return;
    const st = document.createElement('style'); st.id = 'pjt-css'; st.textContent = CSS; document.head.appendChild(st);
  },
  _msgT: 0,
  msg(text, ms) {
    let el = document.getElementById('pjt-msg');
    if (!el) { el = U.h('<div id="pjt-msg" class="pjt-msg" role="status"></div>'); document.body.appendChild(el); }
    el.textContent = text; el.style.opacity = 1; clearTimeout(this._msgT); this._msgT = setTimeout(() => el.style.opacity = 0, ms || 2600);
  },
  scoreCls: s => s >= 70 ? 'g' : s >= 45 ? 'm' : 'b',
  urls: new Map(),
  url(p, full) {
    const k = p.id + (full ? ':f' : ':t'), b = full ? p.blob : (p.thumb || p.blob);
    if (!b) return '';
    if (!this.urls.has(k)) { try { this.urls.set(k, URL.createObjectURL(b)); } catch (e) { return ''; } }
    return this.urls.get(k);
  },
  revokeAll() { for (const u of this.urls.values()) { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } } this.urls.clear(); },
  notesHTML(p) {
    const all = p.an.notes.concat(p.pjt.extra || []);
    const grp = { tech: [], jour: [], ethics: [], other: [] };
    for (const n of all) grp[groupOf(n[2])].push(n);
    const li = n => `<li class="${n[0] ? 'ok' : 'no'}">${U.esc(n[1])}</li>`;
    const sec = (t, arr) => arr.length ? `<div class="pjt-h3">${t}</div><ul class="nt">${arr.sort((a, b) => a[0] - b[0]).map(li).join('')}</ul>` : '';
    return sec('Technical', grp.tech) + sec('Journalistic', grp.jour.concat(grp.other)) + sec('Ethics and field rules', grp.ethics);
  },
  topFix(p) {
    const neg = p.an.notes.concat(p.pjt.extra || []).filter(n => !n[0]);
    const sev = k => -Math.abs((p.pjt.cats || {})[k] || 0);
    neg.sort((a, b) => (groupOf(a[2]) === 'ethics' ? -1000 : sev(a[2])) - (groupOf(b[2]) === 'ethics' ? -1000 : sev(b[2])));
    return neg[0] ? neg[0][1] : '';
  },
  // Last-shot card: what it shows depends on the feedback setting.
  last(rec) {
    let el = document.getElementById('pjt-last');
    if (!el) { el = U.h('<div id="pjt-last" class="pjt" aria-live="polite"></div>'); document.body.appendChild(el); }
    const an = rec.an, pj = an.pjt, fb = Trainer.feedback();
    const top = pj && fb === 'instant' ? UI.topFix({ an, pjt: pj }) : '';
    el.innerHTML = `${rec.url ? `<img src="${rec.url}" alt="">` : ''}<div class="t">${fb === 'instant' && pj
      ? `<b class="${UI.scoreCls(an.score)}">${an.score}</b> <span class="dim">technical ${pj.T} · journalistic ${pj.J}</span>${top ? `<br>${U.esc(top)}` : ''}`
      : fb === 'review' ? `Frame #${rec.id} saved <span class="dim">· feedback in Photos (P)</span>` : `Frame #${rec.id}`}</div>`;
    el.style.opacity = 1; clearTimeout(this._lastT);
    this._lastT = setTimeout(() => el.style.opacity = 0, fb === 'instant' ? 4200 : 1800);
    return true;
  },
};


/* ------------------------------- Full screen ------------------------------- */
// True full screen where the page is allowed it; inside a frame that blocks it (an embed on a
// class website), the button opens the same page in its own tab instead.
const FS = {
  el() { return document.fullscreenElement || document.webkitFullscreenElement || null; },
  enabled() { return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled); },
  embedded() { try { return window.self !== window.top; } catch (e) { return true; } },
  label() { return this.el() ? '⤡ Exit full screen' : '⛶ Full screen'; },
  toggle() {
    try {
      if (this.el()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      if (this.enabled()) {
        const d = document.documentElement, req = d.requestFullscreen || d.webkitRequestFullscreen;
        const r = req.call(d);
        if (r && typeof r.catch === 'function') r.catch(() => this.newTab());
        return;
      }
    } catch (e) { /* fall through to a new tab */ }
    this.newTab();
  },
  // Blocked inside an embed: open the trainer in its own window sized to the screen, flagged so it
  // offers one click to fill the screen (browsers only allow full screen after a click).
  newTab() {
    if (!this.embedded()) { UI.msg('This browser can’t go full screen here. Try F11 (Windows, Chromebook: the full-screen key) or Control-Command-F (Mac).', 5000); return; }
    const base = location.href.split('#')[0], url = base + (base.includes('?') ? '&' : '?') + 'fs=1';
    let w = null;
    try {
      const sw = screen.availWidth || 1280, sh = screen.availHeight || 800;
      w = window.open(url, 'pjt-trainer', `popup=yes,left=0,top=0,width=${sw},height=${sh}`);
    } catch (e) { w = null; }
    if (w) { try { w.focus(); } catch (e) { /* ignore */ } UI.msg('Opened in its own window. Click inside it to fill the screen.', 4500); return; }
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    UI.msg('Opened in its own tab. Press Full screen there. If nothing opened, use the full-screen button on your class site.', 5500);
  },
  // In the window opened above: one big click target that goes full screen.
  offer() {
    let q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
    if (q.get('fs') !== '1' || this.embedded()) return;
    try { q.delete('fs'); const rest = q.toString(); history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash); } catch (e) { /* ignore */ }
    if (!this.enabled() || this.el()) return;
    UI.inject();
    const o = U.h('<div class="pjt pjt-fsoffer" role="dialog" aria-label="Full screen"><button type="button" class="pjt-btn pri" data-go="1">⛶ Click to fill the screen</button><button type="button" class="pjt-btn" data-no="1">Not now</button></div>');
    document.body.appendChild(o);
    o.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target.closest('[data-go]') || !e.target.closest('button')) {
        const hint = () => UI.msg('Your browser said no to full screen here. Press F11 (Windows, Chromebook: the full-screen key) or Control-Command-F (Mac).', 5500);
        try { const d = document.documentElement, r = (d.requestFullscreen || d.webkitRequestFullscreen).call(d); if (r && typeof r.catch === 'function') r.catch(hint); } catch (er) { hint(); }
      }
      o.remove();
    }, true);
    o.addEventListener('mousedown', e => e.stopPropagation(), true);
  },
  sync() { document.querySelectorAll('[data-pjt-fs]').forEach(b => { b.firstChild ? (b.firstChild.nodeValue = this.label() + (b.dataset.pjtFs === 'kbd' ? ' ' : '')) : (b.textContent = this.label()); }); },
  init() {
    if (this._on) return; this._on = true;
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-pjt-fs]'); if (b) { e.preventDefault(); e.stopPropagation(); this.toggle(); } }, true);
    document.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('[data-pjt-fs]')) e.stopPropagation(); }, true);
    document.addEventListener('fullscreenchange', () => this.sync());
    document.addEventListener('webkitfullscreenchange', () => this.sync());
    this.offer();
  },
  button(cls, extra) { return `<button type="button" class="${cls || ''}" data-pjt-fs="${extra || ''}" aria-label="Full screen">${this.label()}</button>`; },
};
PJT.fullscreen = FS;

/* --------------------------------- Gallery -------------------------------- */
const Gallery = {
  el: null, viewEl: null, st: { tab: 'photos', scope: 'session', filter: 'all', sort: 'new', mist: null, cmpMode: false, cmp: [], view: null, overlay: true, del: null, sub: false },
  isOpen() { return !!(this.el && this.el.classList.contains('open')); },
  set(on) { if (on) { if (this.isOpen()) this.close(); else this.open(); } else this.close(); },
  build() {
    if (this.el) return;
    UI.inject();
    this.el = U.h(`<div id="pjt-gal" class="pjt" role="dialog" aria-label="Photos"><div class="pjt-head"><h2>Photos</h2><div class="pjt-seg" id="pjt-tabs"></div><button class="pjt-btn" data-a="close" aria-label="Close photos">✕ Close <span class="dim">P</span></button></div><div class="pjt-body" id="pjt-gbody"></div></div>`);
    this.viewEl = U.h('<div id="pjt-view" class="pjt" role="dialog" aria-label="Photo"><div class="im"><div class="wrap"><img alt="Captured frame"><canvas></canvas></div></div><div class="inf"></div><div class="pjt-vnav"></div></div>');
    document.body.appendChild(this.el); document.body.appendChild(this.viewEl);
    this.el.addEventListener('click', e => this.onClick(e));
    this.viewEl.addEventListener('click', e => this.onClick(e));
    this.el.addEventListener('change', e => this.onChange(e));
    this.el.addEventListener('input', e => this.onInput(e));
    // While open, the gallery owns the keyboard so the trainer underneath doesn't react.
    window.addEventListener('keydown', e => {
      if (!this.isOpen()) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.code === 'Escape') { e.preventDefault(); if (this.st.view) this.closeView(); else this.close(); }
      else if (!typing && e.code === 'KeyP') { e.preventDefault(); this.close(); }
      else if (!typing && this.st.view && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); this.step(e.code === 'ArrowRight' ? 1 : -1); }
      else if (!typing && this.st.view && e.code === 'KeyF') this.toggleFav(this.st.view);
      e.stopPropagation();
    }, true);
    window.addEventListener('resize', () => { if (this.st.view) this.drawOverlay(); });
  },
  open(tab) {
    this.build();
    if (tab) this.st.tab = tab;
    this.el.classList.add('open');
    this.render();
    try { Starter.tick('review'); } catch (e) { /* ignore */ }
  },
  close() { if (!this.el) return; this.closeView(); this.el.classList.remove('open'); UI.revokeAll(); },
  photos() {
    let arr = Trainer.photos.slice();
    if (this.st.scope === 'session' && Trainer.sess) arr = arr.filter(p => p.session === Trainer.sess.id);
    return arr;
  },
  vis(p) { return Trainer.visible(p); },
  filtered() {
    const f = this.st.filter, sel = new Set((Trainer.sess && Trainer.sess.selected) || []);
    let arr = this.photos().filter(p => {
      const v = this.vis(p);
      if (f === 'fav') return p.fav;
      if (f === 'sel') return sel.has(p.id);
      if (f === 'hi') return v && p.pjt.overall >= 70;
      if (f === 'mid') return v && p.pjt.overall >= 45 && p.pjt.overall < 70;
      if (f === 'lo') return v && p.pjt.overall < 45;
      if (f === 'eth') return v && (p.pjt.flags || []).length;
      return true;
    });
    if (this.st.mist) arr = arr.filter(p => this.vis(p) && p.an.notes.concat(p.pjt.extra || []).some(n => !n[0] && n[2] === this.st.mist));
    const s = this.st.sort, key = {
      new: p => -Date.parse(p.created), old: p => Date.parse(p.created), score: p => -p.pjt.overall, tech: p => -p.pjt.T, jour: p => -p.pjt.J,
      tv: p => p.cam.tv, focal: p => p.cam.focal, iso: p => p.cam.iso,
    }[s] || (p => 0);
    return arr.sort((a, b) => key(a) - key(b));
  },
  tabs() {
    const mode = Trainer.sess ? Trainer.sess.mode : 'free';
    const work = mode === 'assignment' ? 'Assignment' : mode === 'guided' ? 'Drills' : 'Assignment';
    return [['photos', 'Photos'], ['sheet', 'Contact sheet'], ['work', work], ['notebook', 'Notebook'], ['skills', 'Skills'], ['export', 'Export']];
  },
  render() {
    if (!this.isOpen()) return;
    this.el.querySelector('#pjt-tabs').innerHTML = this.tabs().map(([k, n]) => `<button class="pjt-btn ${this.st.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('');
    const body = this.el.querySelector('#pjt-gbody');
    const fn = { photos: 'renderPhotos', sheet: 'renderSheet', work: 'renderWork', notebook: 'renderNotebook', skills: 'renderSkills', export: 'renderExport' }[this.st.tab];
    body.innerHTML = this[fn]();
    if (this.st.tab === 'skills') this.fillSkills();
  },
  card(p, dense) {
    const v = this.vis(p), sel = ((Trainer.sess && Trainer.sess.selected) || []).includes(p.id), cmp = this.st.cmp.includes(p.id);
    return `<button class="pjt-card ${p.cam.vert ? 'vert' : ''} ${sel ? 'sel' : ''} ${cmp ? 'cmp' : ''}" data-p="${p.id}" aria-label="Frame ${p.frame}">
<img src="${UI.url(p)}" alt="" loading="lazy">${v ? `<span class="bd ${UI.scoreCls(p.pjt.overall)}">${p.pjt.overall}${dense ? '' : `<small>T${p.pjt.T} J${p.pjt.J}</small>`}</span>` : ''}
<span class="fl">${p.fav ? '<span class="m">★</span>' : ''}${sel ? '<span class="g">✓</span>' : ''}${v && (p.pjt.flags || []).length ? '<span class="b">⚠</span>' : ''}</span>
<span class="mt"><span>#${p.frame}${dense ? '' : ' · ' + U.fmtSS(p.cam.tv) + ' · ' + U.fmtAv(p.cam.av) + ' · ISO ' + p.cam.iso}</span><span>${dense ? U.fmtSS(p.cam.tv) : p.cam.focal + 'mm'}</span></span></button>`;
  },
  mistakes(arr) {
    const cnt = {};
    for (const p of arr) { if (!this.vis(p)) continue; const seen = new Set(); for (const n of p.an.notes.concat(p.pjt.extra || [])) if (!n[0] && !seen.has(n[2])) { seen.add(n[2]); cnt[n[2]] = (cnt[n[2]] || 0) + 1; } }
    return Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5);
  },
  renderPhotos() {
    const all = this.photos(), arr = this.filtered();
    const opt = (k, v, n) => `<option value="${v}" ${this.st[k] === v ? 'selected' : ''}>${n}</option>`;
    const hidden = Trainer.sess && !this.vis({ session: Trainer.sess.id });
    const mist = this.mistakes(all);
    let h = `<div class="pjt-bar"><select class="pjt-in" data-k="scope" aria-label="Which photos">${opt('scope', 'session', 'This session')}${opt('scope', 'all', 'All sessions here')}</select>
<select class="pjt-in" data-k="filter" aria-label="Filter">${opt('filter', 'all', 'All frames')}${opt('filter', 'fav', 'Favorites')}${opt('filter', 'sel', 'Selected for submission')}${hidden ? '' : opt('filter', 'hi', 'Score 70+') + opt('filter', 'mid', 'Score 45–69') + opt('filter', 'lo', 'Score under 45') + opt('filter', 'eth', 'Ethics or rule problems')}</select>
<select class="pjt-in" data-k="sort" aria-label="Sort">${opt('sort', 'new', 'Newest first')}${opt('sort', 'old', 'Oldest first')}${hidden ? '' : opt('sort', 'score', 'Overall score') + opt('sort', 'tech', 'Technical score') + opt('sort', 'jour', 'Journalistic score')}${opt('sort', 'tv', 'Shutter: fastest first')}${opt('sort', 'focal', 'Focal length')}${opt('sort', 'iso', 'ISO')}</select>
<button class="pjt-btn ${this.st.cmpMode ? 'on' : ''}" data-a="cmpmode">${this.st.cmpMode ? `Pick 2 to compare (${this.st.cmp.length}/2)` : 'Compare two'}</button>
<span class="pjt-note">${arr.length} of ${all.length} frames${DB.ok ? '' : ' · <span class="m">Not saved: this browser refused storage, so photos last until you leave.</span>'}</span></div>`;
    if (hidden) h += `<p class="pjt-note">Advanced assignment: scores and notes appear after you submit. Settings for every frame are below.</p>`;
    else if (mist.length) h += `<div class="pjt-note">Recurring problems in these frames (tap to see them):</div><div class="pjt-mist">${mist.map(([k, n]) => `<button data-mist="${k}" class="${this.st.mist === k ? 'on' : ''}">${CAT_NAME[k] || k} · ${n}</button>`).join('')}${this.st.mist ? '<button data-mist="">Clear</button>' : ''}</div>`;
    if (!all.length) return h + `<p class="pjt-empty">No photos yet. Raise the camera (R or right-click) and hold the shutter (click or Space). Every frame is saved here${DB.ok ? ', and stays after you reload' : ''}.</p>`;
    if (!arr.length) return h + '<p class="pjt-empty">No frames match this filter.</p>';
    return h + `<div class="pjt-grid">${arr.map(p => this.card(p)).join('')}</div>`;
  },
  renderSheet() {
    const arr = this.photos().sort((a, b) => a.simT - b.simT || a.frame - b.frame);
    const asg = Trainer.sess && Trainer.sess.mode === 'assignment' && !Trainer.sess.submitted;
    const n = ((Trainer.sess && Trainer.sess.selected) || []).length;
    return `<div class="pjt-bar"><span class="pjt-note">${arr.length} frames in shooting order. ${asg ? `Tap a frame to select or unselect it for submission (${n} selected). Open the full view from the Photos tab.` : 'Tap a frame to open it.'}</span></div>
${arr.length ? `<div class="pjt-grid dense" data-sheet="${asg ? 1 : 0}">${arr.map(p => this.card(p, true)).join('')}</div>` : '<p class="pjt-empty">No frames yet.</p>'}`;
  },
  // ---- assignment / drills / free practice ----
  renderWork() {
    const s = Trainer.sess;
    if (!s) return '<p class="pjt-empty">Start the trainer first.</p>';
    if (s.mode === 'guided') return this.renderDrills();
    if (s.mode !== 'assignment') return `<p class="pjt-empty">You’re in free practice. To shoot a graded assignment, reload this trainer and choose <b>Assignment</b> on the start screen.</p><p class="pjt-note">The coverage your frames reached in this session:</p>${this.coverHTML(this.photos(), null)}${this.shotListHTML()}`;
    const cfg = s.cfg, brief = Trainer.brief, vis = this.vis({ session: s.id }), photos = Trainer.photos;
    const sel = s.selected.map(id => photos.find(p => p.id === id)).filter(Boolean);
    const left = Trainer.timeLeft();
    let h = `<div class="pjt-ev"><b style="font:700 20px 'Barlow Condensed',sans-serif">${U.esc(brief.slug)}</b><p style="margin:6px 0">${U.esc(brief.brief)}</p>
<p class="pjt-note">Deliver ${cfg.submit} frames with ${cfg.required.length} kinds of coverage (${cfg.required.map(k => COVER[k].n).join(', ')})${cfg.beats ? ` and at least ${cfg.beats} story moments from the shot list` : ''}. Captions required. ${left == null ? 'No time limit.' : left > 0 ? `${U.mmss(left)} left.` : '<span class="b">Time is up: select, caption and submit.</span>'} Pass mark ${cfg.pass}.${cfg.ethicsFail ? ' A rule, privacy or safety problem in a selected frame fails the assignment.' : ''}</p></div>`;
    if (s.submitted && s.evaluation) h += this.evalHTML(s, sel);
    h += `<div class="pjt-h3">Coverage checklist</div>${vis ? this.coverHTML(sel, cfg.required, true) : `<p class="pjt-note">Advanced: the checklist is graded when you submit. Required: ${cfg.required.map(k => `<b>${COVER[k].n}</b> (${COVER[k].d.toLowerCase()})`).join('; ')}.</p>`}`;
    if (vis) h += this.shotListHTML();
    h += `<div class="pjt-h3">Your selection (${sel.length}/${cfg.submit})</div>`;
    if (!sel.length) h += '<p class="pjt-note">Select frames from the Contact sheet tab, or open a photo and press “Select for submission”.</p>';
    for (const [i, p] of sel.entries()) {
      const cap = s.captions[p.id] || '';
      const cr = vis ? Captions.check(cap, p, s, brief) : null;
      h += `<div class="pjt-pick"><div><img src="${UI.url(p)}" alt="Frame ${p.frame}"><div class="pjt-note">#${p.frame} · ${U.fmtSS(p.cam.tv)} · ${U.fmtAv(p.cam.av)} · ${p.cam.focal}mm${vis ? ` · <b class="${UI.scoreCls(p.pjt.overall)}">${p.pjt.overall}</b>` : ''}</div>
${s.submitted ? '' : `<div class="pjt-seg"><button class="pjt-btn" data-mv="${p.id}:-1" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="pjt-btn" data-mv="${p.id}:1" ${i < sel.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button><button class="pjt-btn" data-unsel="${p.id}">Remove</button></div>`}</div>
<div><label class="pjt-note" for="cap-${p.id}">Caption${U.isName(p.an.subject) ? ` · in your notebook as “${U.esc(p.an.subject)}”` : ''}</label>
<textarea class="pjt-in" id="cap-${p.id}" data-cap="${p.id}" ${s.submitted ? 'readonly' : ''} placeholder="Who is doing what, where and when, then a sentence of context.">${U.esc(cap)}</textarea>
<div data-capres="${p.id}">${cr ? this.capHTML(cr) : ''}</div></div></div>`;
    }
    if (!s.submitted) {
      const st = Settings.student();
      h += `<div class="pjt-h3">Submit</div><div class="pjt-bar"><label class="pjt-note" for="pjt-name">Your name</label><input class="pjt-in" id="pjt-name" data-name="1" style="max-width:260px" value="${U.esc(s.student || st.name || '')}" placeholder="Name for the report">
${this.st.sub ? `<button class="pjt-btn pri" data-a="submit2">Confirm: submit ${sel.length} frames</button><button class="pjt-btn" data-a="subcancel">Cancel</button><span class="pjt-note">You can’t change the selection or captions after this.</span>` : `<button class="pjt-btn pri" data-a="submit" ${sel.length ? '' : 'disabled'}>Submit assignment</button>`}</div>`;
    }
    return h;
  },
  // The trainer's own shot list, ticked by any frame this session that shows it and scores 65+.
  shotListHTML() {
    const s = Trainer.sess, arr = Trainer.photos.filter(p => s && p.session === s.id && this.vis(p) && p.pjt.overall >= 65);
    const items = Object.entries(Trainer.labels);
    if (!items.length) return '';
    return `<div class="pjt-h3">Shot list</div><p class="pjt-note">Frames that score 65 or more tick an item off.</p><ul class="nt">${items.map(([k, n]) => { const p = arr.find(q => (q.an.tags || []).includes(k)); return `<li class="${p ? 'ok' : 'no'}">${U.esc(n)}${p ? ` <span class="dim">· frame #${p.frame}</span>` : ''}</li>`; }).join('')}</ul>`;
  },
  capHTML(cr) { return `<p class="pjt-note">Caption check: <b class="${UI.scoreCls(cr.score)}">${cr.score}</b>/100 · ${cr.words} words · automated checklist; your editor or instructor makes the final call.</p><ul class="nt">${cr.items.map(i => `<li class="${i[0] ? 'ok' : 'no'}">${U.esc(i[1])}</li>`).join('')}</ul>`; },
  coverHTML(photos, required, selection) {
    const req = required || COVER_KEYS;
    const usable = selection ? photos.filter(p => !Coverage.duplicates(photos).has(p.id)) : photos;
    const m = selection ? Coverage.match(req, usable) : Object.fromEntries(req.map(k => [k, (photos.find(p => this.vis(p) && (p.pjt.types || []).includes(k)) || {}).id || null]));
    return `<div class="pjt-cv">${req.map(k => { const p = m[k] && Trainer.photos.find(q => q.id === m[k]); return `<div class="${p ? 'ok' : ''}">${p ? `<img src="${UI.url(p)}" alt="">` : '<span style="width:64px;text-align:center;font-size:22px" aria-hidden="true">—</span>'}<span><b>${p ? '✓ ' : ''}${COVER[k].n}</b>${p ? `Frame #${p.frame}` : U.esc(COVER[k].tip)}</span></div>`; }).join('')}</div>`;
  },
  evalHTML(s, sel) {
    const e = s.evaluation;
    return `<div class="pjt-ev"><div class="pjt-big ${e.pass ? 'g' : 'b'}">${e.total}<small>/100 · ${e.pass ? 'Pass' : 'Not yet'} (pass mark ${e.passMark})</small></div>
<div class="pjt-meter"><span>Coverage</span><i><b style="width:${e.cover}%"></b></i><span>${e.cover}</span></div>
<div class="pjt-meter"><span>Photo quality</span><i><b style="width:${e.quality}%"></b></i><span>${e.quality}</span></div>
<div class="pjt-meter"><span>Captions</span><i><b style="width:${e.captions}%"></b></i><span>${e.captions}</span></div>
<div class="pjt-meter"><span>Variety</span><i><b style="width:${e.variety}%"></b></i><span>${e.variety}</span></div>
<p class="pjt-note">${e.positions} shooting positions · ${e.focalBins} focal ranges · story moments: ${e.beats.length ? e.beats.map(b => U.esc(Trainer.labels[b] || b)).join(', ') : 'none'}</p>
<div class="pjt-h3">Editor’s notes</div><ul class="nt">${e.notes.map(n => `<li class="${n[0] ? 'ok' : 'no'}">${U.esc(n[1])}</li>`).join('')}</ul>
<div class="pjt-bar"><button class="pjt-btn pri" data-x="pkg">Export submission package (.json)</button><button class="pjt-btn" data-x="report">Export report (.html)</button><button class="pjt-btn" data-x="sheet">Export contact sheet (.jpg)</button></div><div id="pjt-xout"></div></div>`;
  },
  renderDrills() {
    const s = Trainer.sess, list = Drills.list(Trainer.id), d = s.drills || (s.drills = { idx: 0, done: {} });
    const cur = list[d.idx] || null, last = Trainer.photos.filter(p => p.session === s.id).slice(-1)[0];
    let h = '';
    if (cur) h += `<div class="pjt-ev"><b style="font:700 20px 'Barlow Condensed',sans-serif">Drill ${d.idx + 1} of ${list.length}: ${cur.n}</b><p style="margin:6px 0">${U.esc(cur.lesson)}</p>${last ? `<p class="pjt-note">Your last frame (#${last.frame}): ${U.esc(Trainer.drillWhy(cur, last))}</p>` : ''}<div class="pjt-bar"><button class="pjt-btn" data-drill="${d.idx + 1}">Skip this drill</button></div></div>`;
    else h += '<div class="pjt-ev"><b>All drills done.</b> Try an assignment next: reload the trainer and choose Assignment.</div>';
    h += `<div class="pjt-h3">All drills</div><ul class="nt">${list.map((x, i) => `<li class="${d.done[x.id] ? 'ok' : 'no'}"><button class="pjt-btn" data-drill="${i}" style="min-height:30px">${i === d.idx ? '▶ ' : ''}${x.n}</button> ${d.done[x.id] ? `<span class="dim">done on frame #${(Trainer.photos.find(p => p.id === d.done[x.id]) || {}).frame || '?'}</span>` : ''}</li>`).join('')}</ul>`;
    return h;
  },
  renderNotebook() {
    const s = Trainer.sess, nb = (s && s.notebook) || [];
    const f = this.st.nbk || 'all';
    const rows = nb.filter(e => f === 'all' || e.k === f).slice().reverse();
    return `<p class="pjt-note">Facts you gathered: the desk’s brief, what was said or announced while you were there, the scoreboard or agenda, and who you identified in frame. Captions are checked against this. Add your own reporting with its source.</p>
<div class="pjt-bar"><select class="pjt-in" data-k="nbk" aria-label="Show">${[['all', 'Everything'], ...Object.entries(NB_KIND)].map(([k, n]) => `<option value="${k}" ${f === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
<div class="pjt-bar" style="align-items:flex-start"><input class="pjt-in" id="pjt-nbt" placeholder="What you learned (a name, a score, a quote)" style="flex:2 1 260px"><input class="pjt-in" id="pjt-nbs" placeholder="Source (who told you, or what you read)" style="flex:1 1 200px"><button class="pjt-btn" data-a="nbadd">Add to notebook</button></div>
${rows.length ? rows.map(e => `<div class="pjt-nb"><span class="dim">${U.mmss(e.t)}</span><span>${U.esc(e.x)}<small>${U.esc(NB_KIND[e.k] || e.k)}${e.k === 'student' ? ' · source: ' + U.esc(e.s) : ''}</small></span></div>`).join('') : '<p class="pjt-empty">Nothing in your notebook yet.</p>'}`;
  },
  renderSkills() { return '<p class="pjt-note">Working out your skills from every frame in this browser…</p><div id="pjt-skills"></div>'; },
  async fillSkills() {
    const box = this.el.querySelector('#pjt-skills'); if (!box) return;
    const [photos, sessions] = await Promise.all([DB.all('photos'), DB.all('sessions')]);
    box.parentNode.querySelector('.pjt-note').textContent = `Based on ${photos.length} frames and ${sessions.filter(s => s.evaluation).length} submitted assignments in this browser. Levels show once there are at least ${MIN_N} relevant frames.`;
    box.innerHTML = skillsHTML(photos, sessions, Trainer.id);
  },
  renderExport() {
    const s = Trainer.sess, sel = (s && s.selected) || [], fav = this.photos().filter(p => p.fav), n = this.photos().length;
    return `<p class="pjt-note">Exports run without an account or server. Where this page can save files, each one asks you to confirm. Where it can’t, you get a Copy button (paste into a text file or your class’s hand-in) or an image to right-click / long-press and save.</p>
<div class="pjt-h3">Photos with their settings and scores</div><div class="pjt-bar">
<button class="pjt-btn" data-x="pkg-sel" ${sel.length ? '' : 'disabled'}>Selected (${sel.length}) as .json</button>
<button class="pjt-btn" data-x="pkg-fav" ${fav.length ? '' : 'disabled'}>Favorites (${fav.length}) as .json</button>
<button class="pjt-btn" data-x="pkg-all" ${n ? '' : 'disabled'}>This session (${n}) as .json</button></div>
<div class="pjt-h3">Contact sheet and report</div><div class="pjt-bar">
<button class="pjt-btn" data-x="sheet-all" ${n ? '' : 'disabled'}>Contact sheet of this session (.jpg)</button>
<button class="pjt-btn" data-x="report" ${s && s.mode === 'assignment' ? '' : 'disabled'}>Assignment report (.html)</button>
<button class="pjt-btn" data-x="copy" ${n ? '' : 'disabled'}>Copy metadata (no images)</button></div>
<div id="pjt-xout"></div>`;
  },
  // ---- viewer ----
  openView(id) {
    const p = Trainer.photos.find(q => q.id === id); if (!p) return;
    this.st.view = id; this.st.del = null;
    this.viewEl.classList.add('open');
    const img = this.viewEl.querySelector('img');
    img.onload = () => this.drawOverlay();
    img.src = UI.url(p, true);
    this.renderView();
  },
  closeView() { if (this.viewEl) this.viewEl.classList.remove('open'); this.st.view = null; },
  step(d) {
    const arr = this.st.tab === 'sheet' ? this.photos().sort((a, b) => a.simT - b.simT) : this.filtered();
    const i = arr.findIndex(p => p.id === this.st.view);
    const n = arr[U.clamp(i + d, 0, arr.length - 1)];
    if (n && n.id !== this.st.view) this.openView(n.id);
  },
  renderView() {
    const p = Trainer.photos.find(q => q.id === this.st.view); if (!p) return this.closeView();
    const v = this.vis(p), s = Trainer.sess, asg = s && s.mode === 'assignment' && !s.submitted && p.session === s.id;
    const sel = asg && s.selected.includes(p.id), c = p.cam;
    this.viewEl.querySelector('.pjt-vnav').innerHTML = `<button class="pjt-btn" data-a="vclose">✕ Back</button><button class="pjt-btn" data-a="prev">‹ Prev</button><button class="pjt-btn" data-a="next">Next ›</button>
<button class="pjt-btn ${p.fav ? 'on' : ''}" data-a="fav">★ ${p.fav ? 'Favorite' : 'Favorite'} <span class="dim">F</span></button>${asg ? `<button class="pjt-btn ${sel ? 'on' : ''}" data-a="sel">✓ ${sel ? 'Selected' : 'Select for submission'}</button>` : ''}
${v ? `<button class="pjt-btn ${this.st.overlay ? 'on' : ''}" data-a="ovl">Overlay</button>` : ''}<button class="pjt-btn" data-a="cmpthis">Compare…</button>
${this.st.del === p.id ? `<button class="pjt-btn pri" data-a="del2">Delete frame #${p.frame} for good</button><button class="pjt-btn" data-a="delno">Keep</button>` : '<button class="pjt-btn" data-a="del">Delete</button>'}`;
    const pj = p.pjt;
    this.viewEl.querySelector('.inf').innerHTML = `${v ? `<div class="pjt-big ${UI.scoreCls(pj.overall)}">${pj.overall}<small>/100 overall</small></div>
<div class="pjt-meter"><span>Technical</span><i><b style="width:${pj.T}%"></b></i><span>${pj.T}</span></div>
<div class="pjt-meter"><span>Journalistic</span><i><b style="width:${pj.J}%"></b></i><span>${pj.J}</span></div>
<p class="pjt-note">Weighted ${Trainer.cfgW()}.${(pj.flags || []).length ? ' Capped at 50: ethics or rule problem.' : ''}</p>` : '<p class="pjt-note">Scores and notes appear after you submit (Advanced).</p>'}
<p class="pjt-exif">Frame #${p.frame} · ${U.dateShort(p.created)} · game time ${U.mmss(p.simT)}<br>${U.fmtSS(c.tv)} · ${U.fmtAv(c.av)} · ISO ${c.iso}${c.isoAuto ? ' (auto)' : ''} · ${c.focal}mm · ${U.esc(c.lensName || c.lens)}<br>${U.esc(c.mode)} · ${U.esc(c.af || '')} · ${{ EVAL: 'Evaluative', PART: 'Partial', SPOT: 'Spot', CW: 'Center-weighted' }[c.meter] || c.meter || ''}<br>${{ MECH: 'Mechanical', EFCS: 'EFCS', ELEC: 'Electronic' }[c.shut] || c.shut} shutter · WB ${c.wbK ? Math.round(c.wbK) + 'K' : '—'}${p.scene.K ? ` (scene ≈ ${Math.round(p.scene.K / 100) * 100} K)` : ''} · scene EV ${p.scene.ev != null ? U.r1(p.scene.ev) : '—'}<br>${U.esc(c.posture || '')}${c.hold ? ', ' + U.esc(c.hold) : ''} · focus at ${p.an.geo && p.an.geo.fd ? p.an.geo.fd + ' m' : '—'} · subject: ${U.esc(p.an.subject || '—')}${p.an.geo && p.an.geo.subj ? ` at ${p.an.geo.subj.d} m` : ''}</p>
${v ? `<p class="pjt-tags">${(p.an.tags || []).map(t => `<span>${U.esc(Trainer.labels[t] || t)}</span>`).join('')}${(pj.types || []).map(k => `<span class="cv" title="${U.esc(COVER[k].d)}">${COVER[k].n}</span>`).join('')}<span class="cv">${{ wide: 'Wide shot', full: 'Full figure', medium: 'Medium shot', tight: 'Tight shot', detail: 'Detail', none: 'No main subject' }[pj.scale] || ''}</span></p>${UI.notesHTML(p)}` : ''}
${p.an.geo && p.an.geo.bg && v ? `<p class="pjt-note">Background: people ${p.an.geo.bg.d} m away are blurred about ${p.an.geo.bg.px} px at this aperture and focus.</p>` : ''}
<p class="pjt-note">Right-click or long-press the photo to save it.</p>`;
    this.drawOverlay();
  },
  drawOverlay() {
    const p = Trainer.photos.find(q => q.id === this.st.view); if (!p) return;
    const img = this.viewEl.querySelector('img'), cv = this.viewEl.querySelector('canvas');
    const w = img.clientWidth, h = img.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = w * dpr; cv.height = h * dpr; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    if (!this.st.overlay || !this.vis(p) || !p.an.geo) return;
    const X = x => (x + 1) / 2 * w, Y = y => (1 - y) / 2 * h;
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1;
    for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(w * i / 3, 0); g.lineTo(w * i / 3, h); g.moveTo(0, h * i / 3); g.lineTo(w, h * i / 3); g.stroke(); }
    g.font = '600 13px "Barlow Condensed", sans-serif';
    for (const b of p.an.geo.boxes || []) {
      const top = Y(b.top), bot = Y(b.bot), hh = Math.abs(bot - top), bw = hh * 0.34 * (p.cam.vert ? 1 : 1);
      g.strokeStyle = b.s ? '#3fdc5f' : b.face ? 'rgba(74,163,255,.85)' : 'rgba(255,255,255,.4)'; g.lineWidth = b.s ? 2.5 : 1.5;
      g.strokeRect(X(b.x) - bw / 2, top, bw, hh);
      if (b.s || b.face) { g.fillStyle = 'rgba(0,0,0,.7)'; const t = (b.s ? 'Subject: ' : '') + (b.name || ''); const tw = g.measureText(t).width; g.fillRect(X(b.x) - bw / 2, Math.max(0, top - 18), tw + 8, 17); g.fillStyle = '#fff'; g.fillText(t, X(b.x) - bw / 2 + 4, Math.max(13, top - 5)); }
    }
  },
  // ---- events ----
  onClick(e) {
    const t = e.target.closest('button,[data-p]'); if (!t) return;
    const d = t.dataset, s = Trainer.sess;
    if (d.tab) { this.st.tab = d.tab; this.st.sub = false; return this.render(); }
    if (d.mist != null) { this.st.mist = d.mist || null; return this.render(); }
    if (d.p) {
      if (this.st.cmpMode && this.st.tab === 'photos') {
        const i = this.st.cmp.indexOf(d.p); if (i >= 0) this.st.cmp.splice(i, 1); else this.st.cmp.push(d.p);
        if (this.st.cmp.length === 2) return this.showCompare();
        return this.render();
      }
      const sheet = t.closest('[data-sheet="1"]');
      if (sheet && s) { Trainer.toggleSel(d.p); return this.render(); }
      return this.openView(d.p);
    }
    if (d.drill != null) { Trainer.setDrill(+d.drill); return this.render(); }
    if (d.mv) { const [id, dir] = d.mv.split(':'); const a = s.selected, i = a.indexOf(id), j = i + +dir; if (i >= 0 && j >= 0 && j < a.length) { [a[i], a[j]] = [a[j], a[i]]; Trainer.saveSess(); } return this.render(); }
    if (d.unsel) { Trainer.toggleSel(d.unsel); return this.render(); }
    if (d.x) return this.doExport(d.x, t);
    const p = Trainer.photos.find(q => q.id === this.st.view);
    switch (d.a) {
      case 'close': return this.close();
      case 'cmpmode': this.st.cmpMode = !this.st.cmpMode; this.st.cmp = []; return this.render();
      case 'vclose': return this.closeView();
      case 'prev': return this.step(-1);
      case 'next': return this.step(1);
      case 'fav': return this.toggleFav(this.st.view);
      case 'sel': Trainer.toggleSel(this.st.view); this.renderView(); return this.render();
      case 'ovl': this.st.overlay = !this.st.overlay; return this.renderView();
      case 'cmpthis': this.closeView(); this.st.tab = 'photos'; this.st.cmpMode = true; this.st.cmp = p ? [p.id] : []; return this.render();
      case 'del': this.st.del = this.st.view; return this.renderView();
      case 'delno': this.st.del = null; return this.renderView();
      case 'del2': { const id = this.st.view; this.step(1); if (this.st.view === id) this.step(-1); if (this.st.view === id) this.closeView(); Trainer.deletePhoto(id).then(() => { if (this.st.view) this.renderView(); this.render(); }); return; }
      case 'submit': this.st.sub = true; return this.render();
      case 'subcancel': this.st.sub = false; return this.render();
      case 'submit2': this.st.sub = false; Trainer.submit(); return this.render();
      case 'nbadd': {
        const tx = this.el.querySelector('#pjt-nbt'), sr = this.el.querySelector('#pjt-nbs');
        if (!tx.value.trim()) { tx.focus(); return; }
        if (!sr.value.trim()) { UI.msg('Add the source: who told you, or what you read.'); sr.focus(); return; }
        Notebook.add(s, 'student', tx.value, sr.value.trim()); Trainer.saveSess(); return this.render();
      }
      case 'cmpclose': this.st.cmp = []; return this.render();
      case 'copylast': {
        if (!this._last) return;
        navigator.clipboard.writeText(this._last.txt).then(() => UI.msg('Copied. Paste it into ' + this._last.name + '.'), () => UI.msg('Copy refused here. Try again from a desktop browser.'));
        return;
      }
    }
  },
  onChange(e) {
    const k = e.target.dataset.k;
    if (k) { this.st[k] = e.target.value; if (k === 'scope' || k === 'filter') this.st.mist = null; this.render(); }
  },
  onInput(e) {
    const id = e.target.dataset.cap, s = Trainer.sess;
    if (id && s && !s.submitted) {
      s.captions[id] = e.target.value; Trainer.saveSess();
      const p = Trainer.photos.find(q => q.id === id), box = this.el.querySelector(`[data-capres="${id}"]`);
      if (p && box && this.vis(p)) { clearTimeout(this._capT); this._capT = setTimeout(() => { box.innerHTML = this.capHTML(Captions.check(e.target.value, p, s, Trainer.brief)); }, 350); }
    }
    if (e.target.dataset.name && s) { s.student = e.target.value; Settings.setStudent({ name: e.target.value }); Trainer.saveSess(); }
  },
  toggleFav(id) { const p = Trainer.photos.find(q => q.id === id); if (!p) return; p.fav = !p.fav; DB.put('photos', p); if (this.st.view) this.renderView(); this.render(); },
  showCompare() {
    const [a, b] = this.st.cmp.map(id => Trainer.photos.find(p => p.id === id));
    if (!a || !b) return;
    const v = this.vis(a) && this.vis(b);
    const row = (n, fa, fb) => `<tr><td>${n}</td><td>${fa}</td><td>${fb}</td></tr>`;
    const tbl = `<table><tr><td></td><td><b>#${a.frame}</b></td><td><b>#${b.frame}</b></td></tr>
${v ? row('Overall', a.pjt.overall, b.pjt.overall) + row('Technical', a.pjt.T, b.pjt.T) + row('Journalistic', a.pjt.J, b.pjt.J) : ''}
${row('Shutter', U.fmtSS(a.cam.tv), U.fmtSS(b.cam.tv))}${row('Aperture', U.fmtAv(a.cam.av), U.fmtAv(b.cam.av))}${row('ISO', a.cam.iso, b.cam.iso)}${row('Focal length', a.cam.focal + 'mm', b.cam.focal + 'mm')}
${row('Exposure error', (a.an.evErr >= 0 ? '+' : '') + U.r1(a.an.evErr) + ' EV', (b.an.evErr >= 0 ? '+' : '') + U.r1(b.an.evErr) + ' EV')}${row('Subject', U.esc(a.an.subject), U.esc(b.an.subject))}
${v ? row('Shot', a.pjt.scale, b.pjt.scale) + row('Coverage', a.pjt.types.map(k => COVER[k].n).join(', ') || '—', b.pjt.types.map(k => COVER[k].n).join(', ') || '—') : ''}</table>`;
    const body = this.el.querySelector('#pjt-gbody');
    body.innerHTML = `<div class="pjt-bar"><button class="pjt-btn" data-a="cmpclose">‹ Back to photos</button><span class="pjt-note">Side by side. Differences in settings explain differences in the frames.</span></div>
<div class="pjt-cmp"><div><img src="${UI.url(a, true)}" alt="Frame ${a.frame}"></div><div><img src="${UI.url(b, true)}" alt="Frame ${b.frame}"></div></div>${tbl}
${v ? `<div class="pjt-cmp"><div>${UI.notesHTML(a)}</div><div>${UI.notesHTML(b)}</div></div>` : ''}`;
  },
  async doExport(kind, btn) {
    const s = Trainer.sess, out = this.el.querySelector('#pjt-xout');
    const show = Trainer.visible({ session: s && s.id });
    const ids = kind === 'pkg-fav' ? this.photos().filter(p => p.fav).map(p => p.id) : kind === 'pkg-all' || kind === 'sheet-all' || kind === 'copy' ? this.photos().sort((a, b) => a.simT - b.simT).map(p => p.id) : (s.selected || []);
    const name = (s.student || Settings.student().name || 'student'), base = `${Exporter.slug(Trainer.id)}-${Exporter.slug(name)}-${new Date().toISOString().slice(0, 10)}`;
    const old = btn.textContent; btn.disabled = true; btn.textContent = 'Preparing…';
    const done = r => {
      btn.disabled = false; btn.textContent = old;
      if (r.ok && r.via === 'browser' && out && r.fallback) { UI.msg('File sent to your browser’s downloads.'); out.innerHTML = '<p class="pjt-note">If nothing downloaded (some embedded pages block downloads), use this instead:</p>' + r.fallback.replace(/^<p class="pjt-note">[^<]*(<b>[^<]*<\/b>[^<]*)?<\/p>/, ''); }
      else if (r.ok) UI.msg('File handed to your browser.');
      else if (r.why === 'declined') UI.msg('Download cancelled.');
      else if (r.why === 'unavailable' && out) out.innerHTML = r.fallback || '<p class="pjt-note">Downloads aren’t available in this view.</p>';
      else UI.msg('Couldn’t save: ' + (r.msg || r.why));
    };
    try {
      if (kind === 'copy') {
        const pkg = await Exporter.package(s, Trainer.photos, { ids, images: false, showScores: show, student: name });
        const txt = JSON.stringify(pkg, null, 1);
        try { await navigator.clipboard.writeText(txt); btn.disabled = false; btn.textContent = old; UI.msg('Metadata copied.'); }
        catch (e) { btn.disabled = false; btn.textContent = old; if (out) out.innerHTML = `<p class="pjt-note">Copy refused here. Select the text below and copy it.</p><div class="pjt-out">${U.esc(txt)}</div>`; }
        return;
      }
      if (kind.startsWith('pkg')) {
        const pkg = await Exporter.package(s, Trainer.photos, { ids, images: true, showScores: show, student: name });
        const txt = JSON.stringify(pkg);
        const r = await Exporter.save(base + '.json', new Blob([txt], { type: 'application/json' }));
        this._last = { txt, name: base + '.json' };
        r.fallback = `<p class="pjt-note">Saving files isn’t available in this view. Copy the package (${(txt.length / 1048576).toFixed(1)} MB, photos included) and paste it into a text file named <b>${U.esc(base)}.json</b>, or into your class’s hand-in.</p><button class="pjt-btn pri" data-a="copylast">Copy package</button>`;
        return done(r);
      }
      if (kind.startsWith('sheet')) {
        const arr = ids.map(id => Trainer.photos.find(p => p.id === id)).filter(Boolean);
        const blob = await Exporter.contactSheet(arr, `${(TBYID[Trainer.id] || {}).name || Trainer.id} · ${name}`, show);
        const r = await Exporter.save(base + '-contact-sheet.jpg', blob);
        if ((!r.ok && r.why === 'unavailable') || r.via === 'browser') { const u = URL.createObjectURL(blob); r.fallback = `<p class="pjt-note">Downloads aren’t available here: right-click or long-press the sheet to save it.</p><img src="${u}" alt="Contact sheet" style="max-width:100%">`; }
        return done(r);
      }
      if (kind === 'report') {
        const [photos, sessions] = await Promise.all([DB.all('photos'), DB.all('sessions')]);
        const html = await Exporter.report(s, Trainer.photos, { ids: s.selected.length ? s.selected : ids, showScores: show, student: name, brief: Trainer.brief, skills: Skills.compute(photos, sessions) });
        const r = await Exporter.save(base + '-report.html', new Blob([html], { type: 'text/html' }));
        this._last = { txt: html, name: base + '-report.html' };
        r.fallback = `<p class="pjt-note">Saving files isn’t available in this view. Copy the report and paste it into a file named <b>${U.esc(base)}-report.html</b>. Preview:</p><button class="pjt-btn pri" data-a="copylast">Copy report HTML</button><iframe id="pjt-rprev" title="Report preview" sandbox style="width:100%;height:60vh;border:1px solid #333;background:#fff;margin-top:8px"></iframe>`;
        done(r);
        const fr = this.el.querySelector('#pjt-rprev'); if (fr) fr.srcdoc = html;
        return;
      }
    } catch (err) { console.warn(err); done({ ok: false, why: 'error', msg: err.message }); }
  },
};
PJT.gallery = Gallery;

function skillsHTML(photos, sessions, trainer) {
  const here = photos.filter(p => p.trainer === trainer);
  const a = Skills.compute(photos, sessions), h = trainer ? Skills.compute(here, sessions.filter(s => s.trainer === trainer)) : null;
  const got = Achieve.got();
  const bar = (k, v) => `<div class="pjt-sk"><span><b>${SKILLS.find(s => s[0] === k)[1]}</b><br><span class="pjt-note">${SKILLS.find(s => s[0] === k)[2]}</span></span><i><b style="width:${v.v || 0}%"></b></i><span>${v.v == null ? `<span class="dim">${v.n}/${MIN_N}</span>` : `<b>${v.v}</b> <span class="dim">${v.level}</span>`}</span></div>`;
  return `${h ? `<div class="pjt-h3">This trainer (${here.length} frames)</div>${SKILLS.map(s => bar(s[0], h[s[0]])).join('')}` : ''}
<div class="pjt-h3">All trainers (${photos.length} frames)</div>${SKILLS.map(s => bar(s[0], a[s[0]])).join('')}
<div class="pjt-h3">Achievements</div><div class="pjt-ach">${ACH.map(([k, n, d]) => `<div class="${got[k] ? 'got' : ''}"><b>${got[k] ? '✓ ' : ''}${n}</b><span class="pjt-note">${d}${got[k] ? ' · earned ' + U.dateShort(got[k]) : ''}</span></div>`).join('')}</div>`;
}

/* -------------------------------- StartPanel ------------------------------- */
const StartPanel = {
  choice: { mode: 'free', difficulty: 'intermediate', resume: null },
  mount(resumable) {
    const sw = document.querySelector('#start .sw'), go = document.getElementById('go');
    if (!sw || !go) return;
    UI.inject();
    const cfg = Trainer.cfg;
    this.choice = { mode: cfg.mode, difficulty: cfg.difficulty, resume: null };
    this.resumable = resumable || [];
    if (location.hash === '#continue' && this.resumable[0]) { this.choice.resume = this.resumable[0]; this.choice.mode = 'assignment'; this.choice.difficulty = this.resumable[0].difficulty; }
    this.el = U.h('<div class="pjt pjt-start"></div>');
    go.parentNode.insertBefore(this.el, go);
    this.el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.mode && !cfg.lock) { this.choice.mode = b.dataset.mode; this.choice.resume = null; }
      if (b.dataset.diff && !cfg.lock) { this.choice.difficulty = b.dataset.diff; this.choice.resume = null; }
      if (b.dataset.resume) { const s = this.resumable.find(x => x.id === b.dataset.resume); this.choice.resume = this.choice.resume === s ? null : s; if (s) { this.choice.mode = 'assignment'; this.choice.difficulty = s.difficulty; } }
      if (b.dataset.drop) { const s = this.resumable.find(x => x.id === b.dataset.drop); if (s) { s.abandoned = true; DB.put('sessions', s); this.resumable = this.resumable.filter(x => x !== s); if (this.choice.resume === s) this.choice.resume = null; } }
      this.render();
    });
    this.el.addEventListener('input', e => { if (e.target.dataset.name) Settings.setStudent({ name: e.target.value }); });
    go.addEventListener('click', () => Trainer.begin(this.choice));
    FS.init();
    const fsb = U.h(FS.button('pjt-btn pjt-fsgo'));
    go.insertAdjacentElement('afterend', fsb);
    this.render();
  },
  setResumable(list) {
    this.resumable = list || [];
    if (!this.el || Trainer.sess) return;
    if (location.hash === '#continue' && this.resumable[0] && !this.choice.resume) { this.choice.resume = this.resumable[0]; this.choice.mode = 'assignment'; this.choice.difficulty = this.resumable[0].difficulty; }
    this.render();
  },
  render() {
    const c = this.choice, cfg = Trainer.cfg, lock = cfg.lock, eff = Settings.eff(Object.assign({}, cfg, { mode: c.mode }), c.difficulty);
    const brief = Trainer.brief, st = Settings.student();
    const segB = (k, cur, items) => `<div class="pjt-seg">${Object.entries(items).map(([v, o]) => `<button class="pjt-btn ${cur === v ? 'on' : ''}" data-${k}="${v}" ${lock ? 'disabled' : ''}>${o.n}</button>`).join('')}</div>`;
    let h = `<div class="row"><span>Mode</span>${segB('mode', c.mode, MODES)}</div><div class="row"><span>Difficulty</span>${segB('diff', c.difficulty, DIFF)}</div>
<p class="pjt-note">${MODES[c.mode].d} ${DIFF[c.difficulty].d}${lock ? ' <b>Set by your instructor.</b>' : ''}</p>`;
    if (c.mode === 'assignment') {
      h += `<div class="pjt-brief"><b>${U.esc(brief.slug)}</b><p style="margin:4px 0">${U.esc(brief.brief)}</p>
<p class="pjt-note">Deliver ${cfg.submit} captioned frames covering: ${cfg.required.map(k => COVER[k].n).join(', ')}${cfg.beats ? `, plus ${cfg.beats} story moments from the shot list` : ''}. ${eff.limit ? `Time limit ${eff.limit} minutes.` : 'No time limit.'} Pass mark ${cfg.pass}.${cfg.lenses && cfg.lenses.length ? ' Lenses allowed: ' + cfg.lenses.map(id => (LENS_LIST.find(l => l[0] === id) || [id, id])[1]).join(', ') + '.' : ''}</p>
<div class="row"><span>Your name</span><input class="pjt-in" data-name="1" value="${U.esc(st.name || '')}" placeholder="For your report" style="max-width:280px"></div></div>`;
    }
    if (this.resumable.length) {
      h += `<div class="pjt-h3">Unfinished assignments here</div>${this.resumable.slice(0, 3).map(s => `<div class="pjt-bar"><button class="pjt-btn ${c.resume === s ? 'on' : ''}" data-resume="${s.id}">${c.resume === s ? '✓ Continue this one' : 'Continue'}</button><span class="pjt-note">Started ${U.dateShort(s.started)} · ${s.frames || 0} frames · ${U.mmss(s.elapsed || 0)} used · ${DIFF[s.difficulty] ? DIFF[s.difficulty].n : ''}</span><button class="pjt-btn" data-drop="${s.id}">Discard</button></div>`).join('')}`;
    }
    h += `<p class="pjt-note">${DB.ok ? 'Your photos, captions and progress are saved in this browser.' : 'This browser refused storage: photos will last only until you leave the page.'}</p>`;
    this.el.innerHTML = h;
  },
};

/* ----------------------------------- Hud ----------------------------------- */
const Hud = {
  el: null,
  mount() {
    if (this.el) return;
    UI.inject();
    this.el = U.h('<button id="pjt-hud" class="pjt" aria-label="Open assignment"></button>');
    document.body.appendChild(this.el);
    this.el.addEventListener('click', e => { e.stopPropagation(); try { Trainer.api.exitLock(); } catch (er) { /* ignore */ } Gallery.open('work'); });
    this.el.addEventListener('mousedown', e => e.stopPropagation());
  },
  update() {
    const s = Trainer.sess; if (!this.el || !s) return;
    this.el.style.display = 'block';
    const n = Trainer.photos.filter(p => p.session === s.id).length;
    let t = '';
    if (s.mode === 'assignment') {
      const left = Trainer.timeLeft(), vis = Trainer.visible({ session: s.id });
      const types = new Set(); Trainer.photos.filter(p => p.session === s.id).forEach(p => (p.pjt.types || []).forEach(k => types.add(k)));
      const have = s.cfg.required.filter(k => types.has(k)).length;
      t = `Assignment · ${s.submitted ? 'submitted' : left == null ? 'no time limit' : left > 0 ? U.mmss(left) + ' left' : 'time is up'} <span class="dim">·</span> ${vis ? `coverage ${have}/${s.cfg.required.length}` : 'coverage graded at submit'} <span class="dim">· ${s.selected.length}/${s.cfg.submit} selected · ${n} frames</span>`;
    } else if (s.mode === 'guided') {
      const list = Drills.list(Trainer.id), d = s.drills || { idx: 0 }, cur = list[d.idx];
      t = cur ? `Drill ${d.idx + 1}/${list.length}: ${cur.n} <span class="dim">· tap for the lesson</span>` : 'All drills done <span class="dim">· tap to review</span>';
    } else t = `Free practice <span class="dim">· ${DIFF[s.difficulty].n} · ${n} frames</span>`;
    this.el.innerHTML = t;
    const top = document.getElementById('top');
    if (top) { const r = top.getBoundingClientRect(); if (r.height) this.el.style.top = Math.round(r.bottom + 6) + 'px'; }
  },
};


/* ------------------------- Friendlier trainer screens ------------------------ */
// Layout fixes for the trainer's own overlay (no trainer code changes): camera-strip labels
// that were clipped, a control bar wider than the screen, a Go button below the fold, and
// a first-run "Getting started" checklist.
const FRIENDLY_CSS = `
html body #camstrip .c{flex:none;position:relative;height:36px;padding:10px 6px 0}
html body #camstrip .c small{position:absolute;left:0;right:0;top:3px;margin:0;text-align:center;font-size:9.5px;line-height:1;letter-spacing:.08em}
html body #ctlbar{gap:3px;padding:0 6px;scroll-behavior:smooth}
html body #ctlbar button,html body #ctlbar a{padding:0 7px}
.pjt-sc{position:fixed;bottom:6px;z-index:21;width:34px;height:32px;display:none;align-items:center;justify-content:center;border:1px solid #3a3a3d;border-radius:3px;background:#1d1d20;color:#f2f2f0;font:700 20px/1 "Barlow Condensed",sans-serif;cursor:pointer;box-shadow:0 0 14px 10px rgba(6,6,7,.95)}
.pjt-sc:hover,.pjt-sc:focus-visible{border-color:#d7262e;outline:none}
.pjt-sc.l{left:4px}.pjt-sc.r{right:4px}.pjt-sc.on{display:flex}
.pjt-gobar{position:sticky;bottom:0;z-index:3;display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:14px 0 0;padding:12px 0 12px;background:linear-gradient(to top,rgba(0,0,0,.96) 78%,rgba(0,0,0,0))}
.pjt-gobar #go,.pjt-gobar .pjt-fsgo{margin:0}
.pjt-gobar .pjt-gohint{flex:1 1 15ch;min-width:15ch;max-width:30ch;color:#bdbdb8;font:500 13.5px/1.3 Barlow,sans-serif}
#pjt-starter{position:fixed;left:12px;z-index:19;width:min(290px,calc(100vw - 24px));box-sizing:border-box;text-align:left;background:rgba(8,8,9,.9);border:1px solid #333;border-left:3px solid #d7262e;border-radius:3px;padding:8px 10px 9px 12px;color:#f2f2f0;font:500 14px/1.3 Barlow,sans-serif}
#pjt-starter .hd{display:flex;align-items:center;justify-content:space-between;font:700 16px "Barlow Condensed",sans-serif;letter-spacing:.02em;margin-bottom:4px}
#pjt-starter .x{background:none;border:0;color:#a2a29d;font:600 13px "Barlow Condensed",sans-serif;cursor:pointer;padding:2px 4px;min-height:0;width:auto;white-space:nowrap}
#pjt-starter .x:hover,#pjt-starter .x:focus-visible{color:#fff;outline:none}
#pjt-starter ol{list-style:none;margin:0;padding:0}
#pjt-starter li{display:flex;align-items:flex-start;gap:8px;padding:3px 0;margin:0;color:#d8d8d3}
#pjt-starter li>i{flex:none;box-sizing:border-box;width:13px;height:13px;margin-top:3px;border:1.5px solid #77777a;border-radius:2px;font:700 11px/10px Barlow,sans-serif;font-style:normal;text-align:center}
#pjt-starter li>span{flex:1;min-width:0}
#pjt-starter li.ok{color:#8a8a86}
#pjt-starter li.ok>i{border-color:#3fae5a;background:#3fae5a;color:#08130a}
#pjt-starter li.now{color:#fff}
#pjt-starter li.now>i{border-color:#ffd24a}
#pjt-starter kbd{display:inline;font:600 12px "Barlow Condensed",sans-serif;background:#26262a;border:1px solid #444;border-bottom-width:2px;border-radius:3px;padding:0 4px;margin:0 1px;white-space:nowrap;color:#f2f2f0}
#pjt-starter .done{color:#cfe9d3}
`;

const ControlBar = {
  bar: null, l: null, r: null,
  init() {
    const bar = document.getElementById('ctlbar'); if (!bar || this.bar) return;
    this.bar = bar;
    const mk = (cls, label, dir) => {
      const b = U.h(`<button type="button" class="pjt-sc ${cls}" aria-label="${label}" title="${label}">${dir < 0 ? '‹' : '›'}</button>`);
      b.addEventListener('mousedown', e => e.stopPropagation());
      b.addEventListener('click', e => { e.stopPropagation(); bar.scrollBy({ left: dir * Math.max(160, bar.clientWidth * 0.6), behavior: 'smooth' }); });
      document.body.appendChild(b); return b;
    };
    this.l = mk('l', 'Show earlier controls', -1); this.r = mk('r', 'Show more controls', 1);
    // A mouse wheel over the bar scrolls it sideways instead of zooming the lens.
    bar.addEventListener('wheel', e => {
      if (bar.scrollWidth <= bar.clientWidth + 2) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      bar.scrollLeft += d; e.preventDefault(); e.stopPropagation();
    }, { passive: false });
    bar.addEventListener('scroll', () => this.update(), { passive: true });
    window.addEventListener('resize', () => this.update());
    setInterval(() => this.update(), 700);
    this.update();
  },
  update() {
    const bar = this.bar; if (!bar) return;
    const shown = getComputedStyle(bar).display !== 'none' && bar.getBoundingClientRect().height > 0;
    const over = shown && bar.scrollWidth > bar.clientWidth + 2, max = bar.scrollWidth - bar.clientWidth;
    this.l.classList.toggle('on', over && bar.scrollLeft > 2);
    this.r.classList.toggle('on', over && bar.scrollLeft < max - 2);
  },
};

const GoBar = {
  init() {
    const go = document.getElementById('go'); if (!go || go.closest('.pjt-gobar')) return;
    const bar = U.h('<div class="pjt-gobar"></div>');
    go.parentNode.insertBefore(bar, go);
    const fs = go.nextElementSibling && go.nextElementSibling.matches('.pjt-fsgo') ? go.nextElementSibling : null;
    bar.appendChild(go); if (fs) bar.appendChild(fs);
    if (!Starter.isTouch()) bar.appendChild(U.h('<span class="pjt-gohint">Then click the view to look around. A checklist walks you through the basics.</span>'));
  },
};

// First-run checklist: five basics, ticked off as the student actually does them.
const STEPS = [
  ['look', 'Look around: click the view, then move the mouse'],
  ['move', 'Walk: <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, hold <kbd>Shift</kbd> to jog'],
  ['raise', 'Raise the camera: <kbd>R</kbd> or right-click'],
  ['shoot', 'Take a photo: <kbd>Space</kbd> or left-click'],
  ['review', 'See your photos and feedback: <kbd>P</kbd>'],
];
const STARTER_KEY = 'pjt-starter-v1';
const Starter = {
  el: null, st: null, look: 0, live: false,
  isTouch() { return !!(document.body && document.body.classList.contains('touch')) || (window.matchMedia && matchMedia('(hover:none) and (pointer:coarse)').matches); },
  load() { if (this.st) return this.st; try { this.st = JSON.parse(localStorage.getItem(STARTER_KEY)) || {}; } catch (e) { this.st = {}; } this.st.done = this.st.done || {}; return this.st; },
  save() { try { localStorage.setItem(STARTER_KEY, JSON.stringify(this.st)); } catch (e) { /* private mode */ } },
  finished() { const s = this.load(); return s.closed || STEPS.every(([k]) => s.done[k]); },
  begin() {
    if (this.live || this.isTouch() || this.finished()) return;
    this.live = true;
    UI.inject();
    this.el = U.h('<div id="pjt-starter" role="region" aria-label="Getting started"></div>');
    this.el.addEventListener('mousedown', e => e.stopPropagation());
    this.el.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target.closest('.x')) { this.load().closed = true; this.save(); this.hide(); }
    });
    document.body.appendChild(this.el);
    // Capture-phase listeners see the keys before the trainer handles them.
    window.addEventListener('keydown', e => {
      if (!this.live || Gallery.isOpen() || e.target.closest && e.target.closest('input,textarea,select')) return;
      const c = e.code;
      if (/^Key[WASD]$|^Arrow(Up|Down|Left|Right)$/.test(c)) this.tick('move');
      else if (c === 'KeyR') this.tick('raise');
      else if (c === 'KeyP') this.tick('review');
    }, true);
    window.addEventListener('mousedown', e => { if (this.live && e.button === 2 && e.target.tagName === 'CANVAS') this.tick('raise'); }, true);
    window.addEventListener('mousemove', e => {
      if (!this.live || this.load().done.look) return;
      const locked = !!document.pointerLockElement, drag = e.buttons && e.target.tagName === 'CANVAS';
      if (!locked && !drag) return;
      this.look += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
      if (this.look > 240) this.tick('look');
    }, true);
    this.render(); this.place();
    this.placeT = setInterval(() => this.place(), 1000);
  },
  tick(k) {
    const s = this.load(); if (!this.live || s.done[k]) return;
    s.done[k] = new Date().toISOString(); this.save(); this.render();
    if (STEPS.every(([q]) => s.done[q])) setTimeout(() => this.hide(), 4500);
  },
  render() {
    if (!this.el) return;
    const s = this.load(), next = STEPS.find(([k]) => !s.done[k]);
    const all = !next;
    this.el.innerHTML = `<div class="hd"><span>Getting started</span><button type="button" class="x" aria-label="Hide the getting-started checklist">Hide ✕</button></div>
<ol>${STEPS.map(([k, t]) => `<li class="${s.done[k] ? 'ok' : next && next[0] === k ? 'now' : ''}"><i aria-hidden="true">${s.done[k] ? '✓' : ''}</i><span>${t}</span></li>`).join('')}</ol>${all ? '<div class="done">You’re set. Press <kbd>H</kbd> any time for every control.</div>' : ''}`;
  },
  place() {
    if (!this.el) return;
    let y = 150;
    for (const id of ['top', 'pjt-hud']) { const e = document.getElementById(id); if (e) { const r = e.getBoundingClientRect(); if (r.height && r.bottom < innerHeight * 0.5) y = Math.max(y, r.bottom + 10); } }
    this.el.style.top = Math.round(y) + 'px';
  },
  hide() { this.live = false; clearInterval(this.placeT); if (this.el) { this.el.remove(); this.el = null; } },
};

const Friendly = {
  init() {
    if (!document.getElementById('pjt-friendly-css')) { const st = document.createElement('style'); st.id = 'pjt-friendly-css'; st.textContent = FRIENDLY_CSS; document.head.appendChild(st); }
    try { ControlBar.init(); } catch (e) { console.warn('PJT controls', e); }
    try { GoBar.init(); } catch (e) { console.warn('PJT go', e); }
  },
};


/* --------------------------- Trainer integration --------------------------- */
function trainerId() {
  const parts = location.pathname.split('/').filter(Boolean);
  if (parts.length && /\.html?$/.test(parts[parts.length - 1])) parts.pop();
  const last = parts[parts.length - 1] || '';
  return TBYID[last] ? last : (TBYID[document.body && document.body.dataset.trainer] ? document.body.dataset.trainer : last || 'trainer');
}
const Trainer = {
  api: null, id: null, sess: null, photos: [], cfg: Object.assign({}, DEFAULT_CFG), eff: Settings.eff(DEFAULT_CFG, 'intermediate'),
  brief: null, labels: {}, timeUpSaid: false, hudLast: '', saveT: 0,
  simT() { try { return this.api ? this.api.getT() : 0; } catch (e) { return 0; } },
  attach(api) {
    this.api = api;
    this.id = trainerId();
    this.cfg = Settings.cfgFor(this.id);
    this.eff = Settings.eff(this.cfg, this.cfg.difficulty);
    this.brief = briefFor(this.id);
    this.labels = Object.fromEntries((api.SHOTLIST || []).map(([k, n]) => [k, n]));
    UI.inject();
    Gallery.build();
    StartPanel.mount([]);
    Friendly.init();
    // Full-screen buttons in the control bar and the side buttons.
    FS.init();
    try {
      const bar = document.getElementById('ctlbar'), q = bar && bar.querySelector('button[data-k="KeyQ"]');
      if (bar && !bar.querySelector('[data-pjt-fs]')) { const b = U.h(FS.button('', 'bar')); if (q) bar.insertBefore(b, q); else bar.appendChild(b); }
      const quick = document.querySelector('.quick');
      if (quick && !quick.querySelector('[data-pjt-fs]')) quick.appendChild(U.h(FS.button('', 'quick')));
    } catch (e) { /* trainer without the shared overlay */ }
    DB.open().then(async () => {
      const [ph, ss] = await Promise.all([DB.all('photos', 'trainer', this.id), DB.all('sessions', 'trainer', this.id)]);
      const fresh = this.photos.filter(p => !ph.some(q => q.id === p.id));
      this.photos = ph.concat(fresh).sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
      const resumable = ss.filter(s => s.mode === 'assignment' && !s.submitted && !s.abandoned && (s.frames || s.elapsed > 30) && (!this.sess || s.id !== this.sess.id)).sort((a, b) => Date.parse(b.started) - Date.parse(a.started));
      StartPanel.setResumable(resumable);
    });
    setInterval(() => this.tick(), 1000);
    setInterval(() => this.watchHud(), 1500);
  },
  begin(choice) {
    if (this.sess) return;
    const mode = choice.mode, difficulty = choice.difficulty;
    if (choice.resume) {
      this.sess = choice.resume;
      this.eff = Settings.eff(Object.assign({}, this.cfg, this.sess.cfg, { mode }), this.sess.difficulty);
      Notebook.add(this.sess, 'desk', 'Resumed the assignment. The event restarted from the beginning; your earlier frames are kept.', null, 0);
    } else {
      this.eff = Settings.eff(Object.assign({}, this.cfg, { mode }), difficulty);
      if (mode !== 'assignment' && this.eff.feedback === 'submit') this.eff.feedback = 'review';
      const st = Settings.student();
      this.sess = {
        id: U.uid(), trainer: this.id, mode, difficulty, started: new Date().toISOString(), elapsed: 0, frames: 0,
        cfg: { required: this.cfg.required, beats: this.cfg.beats, submit: this.cfg.submit, pass: this.cfg.pass, ethicsFail: this.cfg.ethicsFail, wTech: this.cfg.wTech, wJour: this.cfg.wJour, wCap: this.cfg.wCap, lenses: this.cfg.lenses, limit: this.eff.limit, feedback: this.eff.feedback, teleport: this.eff.teleport, hints: this.eff.hints },
        notebook: [], selected: [], captions: {}, drills: { idx: 0, done: {} }, submitted: false, student: st.name || '',
      };
      for (const d of this.brief.desk) Notebook.add(this.sess, 'desk', d, 'Assignment desk', 0);
      Notebook.add(this.sess, 'desk', `Date of coverage: ${U.date(Date.now())}.`, 'Assignment desk', 0);
    }
    this.restrictLens();
    this.saveSess(true);
    Hud.mount(); Hud.update();
    try { Starter.begin(); } catch (e) { /* ignore */ }
    if (mode === 'guided') { const cur = Drills.list(this.id)[(this.sess.drills || {}).idx || 0]; if (cur) setTimeout(() => this.say(`Drill: ${cur.n}. Tap the banner at the top for the lesson.`, 4200), 4300); }
    if (mode === 'assignment') setTimeout(() => this.say(`Assignment: ${this.brief.slug}. ${this.sess.cfg.submit} frames, captioned. Tap the banner at the top for the brief.`, 4500), 4300);
  },
  say(t, ms) { try { this.api.toast(t, ms); } catch (e) { UI.msg(t, ms); } },
  feedback() { return this.sess ? (this.sess.cfg.feedback || this.eff.feedback) : this.eff.feedback; },
  visible(p) {
    const s = this.sess;
    if (!s || !p || p.session !== s.id) return true;
    return this.feedback() !== 'submit' || s.submitted;
  },
  cfgW() { const c = (this.sess && this.sess.cfg) || this.cfg; return `${c.wTech}% technical, ${c.wJour}% journalistic`; },
  timeLeft() { const s = this.sess; if (!s || s.mode !== 'assignment' || !s.cfg.limit) return null; return s.cfg.limit * 60 - (s.elapsed || 0); },
  restrictLens() {
    const allow = (this.sess && this.sess.cfg.lenses) || [];
    if (!allow.length) return;
    try {
      const b = this.api.B();
      if (allow.includes(b.lens)) return;
      const L = (this.api.LENSES || []).find(l => l.id === allow[0]);
      if (!L) return;
      b.lens = L.id; b.focal = U.clamp(b.focal, L.fmin, L.fmax);
      this.say(`This assignment allows: ${allow.map(id => (LENS_LIST.find(l => l[0] === id) || [id, id])[1]).join(', ')}. Body ${'1'} now has the ${L.name}.`, 4200);
    } catch (e) { /* trainer without B() */ }
  },
  saveSess(now) {
    if (!this.sess) return;
    clearTimeout(this.saveT);
    const go = () => DB.put('sessions', this.sess);
    if (now) go(); else this.saveT = setTimeout(go, 600);
  },
  tick() {
    const s = this.sess; if (!s) return;
    let started = false; try { started = this.api.isStarted(); } catch (e) { /* ignore */ }
    if (started && !document.hidden && !s.submitted) {
      s.elapsed = (s.elapsed || 0) + 1;
      if (s.elapsed % 10 === 0) this.saveSess(true);
    }
    const left = this.timeLeft();
    if (left != null && left <= 0 && !this.timeUpSaid) { this.timeUpSaid = true; this.say('Time’s up. Open Photos (P) to select, caption and submit your set.', 5000); }
    if (left != null && left > 0 && left <= 120 && !this.twoMinSaid) { this.twoMinSaid = true; this.say('Two minutes left on the assignment.', 3000); }
    Hud.update();
  },
  watchHud() {
    if (!this.sess) return;
    const el = document.getElementById('sbLine'); if (!el) return;
    const n = normHud(el.textContent);
    if (n && n !== this.hudLast) { this.hudLast = n; Notebook.add(this.sess, 'board', n, 'Scoreboard / agenda'); this.saveSess(); }
  },
  heard(msg) {
    if (!this.sess || !msg) return;
    const ev = window.event;
    if (ev && /^(key|mouse|pointer|click|wheel|touch|input|change)/.test(ev.type)) return; // the student's own UI actions
    const k = Notebook.classify(String(msg));
    if (k && Notebook.add(this.sess, k, msg)) this.saveSess();
  },
  hudFilter(s) {
    const hints = this.sess ? this.sess.cfg.hints : this.eff.hints;
    return hints ? s : String(s).replace(/\s*·\s*next:[^·]*$/i, '').replace(/\s*·\s*next:[^·]*/gi, '');
  },
  lensAllowed(id) { const a = (this.sess && this.sess.cfg.lenses) || this.cfg.lenses || []; return !a.length || a.includes(id); },
  canTeleport() { return this.sess ? this.sess.cfg.teleport !== false : this.eff.teleport; },
  shootLocked() {
    const s = this.sess; if (!s || s.mode !== 'assignment') return false;
    if (s.submitted) return true;
    const left = this.timeLeft(); return left != null && left <= 0;
  },
  lockMsg() { return this.sess && this.sess.submitted ? 'Assignment submitted. Reload the trainer to start another.' : 'Time’s up: the camera is locked. Open Photos (P) to select, caption and submit.'; },
  // Called synchronously right after the trainer's analyze().
  scoreShot(an, job, pose) {
    const c = (this.sess && this.sess.cfg) || this.cfg;
    const pj = Scoring.score(an, job, c, this.labels);
    pj.pose = pose ? { x: U.r2(pose.x), y: U.r2(pose.y), z: U.r2(pose.z), yaw: U.r2(pose.yaw), pitch: U.r2(pose.pitch), fd: U.r2(pose.fd) } : null;
    an.score0 = an.score; an.score = pj.overall; an.pjt = pj;
  },
  // Called when the trainer's JPEG is ready.
  async store(rec, blob) {
    if (!this.sess) return;
    const j = rec.job, an = rec.an, e = j.e || {}, pj = an.pjt;
    if (!pj) return;
    const L = (this.api.LENSES || []).find(l => l.id === j.lens);
    const thumb = await Exporter.thumb(blob, 420);
    const p = {
      id: U.uid(), trainer: this.id, session: this.sess.id, frame: rec.id, created: new Date().toISOString(), simT: U.r2(j.t),
      blob, thumb, fav: false,
      cam: { tv: j.T, av: e.av, iso: e.iso, isoAuto: !j.iso0, ec: j.ec, focal: Math.round(j.focal), lens: j.lens, lensName: L ? L.name : j.lens, mode: j.mode, meter: j.meter, shut: j.shut, wbK: j.wb && j.wb.k, style: j.style, af: j.afMode, vert: !!j.vert, posture: j.posture, hold: j.hold, body: j.body },
      scene: { ev: j.LI ? U.r2(j.LI.sceneEV) : null, K: j.LI ? Math.round(j.LI.K) : null, litF: j.LI ? U.r2(j.LI.litF || 0) : null },
      pose: pj.pose,
      an: { score0: an.score0, notes: (an.notes || []).map(n => [n[0] ? 1 : 0, String(n[1]), n[2] || 'other']), tags: [...(an.tags || [])], subject: an.subject, evErr: U.r2(an.evErr || 0), geo: an.geo || null },
      pjt: Object.assign({}, pj, { pose: undefined }),
    };
    this.photos.push(p);
    this.sess.frames = (this.sess.frames || 0) + 1;
    const g = p.an.geo;
    if (g && g.subj && g.subj.face && !g.subj.opt && U.isName(p.an.subject) && !(this.sess.notebook || []).some(x => x.k === 'seen' && x.x.endsWith(': ' + p.an.subject))) {
      Notebook.add(this.sess, 'seen', `Frame #${p.frame}: ${p.an.subject}`, 'Identified in frame (visible ID or roster)');
    }
    await DB.put('photos', p);
    this.checkDrill(p);
    try { Starter.tick('shoot'); } catch (e) { /* ignore */ }
    this.saveSess();
    try { const got = Achieve.check(this.photos, [], [p]); for (const k of got) this.say('Achievement: ' + ACH.find(a => a[0] === k)[1], 3200); } catch (er) { /* ignore */ }
    Hud.update();
    if (Gallery.isOpen()) Gallery.render();
  },
  checkDrill(p) {
    const s = this.sess; if (!s || s.mode !== 'guided') return;
    const list = Drills.list(this.id), d = s.drills || (s.drills = { idx: 0, done: {} }), cur = list[d.idx];
    if (!cur) return;
    let ok = false; try { ok = !!cur.check(p); } catch (e) { ok = false; }
    if (ok) {
      d.done[cur.id] = p.id;
      let nx = d.idx + 1; while (list[nx] && d.done[list[nx].id]) nx++;
      d.idx = nx;
      this.say(`Drill complete: ${cur.n}${list[nx] ? '. Next: ' + list[nx].n : '. All drills done'}.`, 3600);
    }
  },
  drillWhy(drill, p) {
    const c = p.pjt.cats || {}, g = p.an.geo || {}, s = g.subj;
    switch (drill.id) {
      case 'expose': return `${p.an.evErr >= 0 ? '+' : ''}${U.r1(p.an.evErr)} EV off${c.flicker < 0 ? ', with flicker banding' : ''}${s ? '' : ', and no clear subject'}.`;
      case 'face': return `${s ? (s.face ? 'face visible' : 'no face') : 'no main subject'}, ${p.pjt.scale} shot, focus ${c.focus < 0 ? 'missed' : 'sharp'}.`;
      case 'freeze': return `${c.moment > 0 ? 'peak moment caught' : 'not at a peak moment'}, ${c.motion < 0 ? 'subject blurred' : 'subject frozen'} at ${U.fmtSS(p.cam.tv)}.`;
      case 'pan': return `${U.fmtSS(p.cam.tv)}: ${c.motion < 0 ? 'the subject blurred: follow it more smoothly' : 'no pan detected: track a moving subject at a slower shutter'}.`;
      case 'dof': return g.bg ? `${U.fmtAv(p.cam.av)}, background people ${g.bg.d} m away blurred ${g.bg.px} px (need 8+)${c.focus < 0 ? ', and focus missed' : ''}.` : `${U.fmtAv(p.cam.av)}: no people behind your subject to measure the background against.`;
      case 'wide': return `${p.cam.focal}mm, ${g.people || 0} people readable, ${p.pjt.scale} shot.`;
      case 'reaction': return `coverage: ${(p.pjt.types || []).map(k => COVER[k].n).join(', ') || 'none'}.`;
      case 'lowlight': return `scene EV ${U.r1(p.scene.ev || 0)}${p.scene.ev >= 7 ? ' (too bright for this drill)' : ''}, technical ${p.pjt.T}.`;
      case 'fence': return 'no clean shot through mesh yet: get the lens right against it at f/2.8.';
    }
    return '';
  },
  setDrill(i) { const s = this.sess; if (!s) return; const list = Drills.list(this.id); s.drills = s.drills || { idx: 0, done: {} }; s.drills.idx = U.clamp(i, 0, list.length); this.saveSess(); Hud.update(); },
  toggleSel(id) {
    const s = this.sess; if (!s || s.mode !== 'assignment' || s.submitted) return;
    const p = this.photos.find(q => q.id === id); if (!p || p.session !== s.id) { UI.msg('Only frames from this assignment can be submitted.'); return; }
    const i = s.selected.indexOf(id);
    if (i >= 0) s.selected.splice(i, 1); else s.selected.push(id);
    this.saveSess(); Hud.update();
  },
  async deletePhoto(id) {
    const i = this.photos.findIndex(p => p.id === id); if (i < 0) return;
    const p = this.photos[i];
    this.photos.splice(i, 1);
    if (this.sess) { this.sess.selected = this.sess.selected.filter(x => x !== id); delete this.sess.captions[id]; this.saveSess(); }
    for (const k of [':f', ':t']) { const u = UI.urls.get(id + k); if (u) { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } UI.urls.delete(id + k); } }
    await DB.del('photos', p.id);
    Hud.update();
  },
  submit() {
    const s = this.sess; if (!s || s.mode !== 'assignment' || s.submitted) return;
    s.evaluation = Assign.evaluate(s, this.photos, s.cfg, this.brief);
    s.submitted = true; s.submittedAt = new Date().toISOString();
    this.saveSess(true);
    DB.all('photos').then(all => DB.all('sessions').then(ss => { const got = Achieve.check(all, ss, []); for (const k of got) this.say('Achievement: ' + ACH.find(a => a[0] === k)[1], 3200); }));
    this.say(`Submitted: ${s.evaluation.total}/100 · ${s.evaluation.pass ? 'pass' : 'not yet passing'}.`, 4200);
    Hud.update();
  },
};
PJT.trainer = Trainer;
PJT.attach = api => { try { Trainer.attach(api); } catch (e) { console.warn('PJT attach', e); } };
PJT.scoreShot = (an, job, pose) => Trainer.scoreShot(an, job, pose);
PJT.store = (rec, blob) => { Trainer.store(rec, blob).catch(e => console.warn('PJT store', e)); };
PJT.showLast = rec => { try { return UI.last(rec); } catch (e) { return false; } };
PJT.heard = msg => { try { Trainer.heard(msg); } catch (e) { /* ignore */ } };
PJT.hudFilter = s => { try { return Trainer.hudFilter(s); } catch (e) { return s; } };
PJT.canTeleport = () => { try { return Trainer.canTeleport(); } catch (e) { return true; } };
PJT.lensAllowed = id => { try { return Trainer.lensAllowed(id); } catch (e) { return true; } };
PJT.shootLocked = () => { try { return Trainer.shootLocked(); } catch (e) { return false; } };
PJT.lockMsg = () => Trainer.lockMsg();
PJT.blocking = () => Gallery.isOpen();


/* ----------------------------- Hub integration ----------------------------- */
const b64e = s => { const b = new TextEncoder().encode(s); let bin = ''; b.forEach(x => bin += String.fromCharCode(x)); return btoa(bin); };
const b64d = s => { const bin = atob(s.trim()); return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))); };
// Keep only known settings, with the right types, from an imported assignment.
function cleanCfg(o) {
  const out = {};
  if (!o || typeof o !== 'object') return out;
  for (const [k, d] of Object.entries(DEFAULT_CFG)) {
    if (!(k in o)) continue;
    const v = o[k];
    if (Array.isArray(d)) { if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string' && (k === 'required' ? COVER[x] : LENS_LIST.some(l => l[0] === x))); }
    else if (typeof d === typeof v) out[k] = v;
  }
  if (out.mode && !MODES[out.mode]) delete out.mode;
  if (out.difficulty && !DIFF[out.difficulty]) delete out.difficulty;
  return out;
}
const Hub = {
  scope: 'defaults',
  async init() {
    UI.inject();
    await DB.open();
    const [photos, sessions] = await Promise.all([DB.all('photos'), DB.all('sessions')]);
    this.photos = photos; this.sessions = sessions;
    const header = document.querySelector('header');
    const resum = sessions.filter(s => s.mode === 'assignment' && !s.submitted && !s.abandoned && (s.frames || s.elapsed > 30));
    const nav = U.h(`<div class="pjt pjt-bar" id="pjt-nav" style="margin:0 0 14px">
<button class="pjt-btn ${resum.length ? 'pri' : ''}" data-sheet="continue">Continue assignment${resum.length ? ` (${resum.length})` : ''}</button>
${FS.button('pjt-btn')}<button class="pjt-btn" data-sheet="skills">Skill progress</button><button class="pjt-btn" data-sheet="instructor">Instructor</button><button class="pjt-btn" data-sheet="data">Your data</button>
<span class="pjt-note">${photos.length} frames saved in this browser${DB.ok ? '' : ' · storage unavailable here: nothing will be kept'}.</span></div>`);
    header.appendChild(nav);
    FS.init();
    nav.addEventListener('click', e => { const b = e.target.closest('[data-sheet]'); if (b) this.open(b.dataset.sheet); });
    // Card badges: frames, assignments, best result.
    for (const a of document.querySelectorAll('a.card')) {
      const id = (a.getAttribute('href') || '').split('/')[0];
      const ph = photos.filter(p => p.trainer === id), ss = sessions.filter(s => s.trainer === id);
      const best = ss.filter(s => s.evaluation).map(s => s.evaluation.total);
      const open = ss.some(s => s.mode === 'assignment' && !s.submitted && !s.abandoned && (s.frames || s.elapsed > 30));
      if (!ph.length && !open) continue;
      a.appendChild(U.h(`<span class="pjt" style="font:500 13px 'Barlow Condensed',sans-serif;color:#a2a29d">${ph.length} frames${best.length ? ` · best assignment ${Math.max(...best)}` : ''}${open ? ' · <span class="m">assignment in progress</span>' : ''}</span>`));
    }
    this.sheet = U.h('<div class="pjt pjt-sheet" role="dialog" aria-modal="true"><div><div class="pjt-head" style="padding:12px 0"><h2 id="pjt-sh-t"></h2><button class="pjt-btn" data-close="1">✕ Close</button></div><div id="pjt-sh-b"></div></div></div>');
    document.body.appendChild(this.sheet);
    this.sheet.addEventListener('click', e => this.onClick(e));
    this.sheet.addEventListener('change', e => this.onChange(e));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') this.close(); });
    if (['skills', 'instructor', 'data', 'continue'].includes(location.hash.slice(1))) this.open(location.hash.slice(1));
  },
  open(k) {
    this.cur = k;
    const T = { continue: 'Continue an assignment', skills: 'Skill progress', instructor: 'Instructor settings', data: 'Your data' };
    this.sheet.querySelector('#pjt-sh-t').textContent = T[k];
    this.sheet.querySelector('#pjt-sh-b').innerHTML = this[k]();
    this.sheet.classList.add('open');
    if (k === 'data') DB.estimate().then(est => { const el = this.sheet.querySelector('#pjt-est'); if (el && est && est.usage != null) el.textContent = `Using about ${(est.usage / 1048576).toFixed(1)} MB of ${(est.quota / 1048576 / 1024).toFixed(1)} GB this browser allows.`; });
  },
  close() { if (this.sheet) this.sheet.classList.remove('open'); },
  continue() {
    const rs = this.sessions.filter(s => s.mode === 'assignment' && !s.submitted && !s.abandoned && (s.frames || s.elapsed > 30)).sort((a, b) => Date.parse(b.started) - Date.parse(a.started));
    const sub = this.sessions.filter(s => s.evaluation).sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
    return `${rs.length ? rs.map(s => `<div class="pjt-bar"><a class="pjt-btn pri" href="${s.trainer}/index.html#continue">Continue ${U.esc((TBYID[s.trainer] || {}).name || s.trainer)}</a><span class="pjt-note">Started ${U.dateShort(s.started)} · ${s.frames || 0} frames · ${(s.selected || []).length} selected · ${U.mmss(s.elapsed || 0)} used · ${DIFF[s.difficulty] ? DIFF[s.difficulty].n : ''}</span></div>`).join('') : '<p class="pjt-empty">No unfinished assignments. Open any trainer and choose Assignment on its start screen.</p>'}
${sub.length ? `<div class="pjt-h3">Submitted</div>${sub.slice(0, 20).map(s => `<div class="pjt-nb"><b class="${s.evaluation.pass ? 'g' : 'b'}">${s.evaluation.total}</b><span>${U.esc((TBYID[s.trainer] || {}).name || s.trainer)} · ${s.evaluation.pass ? 'pass' : 'not yet'} · coverage ${s.evaluation.cover}% · captions ${s.evaluation.captions}<small>${U.dateShort(s.submittedAt)} · open the trainer’s Photos → Assignment tab to download the package and report</small></span></div>`).join('')}` : ''}`;
  },
  skills() {
    const per = TRAINERS.map(t => {
      const ph = this.photos.filter(p => p.trainer === t.id); if (!ph.length) return '';
      const ev = this.sessions.filter(s => s.trainer === t.id && s.evaluation);
      return `<tr><td>${U.esc(t.name)}</td><td>${ph.length}</td><td>${Math.round(U.mean(ph.map(p => p.pjt.overall)))}</td><td>${Math.round(U.mean(ph.map(p => p.pjt.T)))}</td><td>${Math.round(U.mean(ph.map(p => p.pjt.J)))}</td><td>${ev.length ? ev.filter(s => s.evaluation.pass).length + '/' + ev.length : '—'}</td></tr>`;
    }).join('');
    return `<p class="pjt-note">Levels come from what your frames show (rates of sharp, well-exposed, well-timed frames), not from how many you take. Each skill needs ${MIN_N} relevant frames before it shows a level.</p>${skillsHTML(this.photos, this.sessions, null)}
${per ? `<div class="pjt-h3">By trainer</div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font:500 15px 'Barlow Condensed',sans-serif"><tr style="color:#a2a29d;text-align:left"><td>Trainer</td><td>Frames</td><td>Overall</td><td>Technical</td><td>Journalistic</td><td>Assignments passed</td></tr>${per}</table></div>` : ''}`;
  },
  instructor() {
    const all = Settings.all(), sc = this.scope;
    const c = Object.assign({}, DEFAULT_CFG, all.defaults || {}, sc === 'defaults' ? {} : (all.byTrainer || {})[sc] || {});
    const opt = (v, n, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${n}</option>`;
    const sel = (k, items) => `<select class="pjt-in" data-c="${k}">${items.map(([v, n]) => opt(v, n, c[k])).join('')}</select>`;
    const row = (l, h, n) => `<div class="pjt-sk" style="grid-template-columns:minmax(10em,15em) minmax(0,1fr)"><span><b>${l}</b>${n ? `<br><span class="pjt-note">${n}</span>` : ''}</span><span>${h}</span></div>`;
    const chk = (k, v, n, on) => `<label style="display:inline-flex;gap:6px;align-items:center;margin:0 12px 6px 0"><input type="checkbox" data-arr="${k}" value="${v}" ${on ? 'checked' : ''}> ${n}</label>`;
    return `<p class="pjt-note">Settings are stored in this browser. To give students an assignment on their own computers, save it here, then share the assignment code or file; students paste it under <b>Your data → Import</b>. There is no class server: students hand in the package and report they download after submitting.</p>
<div class="pjt-bar"><label class="pjt-note" for="pjt-scope">Applies to</label><select class="pjt-in" id="pjt-scope" data-scope="1">${opt('defaults', 'All trainers (defaults)', sc)}${TRAINERS.map(t => opt(t.id, t.name + ((all.byTrainer || {})[t.id] ? ' · customized' : ''), sc)).join('')}</select></div>
${row('Mode', sel('mode', Object.entries(MODES).map(([k, m]) => [k, m.n])), 'What the start screen selects.')}
${row('Difficulty', sel('difficulty', Object.entries(DIFF).map(([k, m]) => [k, m.n])), Object.values(DIFF).map(d => `${d.n}: ${d.d}`).join(' '))}
${row('Lock choices', `<label><input type="checkbox" data-b="lock" ${c.lock ? 'checked' : ''}> Students can’t change mode or difficulty</label>`)}
${row('Feedback', sel('feedback', [['auto', 'By difficulty'], ['instant', 'After every frame'], ['review', 'In photo review'], ['submit', 'Only after submission']]))}
${row('Map jumps', sel('teleport', [['auto', 'By difficulty'], ['on', 'Allowed'], ['off', 'Off: students walk']]), 'Turn off for assignments about positioning.')}
${row('Event forecasts', sel('hints', [['auto', 'By difficulty'], ['on', 'Shown'], ['off', 'Hidden']]), 'The “next: … in 12 s” line on agenda-driven trainers.')}
${row('Time limit', `<input class="pjt-in" type="number" min="-1" max="240" step="1" data-n="limit" value="${c.limit}" style="max-width:120px"> minutes`, '-1 uses the difficulty (Advanced: 20); 0 means no limit.')}
${row('Coverage required', COVER_KEYS.map(k => chk('required', k, `${COVER[k].n}`, c.required.includes(k))).join(''), 'WARMED-TI: Wide, Action, Reaction, Medium, Emotion, Detail, Tight, Interaction.')}
${row('Story moments', `<input class="pjt-in" type="number" min="0" max="10" data-n="beats" value="${c.beats}" style="max-width:120px">`, 'Distinct items from the trainer’s own shot list (a touchdown, the vote, the spill…).')}
${row('Frames to submit', `<input class="pjt-in" type="number" min="1" max="30" data-n="submit" value="${c.submit}" style="max-width:120px">`)}
${row('Lenses allowed', LENS_LIST.map(([id, n]) => chk('lenses', id, n, c.lenses.includes(id))).join(''), 'None checked means every lens.')}
${row('Score weighting', `<input type="range" min="0" max="100" step="5" data-w="1" value="${c.wTech}" style="width:min(320px,100%);accent-color:#d7262e"> <span id="pjt-wv">${c.wTech}% technical · ${100 - c.wTech}% journalistic</span>`, 'Each frame’s overall score.')}
${row('Caption weight', `<input class="pjt-in" type="number" min="0" max="50" data-n="wCap" value="${c.wCap}" style="max-width:120px"> % of the assignment score`)}
${row('Ethics', `<label><input type="checkbox" data-b="ethicsFail" ${c.ethicsFail ? 'checked' : ''}> A rule, privacy or safety problem in a submitted frame fails the assignment</label>`)}
${row('Passing score', `<input class="pjt-in" type="number" min="0" max="100" data-n="pass" value="${c.pass}" style="max-width:120px">`)}
<div class="pjt-bar" style="margin-top:14px"><button class="pjt-btn pri" data-act="save">Save</button><button class="pjt-btn" data-act="reset">${sc === 'defaults' ? 'Reset defaults' : 'Remove this trainer’s customization'}</button><button class="pjt-btn" data-act="code">Show assignment code</button><button class="pjt-btn" data-act="file">Download assignment file</button></div><div id="pjt-io"></div>`;
  },
  data() {
    const st = Settings.student();
    return `<div class="pjt-bar"><label class="pjt-note" for="pjt-sn">Your name (for reports)</label><input class="pjt-in" id="pjt-sn" data-sname="1" value="${U.esc(st.name || '')}" style="max-width:280px"></div>
<p class="pjt-note">${this.photos.length} frames and ${this.sessions.length} sessions are stored in this browser only. Nothing is uploaded. Clearing your browser data deletes them.</p><p class="pjt-note" id="pjt-est"></p>
<div class="pjt-h3">Import an assignment from your instructor</div>
<textarea class="pjt-in" id="pjt-imp" placeholder="Paste the assignment code (starts with PJT1:)"></textarea>
<div class="pjt-bar" style="margin-top:8px"><button class="pjt-btn" data-act="import">Import code</button><label class="pjt-btn" style="cursor:pointer">Import file…<input type="file" accept=".json,application/json" data-file="1" style="display:none"></label></div><div id="pjt-io"></div>
<div class="pjt-h3">Delete</div><div class="pjt-bar">${this.del ? '<button class="pjt-btn pri" data-act="wipe2">Delete every photo, session and achievement</button><button class="pjt-btn" data-act="wipeno">Keep everything</button>' : '<button class="pjt-btn" data-act="wipe">Delete all my data…</button>'}</div>`;
  },
  readForm() {
    const b = this.sheet, c = {};
    b.querySelectorAll('[data-c]').forEach(s => c[s.dataset.c] = s.value);
    b.querySelectorAll('[data-n]').forEach(s => c[s.dataset.n] = Math.round(+s.value || 0));
    b.querySelectorAll('[data-b]').forEach(s => c[s.dataset.b] = s.checked);
    c.required = [...b.querySelectorAll('[data-arr=required]:checked')].map(x => x.value);
    c.lenses = [...b.querySelectorAll('[data-arr=lenses]:checked')].map(x => x.value);
    const w = b.querySelector('[data-w]'); if (w) { c.wTech = +w.value; c.wJour = 100 - c.wTech; }
    return cleanCfg(c);
  },
  io(html) { const o = this.sheet.querySelector('#pjt-io'); if (o) o.innerHTML = html; },
  async onClick(e) {
    const t = e.target.closest('button,[data-close]'); if (!t) return;
    if (t.dataset.close || t === this.sheet) return this.close();
    const a = t.dataset.act, all = Settings.all();
    all.defaults = all.defaults || {}; all.byTrainer = all.byTrainer || {};
    if (a === 'save') {
      const c = this.readForm();
      if (!c.required || !c.required.length) { this.io('<p class="b">Pick at least one kind of coverage.</p>'); return; }
      if (this.scope === 'defaults') all.defaults = c; else all.byTrainer[this.scope] = c;
      Settings.save(all); this.io('<p class="g">Saved. Trainers opened from now on use these settings.</p>');
    }
    if (a === 'reset') { if (this.scope === 'defaults') all.defaults = {}; else delete all.byTrainer[this.scope]; Settings.save(all); this.open('instructor'); this.io('<p class="g">Reset.</p>'); }
    if (a === 'code') { const code = 'PJT1:' + b64e(JSON.stringify(all)); this.io(`<p class="pjt-note">Students paste this under Your data → Import. It contains every saved setting (defaults and each customized trainer).</p><div class="pjt-out">${U.esc(code)}</div><button class="pjt-btn" data-act="copycode">Copy code</button>`); this._code = code; }
    if (a === 'copycode') { try { await navigator.clipboard.writeText(this._code); UI.msg('Code copied.'); } catch (er) { UI.msg('Copy refused here: select the code and copy it.'); } }
    if (a === 'file') { const r = await Exporter.save('field-trainer-assignment.json', new Blob([JSON.stringify({ format: 'pjt-assignment/1', settings: all }, null, 1)], { type: 'application/json' })); if (!r.ok) this.io(r.why === 'declined' ? '<p class="pjt-note">Download cancelled.</p>' : '<p class="pjt-note">Downloads aren’t available in this view: use “Show assignment code” instead.</p>'); }
    if (a === 'import') this.importText(this.sheet.querySelector('#pjt-imp').value);
    if (a === 'wipe') { this.del = true; this.open('data'); }
    if (a === 'wipeno') { this.del = false; this.open('data'); }
    if (a === 'wipe2') { await DB.clear(); U.ls.del(Achieve.KEY); this.photos = []; this.sessions = []; this.del = false; this.open('data'); this.io('<p class="g">Deleted.</p>'); }
  },
  importText(txt) {
    try {
      txt = String(txt || '').trim();
      const obj = txt.startsWith('PJT1:') ? JSON.parse(b64d(txt.slice(5))) : JSON.parse(txt);
      const src = obj.settings || obj;
      const next = { defaults: cleanCfg(src.defaults || {}), byTrainer: {} };
      for (const [id, c] of Object.entries(src.byTrainer || {})) if (TBYID[id]) next.byTrainer[id] = cleanCfg(c);
      Settings.save(next);
      this.io(`<p class="g">Assignment imported: defaults${Object.keys(next.byTrainer).length ? ' and ' + Object.keys(next.byTrainer).map(id => TBYID[id].name).join(', ') : ''}.</p>`);
    } catch (er) { this.io('<p class="b">That isn’t a valid assignment code or file.</p>'); }
  },
  async onChange(e) {
    const t = e.target;
    if (t.dataset.scope) { this.scope = t.value; this.open('instructor'); }
    if (t.dataset.w) { const v = this.sheet.querySelector('#pjt-wv'); if (v) v.textContent = `${t.value}% technical · ${100 - t.value}% journalistic`; }
    if (t.dataset.sname) Settings.setStudent({ name: t.value });
    if (t.dataset.file && t.files[0]) { try { this.importText(await t.files[0].text()); } catch (er) { this.io('<p class="b">Couldn’t read that file.</p>'); } }
  },
};
PJT.hub = () => Hub.init().catch(e => console.warn('PJT hub', e));
PJT._internal = { U, Ledger, Scoring, Coverage, Captions, Assign, Notebook, Skills, Achieve, Drills, Geo, Trainer, Gallery, StartPanel, Hud, Starter, ControlBar, Exporter, Settings, DB, COVER, briefFor, freezeTip, normHud, tagType, cleanCfg };


})();
