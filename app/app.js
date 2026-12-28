// AFC app demo. Runs entirely in the browser: nothing is sent to a server.
const KEY = 'afc-demo-1';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (d = new Date()) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
const kg = (n) => `${n.toFixed(1)} kg`;
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const weekOf = (day) => Math.ceil(day / 7);

/* ---------- State, kept on this device only ---------- */
const fresh = () => ({
  role: null,
  day: DEMO.firstDay,
  logs: Object.fromEntries(DEMO.weights.map((w, i) => [i + 1, w ? { weight: w, sent: true } : { missed: true }])),
  draft: {},
  alert: null,
  appeals: {},
  calls: {},
  checks: {},
  sim: { offline: false, unread: false, down: false },
});
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { S = fresh(); }
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full or blocked: the demo still runs until the page closes */ }
};

const today = () => S.logs[S.day];
const word = () => DEMO.words[(S.day - DEMO.firstDay + DEMO.words.length * 9) % DEMO.words.length];
const offline = () => S.sim.offline || !navigator.onLine;
const weightOf = (log) => log?.corrected ?? log?.weight;
const missedDays = () => Object.keys(S.logs).filter((d) => S.logs[d].missed).map(Number);
const lastWeight = () => {
  for (let d = S.day - 1; d > 0; d--) if (weightOf(S.logs[d])) return weightOf(S.logs[d]);
  return DEMO.me.startWeight;
};
const weekly = () => {
  const out = [];
  for (let w = 1; w <= weekOf(S.day); w++) {
    const got = [];
    for (let d = w * 7 - 6; d <= w * 7; d++) if (weightOf(S.logs[d])) got.push(weightOf(S.logs[d]));
    out.push(got.length ? avg(got) : null);
  }
  return out;
};

let toastTimer;
const toast = (text) => {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 4500);
};

/* ---------- Screens ---------- */
let screen = 'phone';
let openId = null;

const icon = {
  check: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5.2 5.2L20 7"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
};

const views = {
  phone: () => `<main class="login">
    <div class="login__top"><a class="logo" href="../index.html" aria-label="Back to the tournament page"></a><h1>Log in</h1><p>To your daily log, progress and coach.</p></div>
    <form class="panel narrow" data-form="phone" novalidate>
      <label for="phone">Phone number</label>
      <div class="phone"><span>+91</span><input id="phone" name="phone" type="tel" inputmode="numeric" maxlength="12" placeholder="00000 00000" aria-describedby="phone-e"></div>
      <p class="err" id="phone-e"></p>
      <button class="btn btn--dark" type="submit">Send code</button>
      <div class="demobox">
        <p>For this demo, go in with a sample account:</p>
        <div class="two"><button type="button" class="btn btn--line" data-act="as" data-role="participant">Participant</button><button type="button" class="btn btn--line" data-act="as" data-role="coach">Coach</button></div>
      </div>
      <p class="new">Not taking part yet? <a href="../index.html#enquire">Send an enquiry</a></p>
    </form></main>`,

  code: () => `<main class="login">
    <div class="login__top"><button type="button" class="back" data-act="go" data-to="phone" aria-label="Back">${icon.back}</button><h1>Enter your code</h1></div>
    <form class="panel narrow" data-form="code" novalidate>
      <label for="code">6-digit code</label>
      <input id="code" name="code" class="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-describedby="code-e">
      <p class="err" id="code-e"></p>
      <button class="btn btn--dark" type="submit">Log in</button>
      <div class="demobox"><p>No message is sent in the demo. Use <button type="button" class="link" data-act="fill">${DEMO.code}</button>.</p></div>
    </form></main>`,

  today: () => (today()?.weight ? viewDone() : viewLog()),
  progress: viewProgress,
  coach: viewCoach,
};

const shell = (tab, title, sub, body) => `
  <header class="top"><div class="col">
    <div class="top__row"><p class="mono">Day ${S.day} of 56</p><button type="button" class="btn btn--safety" data-act="safety">Safety</button></div>
    <h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}
  </div></header>
  <main class="panel"><div class="col">${body}</div></main>
  <nav class="tabs" aria-label="App"><div class="col">
    <button type="button" data-act="go" data-to="today" ${tab === 'today' ? 'aria-current="page"' : ''}>Today</button>
    <button type="button" data-act="go" data-to="progress" ${tab === 'progress' ? 'aria-current="page"' : ''}>Progress</button>
  </div></nav>`;

