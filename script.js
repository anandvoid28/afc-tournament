// Where enquiries are sent. Leave empty until AFC has a form service or API.
// While it is empty the form checks the answers but sends nothing, and says so.
const ENQUIRY_ENDPOINT = '';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('js');

// Mobile menu
const menuBtn = $('.menu-btn');
const menu = $('#menu');
const setMenu = (open) => {
  menu.hidden = !open;
  menuBtn.setAttribute('aria-expanded', String(open));
};
menuBtn.addEventListener('click', () => setMenu(menu.hidden));
menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('.nav')) setMenu(false); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); }
});

// Notices for parts that are not live yet
const notice = $('#notice');
$$('[data-notice]').forEach((b) => b.addEventListener('click', () => {
  $('h2', notice).textContent = b.dataset.notice;
  $('p', notice).textContent = b.dataset.noticeText;
  notice.showModal();
}));
notice.addEventListener('click', (e) => { if (e.target === notice) notice.close(); });

// 56-day grid fills in once
const grid = $('.grid56');
$$('.day', grid).forEach((d, i) => d.style.setProperty('--i', i));
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { grid.classList.add('in'); io.disconnect(); }
  }, { rootMargin: '0px 0px -25% 0px' });
  io.observe(grid);
} else grid.classList.add('in');

// Daily log swipe row (mobile)
const track = $('.steps');
const steps = $$('.step', track);
const dots = $$('.dots button');
const offset = (i) => steps[i].offsetLeft - steps[0].offsetLeft;
const markDot = () => {
  const max = track.scrollWidth - track.clientWidth;
  let now = 0;
  steps.forEach((s, i) => { if (offset(i) <= track.scrollLeft + s.offsetWidth / 2) now = i; });
  if (max > 4 && track.scrollLeft >= max - 4) now = steps.length - 1;
  dots.forEach((d, i) => d.setAttribute('aria-current', String(i === now)));
};
track.addEventListener('scroll', markDot, { passive: true });
addEventListener('resize', markDot);
dots.forEach((d, i) => d.addEventListener('click', () => {
  track.scrollTo({ left: offset(i), behavior: calm ? 'auto' : 'smooth' });
}));
markDot();

// Enquiry form
const form = $('#enquiry-form');
const status = $('.form__status', form);

// Records which advert, Reel or link the visitor came from
const query = new URLSearchParams(location.search);
form.elements.source.value = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']
  .map((k) => query.get(k)).filter(Boolean).join(' / ') || document.referrer || 'direct';

const checks = {
  name: (v) => (v.trim() ? '' : 'Enter your name.'),
  phone: (v) => (/^\+?\d{10,15}$/.test(v.replace(/[\s()-]/g, '')) ? '' : 'Enter a full phone number, for example +91 98765 43210.'),
  question: (v) => (v.trim() ? '' : 'Tell us what you would like to know.'),
  adult: (v) => (v ? '' : 'Choose yes or no.'),
};
const check = (key) => {
  const field = form.elements[key];
  const msg = checks[key](field.value);
  $(`#${key}-e`).textContent = msg;
  if (field.setAttribute) field.setAttribute('aria-invalid', String(!!msg));
  return !msg;
};
const say = (text) => { status.textContent = text; status.focus(); };

form.addEventListener('input', (e) => {
  const key = e.target.name;
  if (checks[key] && $(`#${key}-e`).textContent) check(key);
});
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  status.textContent = '';
  const bad = Object.keys(checks).filter((k) => !check(k));
  if (bad.length) {
    const field = form.elements[bad[0]];
    (field.focus ? field : field[0]).focus();
    return;
  }
  if (form.elements.adult.value === 'no') {
    say('The tournament is only for adults aged 18 and over, so we cannot take this enquiry.');
    return;
  }
  if (!ENQUIRY_ENDPOINT) {
    say('This is a preview. Your answers look right, but the form is not connected yet, so nothing was sent.');
    return;
  }
  const btn = $('button[type=submit]', form);
  btn.disabled = true;
  try {
    const res = await fetch(ENQUIRY_ENDPOINT, {
      method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form),
    });
    if (!res.ok) throw new Error(res.status);
    form.reset();
    say('Enquiry sent. AFC will reply on WhatsApp.');
  } catch {
    say('Your enquiry did not go through. Check your connection and send it again.');
  }
  btn.disabled = false;
});