const choice = (name, legend, options) => `<fieldset class="field" data-field="${name}"><legend>${legend}</legend>
  <div class="choices">${options.map((o) => `<label><input type="radio" name="${name}" value="${o}" ${S.draft[name] === o ? 'checked' : ''}><span>${o}</span></label>`).join('')}</div><p class="err"></p></fieldset>`;
const number = (name, label, unit, mode, max) => `<div class="field" data-field="${name}"><label for="${name}">${label}</label>
  <div class="unit"><input id="${name}" name="${name}" inputmode="${mode}" autocomplete="off" maxlength="${max}" value="${esc(S.draft[name])}"><span>${unit}</span></div><p class="err"></p></div>`;

function viewLog() {
  const d = S.draft;
  const missed = missedDays().length;
  return shell('today', 'Today\'s log', '', `
    <form data-form="log" novalidate>
      <section class="card card--dark">
        <div class="field" data-field="weight"><label for="weight">Weight</label>
          <div class="unit unit--big"><input id="weight" name="weight" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="${lastWeight().toFixed(1)}" value="${esc(d.weight)}"><span>kg</span></div>
          <p class="err"></p><p class="hint" id="weight-note">${weightNote()}</p></div>
        <div class="field" data-field="photo">${d.photo
    ? `<div class="shot"><img src="${d.photo}" alt="Your photo for today"><div><strong>Photo taken</strong><span>${d.unread ? 'A person will check the number.' : 'All checks passed.'}</span><button type="button" class="link" data-act="camera">Retake</button></div></div>`
    : '<button type="button" class="btn btn--green wide" data-act="camera">Take photo</button>'}<p class="err"></p></div>
      </section>
      ${choice('workout', 'Workout', ['Done', 'Rest day', 'Not done'])}
      ${choice('meals', 'Meals on plan', ['All', 'Some', 'None'])}
      <div class="three">${number('steps', 'Steps', 'today', 'numeric', 6)}${number('sleep', 'Sleep', 'hours', 'decimal', 4)}${number('water', 'Water', 'glasses', 'numeric', 2)}</div>
      ${choice('feel', 'How do you feel?', ['Good', 'Tired', 'In pain or unwell'])}
      <div class="note note--warn" id="unwell" ${d.feel === 'In pain or unwell' ? '' : 'hidden'}><p>Your coach will see this today. If you need help now, press Safety.</p><button type="button" class="btn btn--dark" data-act="safety">Safety</button></div>
      <button class="btn btn--green wide" type="submit">Finish log</button>
      <p class="hint center">${missed ? `${S.day - 1 - missed} of ${S.day - 1} days logged so far` : `Every day logged so far`}</p>
    </form>`);
}

function weightNote() {
  const w = parseFloat(S.draft.weight);
  if (!w || Math.abs(w - lastWeight()) < 2) return '';
  return `That is ${kg(Math.abs(w - lastWeight()))} ${w > lastWeight() ? 'more' : 'less'} than your last log. If it is right, carry on. A person will check it.`;
}

function viewDone() {
  const t = today();
  const row = (a, b) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`;
  return shell('today', `Day ${S.day} logged`, t.sent ? `Received at ${t.time}.` : 'Saved on your phone. It sends by itself when you are back online.', `
    ${t.sent ? `<section class="wa" aria-label="WhatsApp message"><p class="wa__to">WhatsApp message from AFC</p><div><b>Day ${S.day} logged</b>Received at ${t.time}.<br>See you tomorrow!</div></section>` : '<div class="note note--warn"><p>No signal. Your photo and log are safe on this phone.</p></div>'}
    <section class="split">
      <img src="${t.photo}" alt="Your photo for today">
      <dl class="facts">${row('Weight', kg(weightOf(t)))}${row('Workout', t.workout)}${row('Meals on plan', t.meals)}${row('Steps', Number(t.steps).toLocaleString('en-IN'))}${row('Sleep', `${t.sleep} hours`)}${row('Water', `${t.water} glasses`)}${row('Feeling', t.feel)}</dl>
    </section>
    ${t.corrected ? `<div class="note"><p>AFC corrected your weight from ${kg(t.weight)} to ${kg(t.corrected)} after checking the photo.</p></div>` : t.unread ? `<div class="note"><p>${t.checked ? 'AFC checked your number. It is right.' : 'A person will check your number. Your log still counts.'}</p></div>` : ''}
    ${t.took ? `<p class="hint">This log took you ${t.took}.</p>` : ''}
    <button type="button" class="btn btn--dark wide" data-act="go" data-to="progress">See your progress</button>`);
}

function viewProgress() {
  const weeks = weekly();
  const now = [...weeks].reverse().find(Boolean) ?? DEMO.me.startWeight;
  const diff = now - DEMO.me.startWeight;
  const missed = missedDays();
  const cell = (d) => {
    const l = S.logs[d];
    const [c, t] = l?.weight ? ['ok', 'logged'] : l?.excused ? ['excused', 'site fault, not counted'] : l?.missed ? ['missed', 'missed'] : d === S.day ? ['now', 'today'] : ['', 'to come'];
    return `<li class="${c}" aria-label="Day ${d}, ${t}">${String(d).padStart(2, '0')}</li>`;
  };
  return shell('progress', `${diff < -0.05 ? `${kg(-diff)} down` : diff > 0.05 ? `${kg(diff)} up` : 'Level'}`, 'Weekly average, measured against your own start.', `
    <section><h2>Weekly average</h2>
      <ol class="weeks"><li><span>Start</span><b>${kg(DEMO.me.startWeight)}</b><i></i></li>
      ${weeks.map((w, i) => `<li><span>Week ${i + 1}${i + 1 === weekOf(S.day) && S.day % 7 ? ' so far' : ''}</span><b>${w ? kg(w) : 'No logs yet'}</b><i>${w ? `${w <= DEMO.me.startWeight ? '−' : '+'}${Math.abs(w - DEMO.me.startWeight).toFixed(1)}` : ''}</i></li>`).join('')}</ol></section>
    <section><h2>Your 56 days</h2>
      <ol class="days">${Array.from({ length: 56 }, (_, i) => cell(i + 1)).join('')}</ol>
      <p class="legend"><span class="ok">Logged</span><span class="missed">Missed</span>${Object.values(S.logs).some((l) => l.excused) ? '<span class="excused">Site fault, not counted</span>' : ''}<span class="now">Today</span></p></section>
    ${missed.length ? `<section class="card card--dark"><h2>${missed.length} missed ${missed.length === 1 ? 'log' : 'logs'}</h2><p>This is your early warning. If a day is wrong, appeal and a different person decides.</p>
      <ul class="appeals">${missed.map((d) => `<li><span>Day ${d}</span>${S.appeals[d] ? '<em>Appeal sent</em>' : `<button type="button" class="btn btn--ghost" data-act="appeal" data-day="${d}">Appeal</button>`}</li>`).join('')}</ul></section>` : ''}
    <section><h2>Fitness tests</h2><p>Your target: ${DEMO.me.target}.</p>
      <div class="scroll"><table><thead><tr><th scope="col">Test</th><th scope="col">Start</th><th scope="col">Week 4</th><th scope="col">Week 8</th></tr></thead>
      <tbody>${DEMO.me.tests.map((t) => `<tr><th scope="row">${t.name}</th><td>${t.result}</td><td>To come</td><td>To come</td></tr>`).join('')}</tbody></table></div></section>`);
}

/* ---------- Coach ---------- */
// The participant you play in the demo, seen from the coach's side
function meForCoach() {
  const t = today();
  const missed = missedDays();
  const jump = t?.weight && !t.corrected && !t.checked && Math.abs(t.weight - lastWeight()) >= 2;
  const p = { id: 'me', name: DEMO.me.name, start: DEMO.me.startWeight, weeks: weekly(), missed: missed.length, tests: DEMO.me.tests, today: t?.weight && t.sent ? { ...t, weight: weightOf(t) } : null };
  if (S.alert) Object.assign(p, { call: `Pressed the safety button at ${S.alert}`, kind: 'Safety' });
  else if (p.today?.feel === 'In pain or unwell') Object.assign(p, { call: 'In pain or unwell in today\'s log', kind: 'Pain' });
  else if (missed.includes(S.day - 1) && missed.includes(S.day - 2)) Object.assign(p, { call: 'Missed the last 2 logs', kind: 'Missed' });
  if (p.today && (t.unread || jump) && !t.checked && !t.corrected) p.check = t.unread ? 'The number in the photo could not be read.' : 'The weight is very different from the last log.';
  return p;
}
const group = () => [meForCoach(), ...DEMO.people.map((p) => {
  const c = S.checks[p.id];
  return c ? { ...p, check: null, today: { ...p.today, weight: c } } : p;
})];

function viewCoach() {
  const all = group();
  const rank = { Safety: 0, Pain: 1, Weight: 2, Missed: 3 };
  const calls = all.filter((p) => p.call && !S.calls[p.id]).sort((a, b) => rank[a.kind] - rank[b.kind]);
  const checks = all.filter((p) => p.check);
  const not = all.filter((p) => !p.today);
  const done = all.filter((p) => p.today && !(p.call && !S.calls[p.id]) && !p.check);
  const item = (p, line, tag) => `<li><button type="button" data-act="open" data-id="${p.id}" ${openId === p.id ? 'aria-current="true"' : ''}><span><b>${p.name}</b>${esc(line)}</span>${tag ? `<em class="tag tag--${tag.toLowerCase()}">${tag}</em>` : ''}</button></li>`;
  const list = (title, items, empty) => `<section><h2>${title} <span>${items.length}</span></h2>${items.length ? `<ul class="people">${items.join('')}</ul>` : `<p class="hint">${empty}</p>`}</section>`;
  const p = all.find((x) => x.id === openId);
  return `<header class="top"><div class="col col--wide">
      <div class="top__row"><p class="mono">Coach, day ${S.day} of 56</p><button type="button" class="btn btn--line" data-act="logout">Log out</button></div>
      <h1>${calls.length ? `${calls.length} to call today` : 'No calls left today'}</h1>
      <p>${all.length - not.length} of ${all.length} have logged.</p></div></header>
    <main class="panel"><div class="col col--wide coach ${p ? 'coach--open' : ''}">
      <div class="coach__list">
        ${list('Needs a call', calls.map((x) => item(x, x.call, x.kind)), 'Everyone has been called.')}
        ${list('Photos to check', checks.map((x) => item(x, x.check)), 'No photos waiting.')}
        ${list('Not logged yet', not.map((x) => item(x, x.missed ? `${x.missed} missed so far` : 'No missed logs')), 'Everyone has logged.')}
        ${list('Logged, nothing to do', done.map((x) => item(x, `${x.today.time}, feeling ${x.today.feel.toLowerCase()}`)), 'Nobody yet.')}
      </div>
      <div class="coach__detail">${p ? viewPerson(p) : '<p class="hint empty">Choose a person to see their log.</p>'}</div>
    </div></main>`;
}

function viewPerson(p) {
  const last = [...p.weeks].reverse().find(Boolean) ?? p.start;
  const row = (a, b) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`;
  const call = S.calls[p.id];
  const t = p.today;
  const typed = p.id === 'me' ? today()?.weight : t?.weight;
  return `<button type="button" class="back back--text" data-act="open" data-id="">${icon.back}Back to list</button>
    <h2 class="person" tabindex="-1">${p.name}</h2>
    ${p.call && !call ? `<div class="note note--warn"><p>${esc(p.call)}</p></div>` : ''}
    ${p.check ? `<section class="card card--dark check"><img src="${p.id === 'me' ? today().photo : samplePhoto(word(), p.photo)}" alt="Photo sent with today's log">
      <form data-form="check" data-id="${p.id}" novalidate><h3>Check the number</h3><p>${esc(p.check)}</p><p>Typed: <b>${kg(typed)}</b></p>
      <div class="field"><label for="fix">Number in the photo</label><div class="unit"><input id="fix" name="fix" inputmode="decimal" maxlength="5" autocomplete="off"><span>kg</span></div><p class="err"></p></div>
      <div class="two"><button class="btn btn--green" type="submit">Save number</button><button type="button" class="btn btn--ghost" data-act="right" data-id="${p.id}">Typed is right</button></div></form></section>` : ''}
    <dl class="facts">${t ? `${row('Weight today', kg(t.weight))}${row('Logged at', t.time)}${row('Feeling', t.feel)}${t.workout ? row('Workout', t.workout) + row('Meals on plan', t.meals) + row('Steps', Number(t.steps).toLocaleString('en-IN')) + row('Sleep', `${t.sleep} hours`) + row('Water', `${t.water} glasses`) : ''}` : row('Today', 'Not logged yet')}
      ${row('Weekly average', `${kg(last)} (start ${kg(p.start)})`)}${row('Missed logs', p.missed)}</dl>
    ${call ? `<section class="card"><h3>Call recorded at ${call.time}</h3><p><b>What you saw:</b> ${esc(call.saw)}</p><p><b>What you advised:</b> ${esc(call.advised)}</p>${call.why ? `<p><b>Why:</b> ${esc(call.why)}</p>` : ''}</section>`
    : `<form class="card" data-form="call" data-id="${p.id}" novalidate><h3>Record a call</h3>
      <div class="field" data-field="saw"><label for="saw">What you saw</label><textarea id="saw" name="saw" rows="2"></textarea><p class="err"></p></div>
      <div class="field" data-field="advised"><label for="advised">What you advised</label><textarea id="advised" name="advised" rows="2"></textarea><p class="err"></p></div>
      <div class="field"><label for="why">Why (optional)</label><textarea id="why" name="why" rows="2"></textarea></div>
      <button class="btn btn--dark" type="submit">Save call</button></form>`}`;
}

/* ---------- Rendering ---------- */
function render(focus = false) {
  if (S.role === 'coach') screen = 'coach';
  else if (S.role && !['today', 'progress'].includes(screen)) screen = 'today';
  else if (!S.role && !['phone', 'code'].includes(screen)) screen = 'phone';
  $('#view').innerHTML = views[screen]();
  document.body.dataset.screen = screen;
  if (focus) {
    scrollTo(0, 0);
    const h = $('h1');
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }
}
const go = (to) => { screen = to; render(true); };

/* ---------- Photo ---------- */
// A drawn stand-in for a real scale photo
function samplePhoto(text, num) {
  const c = document.createElement('canvas');
  c.width = 480; c.height = 600;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 600);
  g.addColorStop(0, '#9a9a9a'); g.addColorStop(1, '#5c5c5c');
  x.fillStyle = g; x.fillRect(0, 0, 480, 600);
  x.fillStyle = '#ededed'; x.beginPath(); x.roundRect(70, 60, 300, 320, 40); x.fill();
  x.fillStyle = '#d0d0d0';
  for (const l of [120, 250]) { x.beginPath(); x.roundRect(l, 190, 70, 150, 35); x.fill(); }
  x.fillStyle = '#1d1d1d'; x.beginPath(); x.roundRect(130, 90, 180, 78, 10); x.fill();
  x.fillStyle = '#b5e678'; x.font = '500 50px "Geist Mono", monospace'; x.textAlign = 'center'; x.fillText(num, 220, 146);
  x.translate(320, 470); x.rotate(-0.12);
  x.fillStyle = '#fff'; x.fillRect(-120, -48, 240, 96);
  x.fillStyle = '#1d1d1d'; x.font = '700 54px Oswald, sans-serif'; x.fillText(text.toUpperCase(), 0, 20);
  return c.toDataURL('image/jpeg', 0.75);
}

// Light and sharpness are really measured. Reading the scale and the word needs a server, so the demo simulates those.
function photoProblem(canvas) {
  const w = 160; const h = Math.round((canvas.height / canvas.width) * w);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(canvas, 0, 0, w, h);
  const px = x.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < g.length; i++) { g[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11; sum += g[i]; }
  if (sum / g.length < 35) return 'The photo is too dark. Turn on a light and try again.';
  if (sum / g.length > 240) return 'The photo is too bright. Move away from the light and try again.';
  let a = 0; let b = 0; let n = 0;
  for (let r = 1; r < h - 1; r++) for (let k = 1; k < w - 1; k++) {
    const i = r * w + k;
    const v = g[i - 1] + g[i + 1] + g[i - w] + g[i + w] - 4 * g[i];
    a += v; b += v * v; n++;
  }
  return b / n - (a / n) ** 2 < 10 ? 'The photo is blurry. Hold the phone still and try again.' : '';
}

const cam = $('#cam');
let stream = null;
let run = 0;
let failed = 0;
const stopCam = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; };
const closeCam = () => { run++; stopCam(); if (cam.open) cam.close(); };
cam.addEventListener('close', () => { run++; stopCam(); });

const camHead = (small, big) => `<div class="cam__head"><button type="button" class="back" data-act="camclose" aria-label="Close camera">${icon.back}</button><small>${small}</small><strong>${big}</strong></div>`;

async function openCam() {
  if (!(parseFloat(S.draft.weight) > 0)) {
    setErr('weight', 'Type your weight first.');
    $('#weight').focus();
    return;
  }
  const id = ++run;
  if (!cam.open) cam.showModal();
  cam.innerHTML = `${camHead('Write today\'s word on paper', word())}
    <div class="cam__view"><video playsinline muted autoplay></video><p class="cam__tip">Starting the camera</p></div>
    <div class="cam__foot"><button type="button" class="shutter" data-act="shoot" aria-label="Take photo" disabled></button><button type="button" class="link" data-act="sample">Use a sample photo</button></div>`;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } } });
    if (id !== run) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s;
    const v = $('video', cam);
    v.srcObject = s;
    await v.play();
    if (id !== run) return;
    $('.cam__tip', cam).textContent = 'Scale and word both in frame';
    $('.shutter', cam).disabled = false;
  } catch (e) {
    if (id !== run) return;
    stopCam();
    const inApp = /Instagram|FBAN|FBAV/i.test(navigator.userAgent);
    const why = inApp ? 'The camera cannot open inside this app. Tap the menu and choose Open in browser.'
      : e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it in your browser settings, then try again.'
        : 'No camera was found on this device.';
    $('.cam__view', cam).innerHTML = `<div class="cam__msg"><p>${why}</p><button type="button" class="btn btn--green" data-act="camera">Try again</button></div>`;
    $('.shutter', cam).hidden = true;
  }
}

function shoot() {
  const v = $('video', cam);
  if (!v?.videoWidth) return;
  const c = document.createElement('canvas');
  const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
  c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  // Redrawing the picture leaves out any location data
  checkPhoto(c.toDataURL('image/jpeg', 0.72), photoProblem(c));
}

async function checkPhoto(src, problem) {
  stopCam();
  const id = ++run;
  const unread = S.sim.unread;
  const rows = ['Clear photo', 'Scale visible', 'Code word seen', unread ? 'Number not readable' : 'Number matches'];
  cam.innerHTML = `${camHead('Photo check', 'Checking')}
    <div class="cam__check"><img src="${src}" alt="The photo you took"><ul>${rows.map((r) => `<li><i>${icon.check}</i>${r}</li>`).join('')}</ul><div class="cam__end" role="status"></div></div>`;
  const li = $$('li', cam);
  const end = $('.cam__end', cam);
  await wait(350);
  if (id !== run) return;
  if (problem) {
    failed++;
    li[0].classList.add('no');
    li[0].lastChild.textContent = 'Photo not clear';
    $('strong', cam).textContent = 'Take it again';
    end.innerHTML = `<p>${problem}</p><button type="button" class="btn btn--green wide" data-act="camera">Retake</button>${failed > 1 ? '<button type="button" class="btn btn--ghost wide" data-act="person">Let a person check it</button>' : ''}`;
    cam.dataset.src = src;
    return;
  }
  for (const [i, el] of li.entries()) {
    el.classList.add(i === 3 && unread ? 'warn' : 'yes');
    await wait(300);
    if (id !== run) return;
  }
  $('strong', cam).textContent = unread ? 'Saved' : 'Looks good';
  end.innerHTML = `<p>${unread ? 'A person will check the number. Your log still counts.' : offline() ? 'No signal. The photo is kept on your phone.' : 'Uploading'}</p>${offline() ? '' : '<div class="bar"><i></i></div>'}`;
  await wait(1300);
  if (id === run) keepPhoto(src, unread);
}
function keepPhoto(src, unread) {
  failed = 0;
  Object.assign(S.draft, { photo: src, unread });
  save();
  closeCam();
  render();
  $('input[name=workout]')?.focus({ preventScroll: true });
}

/* ---------- Actions ---------- */
const setErr = (field, msg) => {
  const box = $(`[data-field="${field}"]`);
  const e = box && $('.err', box);
  if (!e) return;
  e.textContent = msg;
  $$('input,textarea', box).forEach((i) => i.setAttribute('aria-invalid', String(!!msg)));
};

function send() {
  let n = 0;
  if (offline()) return;
  for (const l of Object.values(S.logs)) if (l.weight && !l.sent) { l.sent = true; l.time = clock(); n++; }
  if (n) { save(); render(); toast('Back online. Your saved log was sent.'); }
}

const sheet = $('#sheet');
const openSheet = (html) => { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); };
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });

const toggle = (key, label, text) => `<label class="switch"><span><b>${label}</b>${text}</span><input type="checkbox" role="switch" data-sim="${key}" ${S.sim[key] ? 'checked' : ''}></label>`;
const controls = () => openSheet(`<h2>Demo controls</h2>
  <p>Show how the app behaves when things go wrong. This panel is not part of the real app.</p>
  ${toggle('offline', 'No signal', 'Logs wait on the phone, then send.')}
  ${toggle('unread', 'Scale cannot be read', 'The number goes to a person.')}
  ${toggle('down', 'Site is down today', 'The day is not counted as missed.')}
  <div class="stack">
    ${S.role ? `<button type="button" class="btn btn--green" data-act="switch">Switch to ${S.role === 'coach' ? 'participant' : 'coach'}</button>` : ''}
    ${S.role && S.day < 56 ? `<button type="button" class="btn btn--line" data-act="next">Skip to day ${S.day + 1}</button>` : ''}
    <button type="button" class="btn btn--line" data-act="reset">Start the demo again</button>
    <button type="button" class="btn btn--dark" data-act="close">Close</button></div>
  <p class="hint">Everything stays in this browser. The word and number checks are simulated. Please use made-up details.</p>`);

const acts = {
  go: (b) => go(b.dataset.to),
  as: (b) => { pending = b.dataset.role; go('code'); },
  fill: () => { $('#code').value = DEMO.code; $('#code').focus(); },
  controls,
  close: () => sheet.close(),
  camera: openCam,
  camclose: closeCam,
  shoot,
  sample: () => checkPhoto(samplePhoto(word(), parseFloat(S.draft.weight).toFixed(1)), ''),
  person: () => keepPhoto(cam.dataset.src, true),
  safety: () => openSheet(`<h2>In pain or feeling unwell?</h2><p>Stop exercising. Press the button and a named AFC person is alerted at once.</p>
    <div class="stack"><button type="button" class="btn btn--red" data-act="alert">Alert AFC now</button><button type="button" class="btn btn--line" data-act="close">Cancel</button></div>
    <p class="hint">In an emergency, call 112. This is a demo, so no real person will be told.</p>`),
  alert: () => {
    S.alert = clock(); delete S.calls.me; save();
    openSheet(`<h2>Alert recorded</h2><p>In the real app, your AFC contact would now be calling you. This is a demo, so nobody has been told. If you need help, call 112.</p><div class="stack"><button type="button" class="btn btn--dark" data-act="close">Close</button></div>`);
  },
  appeal: (b) => openSheet(`<form data-form="appeal" data-day="${b.dataset.day}" novalidate><h2>Appeal day ${b.dataset.day}</h2><div class="field" data-field="reason"><label for="reason">What happened?</label><textarea id="reason" name="reason" rows="3"></textarea><p class="err"></p></div>
    <div class="stack"><button class="btn btn--green" type="submit">Send appeal</button><button type="button" class="btn btn--line" data-act="close">Cancel</button></div></form>`),
  switch: () => { S.role = S.role === 'coach' ? 'participant' : 'coach'; openId = null; save(); sheet.close(); go(S.role === 'coach' ? 'coach' : 'today'); },
  logout: () => { S.role = null; openId = null; save(); go('phone'); },
  next: () => {
    const t = S.logs[S.day];
    if (!t?.weight) S.logs[S.day] = S.sim.down ? { excused: true } : { missed: true };
    else delete t.photo;
    S.day++; S.draft = {}; S.alert = null; S.calls = {}; S.checks = {}; S.sim.down = false; openId = null;
    save(); sheet.close(); render(true);
  },
  reset: () => { S = fresh(); openId = null; save(); sheet.close(); go('phone'); },
  open: (b) => {
    const from = openId;
    openId = b.dataset.id || null;
    const y = scrollY;
    render();
    if (openId) { if (innerWidth < 900) scrollTo(0, 0); else scrollTo(0, y); $('.person')?.focus({ preventScroll: true }); } else $(`[data-act=open][data-id="${from}"]`)?.focus();
  },
  right: (b) => settle(b.dataset.id, null),
};
let pending = null;

function settle(id, value) {
  if (id === 'me') Object.assign(today(), value ? { corrected: value } : { checked: true });
  else S.checks[id] = value || DEMO.people.find((p) => p.id === id).today.weight;
  save(); render();
  toast(value ? `Saved as ${kg(value)}.` : 'Typed number kept.');
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b) acts[b.dataset.act](b);
});

document.addEventListener('change', (e) => {
  const k = e.target.dataset.sim;
  if (k) { S.sim[k] = e.target.checked; save(); if (k === 'offline') send(); }
});

document.addEventListener('input', (e) => {
  const f = e.target.closest('form');
  if (f?.dataset.form !== 'log') return;
  const { name, value } = e.target;
  S.draft.began ??= Date.now();
  S.draft[name] = value;
  setErr(name, '');
  if (name === 'weight') $('#weight-note').textContent = weightNote();
  if (name === 'feel') $('#unwell').hidden = value !== 'In pain or unwell';
  save();
});

const num = (v, lo, hi) => { const n = parseFloat(String(v).replace(',', '.')); return n >= lo && n <= hi ? n : null; };
const forms = {
  phone(f) {
    const n = f.phone.value.replace(/\D/g, '');
    if (n.length !== 10) { $('#phone-e').textContent = 'Enter your 10-digit phone number.'; f.phone.focus(); return; }
    pending = n === DEMO.coachPhone ? 'coach' : 'participant';
    go('code');
  },
  code(f) {
    if (f.code.value.trim() !== DEMO.code) { $('#code-e').textContent = `That code is not right. The demo code is ${DEMO.code}.`; f.code.focus(); return; }
    S.role = pending || 'participant';
    save();
    go(S.role === 'coach' ? 'coach' : 'today');
  },
  log() {
    const d = S.draft;
    const bad = [];
    const need = (k, ok, msg) => { setErr(k, ok ? '' : msg); if (!ok) bad.push(k); };
    need('weight', num(d.weight, 25, 300), 'Type your weight in kg, for example 72.4.');
    need('photo', d.photo, 'Take today\'s photo.');
    need('workout', d.workout, 'Choose one.');
    need('meals', d.meals, 'Choose one.');
    need('steps', num(d.steps, 0, 200000) !== null, 'Add steps.');
    need('sleep', num(d.sleep, 0, 24) !== null, 'Add hours.');
    need('water', num(d.water, 0, 60) !== null, 'Add glasses.');
    need('feel', d.feel, 'Choose one.');
    if (bad.length) { $(`[data-field="${bad[0]}"] :is(input,button)`).focus(); return; }
    const secs = Math.round((Date.now() - (d.began || Date.now())) / 1000);
    const took = secs > 3 && secs < 900 ? `${secs >= 60 ? `${Math.floor(secs / 60)} min ` : ''}${secs % 60} s` : '';
    const { began, ...rest } = d;
    S.logs[S.day] = { ...rest, weight: num(d.weight, 25, 300), steps: num(d.steps, 0, 200000), sleep: num(d.sleep, 0, 24), water: num(d.water, 0, 60), took, sent: !offline(), time: clock() };
    S.draft = {};
    save();
    go('today');
  },
  check(f) {
    const v = num(f.fix.value, 25, 300);
    if (!v) { $('.err', f).textContent = 'Type the number you see, for example 72.4.'; f.fix.focus(); return; }
    settle(f.dataset.id, v);
  },
  call(f) {
    const saw = f.saw.value.trim(); const advised = f.advised.value.trim();
    setErr('saw', saw ? '' : 'Add what you saw.');
    setErr('advised', advised ? '' : 'Add what you advised.');
    if (!saw || !advised) { (saw ? f.advised : f.saw).focus(); return; }
    S.calls[f.dataset.id] = { saw, advised, why: f.why.value.trim(), time: clock() };
    save(); render(); $('.person')?.focus({ preventScroll: true });
    toast('Call saved.');
  },
  appeal(f) {
    const r = f.reason.value.trim();
    if (!r) { setErr('reason', 'Tell us what happened.'); f.reason.focus(); return; }
    S.appeals[f.dataset.day] = r;
    save(); sheet.close(); render();
    toast('Appeal sent. A different person will decide.');
  },
};
document.addEventListener('submit', (e) => { e.preventDefault(); forms[e.target.dataset.form]?.(e.target); });

addEventListener('online', send);
addEventListener('pagehide', stopCam);
render();
