// ---------- Mobile menu ----------
const toggle = document.querySelector('.nav-toggle');
const links = document.getElementById('nav-links');
const setMenu = open => {
  links.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', open);
};
toggle.addEventListener('click', () => setMenu(!links.classList.contains('open')));
links.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
document.addEventListener('click', e => {
  if (links.classList.contains('open') && !e.target.closest('.nav')) setMenu(false);
});

// ---------- Active nav link on scroll ----------
const navMap = {};
links.querySelectorAll('a[href^="#"]:not(.btn)').forEach(a => { if (a.getAttribute('href') !== '#enquiry') navMap[a.getAttribute('href').slice(1)] = a; });
const sectionObs = new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (en.isIntersecting && navMap[en.target.id]) {
      Object.values(navMap).forEach(a => a.classList.remove('active'));
      navMap[en.target.id].classList.add('active');
    }
  });
}, { rootMargin: '-45% 0px -50% 0px' });
Object.keys(navMap).forEach(id => { const s = document.getElementById(id); if (s) sectionObs.observe(s); });

// ---------- Reveal on scroll ----------
const revealEls = document.querySelectorAll('.section-head, .room-card, .about-text, .about-media, .amenity-grid, .gallery-grid, .menu-pages, .contact-info, .contact-form');
revealEls.forEach(el => el.classList.add('reveal'));
const revealObs = new IntersectionObserver(entries => {
  entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); revealObs.unobserve(en.target); } });
}, { threshold: 0.12 });
revealEls.forEach(el => revealObs.observe(el));

// ---------- Footer year ----------
document.getElementById('year').textContent = new Date().getFullYear();

// ---------- Gallery lightbox ----------
// Items are looked up on each open, so photos added by the owner are included.
const LB_SEL = '.gallery-grid button[data-full], .rf-media button[data-full], .menu-pages button[data-full]';
let items = [];
const lb = document.getElementById('lightbox');
const lbImg = lb.querySelector('img');
let idx = 0;
const show = i => {
  idx = (i + items.length) % items.length;
  const thumb = items[idx].querySelector('img');
  lbImg.src = items[idx].dataset.full;
  lbImg.alt = thumb.alt;
};
const openLb = i => { show(i); lb.classList.add('open'); lb.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; };
const closeLb = () => { lb.classList.remove('open'); lb.setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; };
document.addEventListener('click', e => {
  const btn = e.target.closest(LB_SEL);
  if (!btn || document.body.classList.contains('owner-editing')) return;
  // Menu pages browse among themselves; photos browse among photos.
  const group = btn.closest('.menu-pages, .food-grid');
  items = group ? [...group.querySelectorAll('button[data-full]')] : [...document.querySelectorAll(LB_SEL)].filter(b => !b.closest('.menu-pages, .food-grid'));
  openLb(items.indexOf(btn));
});
lb.querySelector('.lb-close').onclick = closeLb;
lb.querySelector('.lb-prev').onclick = e => { e.stopPropagation(); show(idx - 1); };
lb.querySelector('.lb-next').onclick = e => { e.stopPropagation(); show(idx + 1); };
lb.addEventListener('click', e => { if (e.target === lb || e.target.tagName === 'FIGURE') closeLb(); });
document.addEventListener('keydown', e => {
  if (!lb.classList.contains('open')) return;
  if (e.key === 'Escape') closeLb();
  if (e.key === 'ArrowLeft') show(idx - 1);
  if (e.key === 'ArrowRight') show(idx + 1);
});
// Swipe on phones
let touchX = null;
lb.addEventListener('touchstart', e => { touchX = e.touches[0].clientX; }, { passive: true });
lb.addEventListener('touchend', e => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  if (Math.abs(dx) > 40) show(idx + (dx < 0 ? 1 : -1));
  touchX = null;
});

const form = document.getElementById('enquiry-form');

// Guest rows: 1 room follows occupancy (1, 2 or 3 guests); 2+ rooms get one lead guest per room
const guestRows = document.getElementById('guest-rows');
const MAX_GUEST_ROWS = 10;
const roomCount = () => Number(document.getElementById('room-count')?.textContent) || 1;
const renderGuests = () => {
  const perRoom = roomCount() > 1;
  const n = perRoom ? roomCount() : ({ 'Single occupancy': 1, 'Double occupancy': 2, 'Triple occupancy': 3 }[form.elements.occupancy.value] || 1);
  const legend = guestRows.closest('fieldset')?.querySelector('legend');
  if (legend) legend.innerHTML = perRoom ? 'Guest details <small>(one lead guest for each room)</small>' : 'Guest details <small>(if enquiring for someone else)</small>';
  const old = {};
  guestRows.querySelectorAll('input, select').forEach(i => old[i.name] = i.value);
  guestRows.innerHTML = '';
  for (let i = 1; i <= n; i++) {
    const row = document.createElement('div');
    row.className = 'guest-row';
    row.innerHTML = `<span class="gn">${i}</span>
      <div class="guest-fields">
        <input type="text" name="guest${i}_name" placeholder="${perRoom ? `Room ${i} guest name` : `Guest ${i} name`}" aria-label="${perRoom ? `Room ${i} guest name` : `Guest ${i} name`}" autocomplete="off">
        <span class="phone-wrap"><span class="cc-pick"><span class="cc-face" aria-hidden="true">🇮🇳 +91</span><select name="guest${i}_cc" aria-label="Guest ${i} country code"></select></span><input type="tel" name="guest${i}_mobile" placeholder="Mobile (optional)" aria-label="Guest ${i} mobile" inputmode="numeric" maxlength="18" autocomplete="off"></span>
        <small class="field-err" aria-live="polite"></small>
      </div>`;
    guestRows.appendChild(row);
    if (window.qfbWireGuestPhone) window.qfbWireGuestPhone(row, old[`guest${i}_cc`]);
    row.querySelectorAll('input').forEach(inp => { if (old[inp.name]) { inp.value = old[inp.name]; inp.dispatchEvent(new Event('input')); } });
  }
};
form.elements.occupancy.addEventListener('change', renderGuests);

// Occupancy buttons in the enquiry form (replace the old drop-down)
function setFormOcc(o) {
  form.elements.occupancy.value = { single: 'Single occupancy', double: 'Double occupancy', triple: 'Triple occupancy' }[o];
  form.querySelectorAll('.tariff-card[data-form-occ]').forEach(c => {
    const on = c.dataset.formOcc === o;
    c.classList.toggle('selected', on);
    c.setAttribute('aria-checked', on);
  });
  form.elements.occupancy.dispatchEvent(new Event('change'));
}
form.querySelectorAll('.tariff-card[data-form-occ]').forEach(card => {
  card.addEventListener('click', () => setFormOcc(card.dataset.formOcc));
  card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFormOcc(card.dataset.formOcc); } });
});
renderGuests();

// Check-in can't be before today. Uses the visitor's own date, not UTC: toISOString() is UTC,
// which in India is still yesterday between midnight and 5:30 am.
const today = (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date());
form.elements.checkin.min = today;
form.elements.checkin2.min = today;

// ---------- Enquiry form ----------
// No automated sending: the guest taps the hotel's WhatsApp number or email (in the form and in
// the hourglass). Both open with only what the guest has actually entered on this page:
// contact details, dates, guests and message (not the estimate, which is for the guest only).
// e.g. "Wed, 16 Dec 2026"
const longDate = iso => {
  const d = new Date(iso + 'T00:00:00');
  return `${d.toLocaleDateString('en-GB', { weekday: 'short' })}, ${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'short' })} ${d.getFullYear()}`;
};
// kind 'wa' uses WhatsApp *bold* headings; 'mail' is plain text
const enquiryText = (kind = 'wa') => {
  const f = enqData();
  // emoji stays outside the *bold* marks so WhatsApp still bolds the words
  const h = t => { const [ic, ...w] = t.split(' '); return kind === 'wa' ? `${ic} *${w.join(' ')}*` : `${ic} ${w.join(' ').toUpperCase()}`; };
  const LINE = '────────────';
  const sections = [];
  const add = (title, lines) => { lines = lines.filter(Boolean); if (lines.length) sections.push([h(title), ...lines].join('\n')); };
  add('👤 Contact', [
    f.get('name') && `Name: ${f.get('name')}`,
    f.get('phone') && `Mobile: ${f.get('phone')}`,
    f.get('email') && `Email: ${f.get('email')}`
  ]);
  const ci = f.get('checkin'), ci2 = stay2On() ? f.get('checkin2') : '';
  add(ci2 ? '📅 Stay 1' : '📅 Stay', [
    ci && `Check-in: ${longDate(ci)}`,
    nights > 0 && `Nights: ${nights}`,
    ci && nights > 0 && `Check-out: ${longDate(addDays(ci, nights))}`,
    (ci || rooms > 1) && `Rooms: ${rooms}`
  ]);
  if (ci2) add('📅 Stay 2', [
    `Check-in: ${longDate(ci2)}`,
    nights2 > 0 && `Nights: ${nights2}`,
    nights2 > 0 && `Check-out: ${longDate(addDays(ci2, nights2))}`,
    `Rooms: ${rooms2}`
  ]);
  const perRoom = roomCount() > 1;
  add(perRoom ? '🛏️ Guests (one per room)' : '🛏️ Guests', Array.from({ length: MAX_GUEST_ROWS }, (_, k) => k + 1).map(i => {
    const n = f.get(`guest${i}_name`), m = f.get(`guest${i}_mobile`);
    return (n || m) && `${perRoom ? 'Room' : 'Guest'} ${i}: ${n || '-'}${m ? ` (${m})` : ''}`;
  }));
  add('💬 Message', [f.get('message')]);
  const hello = 'Hello QFB Hotel 👋\nI would like to make a booking enquiry.';
  if (!sections.length) return `${hello}\n\nThank you!`;
  // each section starts under a thin line, and one more line closes the list
  return `${hello}\n\n${sections.map(s => `${LINE}\n${s}`).join('\n')}\n${LINE}\nThank you!`;
};
const waUrl = () => `https://wa.me/918310516238?text=${encodeURIComponent(enquiryText('wa'))}`;
const mailUrl = () => 'mailto:qfbhotel@gmail.com?subject=' + encodeURIComponent('Booking enquiry') + '&body=' + encodeURIComponent(enquiryText('mail'));
// A mobile number that was typed in but isn't valid (Your Mobile or a guest's) stops the tap:
// WhatsApp / email don't open, the page goes to that box and shows what's wrong.
const badMobile = () => [phoneIn, ...form.querySelectorAll('#guest-rows input[type=tel]')].find(i => i.value.trim() && !i.checkValidity());
const stopIfBadMobile = e => {
  const bad = badMobile();
  if (!bad) return false;
  e.preventDefault();
  bad.dispatchEvent(new Event('invalid'));
  bad.scrollIntoView({ block: 'center', behavior: 'smooth' });
  bad.focus({ preventScroll: true });
  return true;
};
// ---------- Email on a computer: many computers have no mail app set up, so a mailto: link does nothing.
// On a computer (mouse pointer), tapping any hotel email link shows a small choice instead:
// Gmail in the browser, Outlook in the browser, the computer's mail app, or copy the address and message.
// Phones keep opening their mail app directly.
const HOTEL_EMAIL = 'qfbhotel@gmail.com';
// Phones and tablets open their own mail app; everything else (computers) gets the choice.
const isComputer = () => !/Android|iPhone|iPad|iPod|Mobi|Tablet|Silk|Kindle/i.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
function mailChoice(subject, body) {
  let box = document.getElementById('mail-pick');
  if (!box) {
    box = document.createElement('div');
    box.id = 'mail-pick'; box.className = 'mp-backdrop';
    box.innerHTML = `<div class="mp-box" role="dialog" aria-modal="true" aria-labelledby="mp-title">
      <h3 id="mp-title">Send an email to ${HOTEL_EMAIL}</h3>
      <p>Choose how to write it. Your details are already filled in.</p>
      <div class="mp-actions">
        <a class="btn btn-small" id="mp-gmail" target="_blank" rel="noopener">Open Gmail</a>
        <a class="btn btn-small" id="mp-outlook" target="_blank" rel="noopener">Open Outlook</a>
        <a class="btn btn-small btn-outline-dark" id="mp-app">Mail app on this computer</a>
        <button type="button" class="btn btn-small btn-outline-dark" id="mp-copy">Copy email address and message</button>
      </div>
      <p class="mp-note" id="mp-note" aria-live="polite"></p>
      <button type="button" class="mp-close" aria-label="Close">×</button>
    </div>`;
    document.body.appendChild(box);
    const close = () => box.classList.remove('open');
    box.addEventListener('click', e => { if (e.target === box || e.target.closest('.mp-close')) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    box.querySelectorAll('#mp-gmail, #mp-outlook, #mp-app').forEach(a => a.addEventListener('click', () => setTimeout(close, 300)));
  }
  const q = encodeURIComponent;
  box.querySelector('#mp-gmail').href = `https://mail.google.com/mail/?view=cm&fs=1&to=${HOTEL_EMAIL}${subject ? '&su=' + q(subject) : ''}${body ? '&body=' + q(body) : ''}`;
  box.querySelector('#mp-outlook').href = `https://outlook.live.com/mail/0/deeplink/compose?to=${HOTEL_EMAIL}${subject ? '&subject=' + q(subject) : ''}${body ? '&body=' + q(body) : ''}`;
  box.querySelector('#mp-app').href = `mailto:${HOTEL_EMAIL}${subject || body ? '?' : ''}${subject ? 'subject=' + q(subject) : ''}${subject && body ? '&' : ''}${body ? 'body=' + q(body) : ''}`;
  const note = box.querySelector('#mp-note'); note.textContent = '';
  box.querySelector('#mp-copy').onclick = async () => {
    const text = `To: ${HOTEL_EMAIL}` + (subject ? `\nSubject: ${subject}` : '') + (body ? `\n\n${body}` : '');
    try { await navigator.clipboard.writeText(text); note.textContent = 'Copied. Paste it into any email to ' + HOTEL_EMAIL + '.'; }
    catch { note.textContent = 'Please write to ' + HOTEL_EMAIL; }
  };
  box.classList.add('open');
  box.querySelector('#mp-gmail').focus();
}
window.qfbMailChoice = mailChoice;
// Plain hotel email links (top bar, Contact section)
document.querySelectorAll(`a[href^="mailto:${HOTEL_EMAIL}"]:not(.egc-mail)`).forEach(a => a.addEventListener('click', e => {
  if (!isComputer()) return;
  e.preventDefault(); mailChoice('', '');
}));

// Saves one enquiry copy straight to Firestore (no Firebase library needed, so it works even before
// the rest of the page has loaded). keepalive + plain-text body: the request still finishes when the
// phone switches to WhatsApp or the mail app straight away, on every browser.
const ENQ_DB = 'https://firestore.googleapis.com/v1/projects/qfb-hotel-b522a/databases/(default)/documents';
const ENQ_KEY = 'AIzaSyCmQzqaoFYAJ7i2rsstCExFQWU3SDzSuvQ';
async function sendEnquiryCopy(data) {
  const fields = {};
  Object.entries(data).forEach(([k, v]) => { fields[k] = { stringValue: String(v ?? '').slice(0, 600) }; });
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const body = JSON.stringify({ writes: [{
    update: { name: `${ENQ_DB.split('/v1/')[1]}/enquiries/${id}`, fields },
    currentDocument: { exists: false },
    updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }]
  }] });
  const res = await fetch(`${ENQ_DB}:commit?key=${ENQ_KEY}`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body });
  if (!res.ok) throw new Error('refused ' + res.status + ': ' + ((await res.text().catch(() => '')).match(/"message":\s*"([^"]*)/)?.[1] || ''));
}

// A copy of what the guest is sending also goes to the owner's Enquiries list (Firebase, free).
// Saved only when a name or mobile is filled in, and only once for the same details.
let lastSavedCopy = '';
const saveEnquiryCopy = via => {
  const f = enqData();
  const name = (f.get('name') || '').trim(), phone = f.get('phone') || '';
  if (!name && !phone) return;
  const ci = f.get('checkin'), ci2 = stay2On() ? f.get('checkin2') : '';
  const guests = Array.from({ length: MAX_GUEST_ROWS }, (_, k) => k + 1).map(i => {
    const n = f.get(`guest${i}_name`), m = f.get(`guest${i}_mobile`);
    return (n || m) ? `${n || '-'}${m ? ` (${m})` : ''}` : '';
  }).filter(Boolean).join(', ');
  const rec = {
    via, name, phone, email: (f.get('email') || '').trim(),
    occupancy: f.get('occupancy') || '',
    checkin: ci || '', nights: ci && nights > 0 ? String(nights) : '', checkout: ci && nights > 0 ? addDays(ci, nights) : '',
    rooms: ci ? String(rooms) : '',
    stay2: ci2 ? `${longDate(ci2)}${nights2 > 0 ? `, ${nights2} night${nights2 === 1 ? '' : 's'}` : ''}, ${rooms2} room${rooms2 === 1 ? '' : 's'}` : '',
    guests, message: (f.get('message') || '').trim()
  };
  Object.keys(rec).forEach(k => { if (!rec[k]) delete rec[k]; });
  const key = JSON.stringify({ ...rec, via: '' });
  if (key === lastSavedCopy) return;
  lastSavedCopy = key;
  // The result is also shown to the owner when signed in on this device (handy for checking).
  const tell = detail => document.dispatchEvent(new CustomEvent('qfb-enquiry-copy', { detail }));
  sendEnquiryCopy(rec).then(() => tell({ ok: true, via }))
    .catch(err => { lastSavedCopy = ''; console.warn('Enquiry copy not saved', err); tell({ ok: false, via, error: String(err && err.message || err) }); });
};
document.querySelectorAll('.egc-mail').forEach(a => a.addEventListener('click', e => {
  if (stopIfBadMobile(e)) return;
  a.href = mailUrl(); saveEnquiryCopy('Email'); if (window.qfbGuideOpened) window.qfbGuideOpened();
  if (isComputer()) { e.preventDefault(); mailChoice('Booking enquiry', enquiryText('mail')); }
}));
document.querySelectorAll('.egc-num').forEach(a => a.addEventListener('click', e => { if (stopIfBadMobile(e)) return; a.href = waUrl(); saveEnquiryCopy('WhatsApp'); if (window.qfbGuideOpened) window.qfbGuideOpened(); }));
// Pressing Enter in a field does nothing (there is no automated sending)
form.addEventListener('submit', e => e.preventDefault());

// =====================================================================
// Tariffs: fixed labels, editable amount + GST %, nights, total pop-up
// =====================================================================
const OCCS = ['single', 'double', 'triple'];
const OCC_NAME = { single: 'Single Occupancy', double: 'Double Occupancy', triple: 'Triple Occupancy' };
const num = t => { const n = parseFloat(String(t || '').replace(/[^\d.]/g, '')); return isFinite(n) ? n : 0; };
const inr = (n, dec) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: 2 });

function getTariffs() {
  const t = {};
  OCCS.forEach(o => {
    t[o] = {
      rate: num(document.querySelector(`[data-edit="tariff_${o}"]`)?.textContent),
      gst: num(document.querySelector(`[data-edit="gst_${o}"]`)?.textContent)
    };
  });
  return t;
}

// Indian numbering in words (crore, lakh, thousand)
function inWords(amount) {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
    'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = n => n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : '');
  const three = n => (n >= 100 ? ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' : '') : '') + (n % 100 ? two(n % 100) : '');
  const words = n => {
    if (n === 0) return 'Zero';
    const parts = [];
    const crore = Math.floor(n / 10000000); n %= 10000000;
    const lakh = Math.floor(n / 100000); n %= 100000;
    const thousand = Math.floor(n / 1000); n %= 1000;
    if (crore) parts.push(words(crore) + ' Crore');
    if (lakh) parts.push(two(lakh) + ' Lakh');
    if (thousand) parts.push(two(thousand) + ' Thousand');
    if (n) parts.push(three(n));
    return parts.join(' ');
  };
  const rupees = Math.floor(amount + 1e-9);
  const paise = Math.round((amount - rupees) * 100);
  return 'Rupees ' + words(rupees) + (paise ? ' and ' + two(paise) + ' Paise' : '') + ' Only';
}

let selectedOcc = 'single';
let nights = 0; // 0 = not chosen yet (shown blank until the guest presses +)
let rooms = 1;  // 1 to 10
let nights2 = 0, rooms2 = 1; // optional second stay ("Staying on other dates too?" > Yes)
const stay2On = () => !document.getElementById('stay2').hidden;

// Standard Room buttons: choosing one also chooses it in Send an Enquiry
function selectOcc(o) {
  selectedOcc = o;
  setFormOcc(o);
}

function updateRoomPrices() {
  const t = getTariffs();
  document.querySelectorAll('.occ').forEach(label => {
    const o = label.querySelector('input').value.split(' ')[0].toLowerCase();
    let tag = label.querySelector('.occ-price');
    if (!t[o] || !t[o].rate) { tag?.remove(); return; }
    if (!tag) { tag = document.createElement('em'); tag.className = 'occ-price'; label.querySelector('span').appendChild(tag); }
    tag.innerHTML = '';
    tag.append(inr(t[o].rate));
    const g = document.createElement('small'); g.textContent = `+ ${t[o].gst}% GST`; tag.appendChild(g);
  });
  document.getElementById('occ-tariff')?.remove();
  // Enquiry form occupancy buttons show the same tariffs as the room cards
  document.querySelectorAll('.tariff-card[data-form-occ]').forEach(card => {
    const r = t[card.dataset.formOcc];
    card.querySelector('.tc-price').textContent = r && r.rate ? '₹' + r.rate : '';
    card.querySelector('.tc-gst').textContent = r && r.rate ? `+ ${r.gst}% GST` : '';
  });
  updateEstimate();
  // An old free-text "Tariffs" section (made before this one existed) is hidden from visitors
  document.querySelectorAll('.custom-section').forEach(sec => {
    sec.classList.toggle('legacy-tariff', /tariff/i.test(sec.querySelector('h2')?.textContent || ''));
  });
}


document.querySelectorAll('.n-btn[data-n]').forEach(b => b.addEventListener('click', () => {
  setNights(nights + Number(b.dataset.n));
  updateStay();
}));
document.querySelectorAll('.n-btn[data-r]').forEach(b => b.addEventListener('click', () => {
  setRooms(rooms + Number(b.dataset.r));
  updateStay();
}));
// Second stay: Yes/No question, then its own check-in, nights and rooms
function setStay2Counts(n, r) {
  nights2 = Math.min(90, Math.max(0, n));
  rooms2 = Math.min(10, Math.max(1, r));
  document.getElementById('nights2').textContent = nights2 || '';
  document.getElementById('nights2-label').textContent = !nights2 ? '' : nights2 === 1 ? 'night' : 'nights';
  document.getElementById('nights2').closest('.n-val').classList.toggle('blank', !nights2);
  document.getElementById('room-count2').textContent = rooms2;
  document.getElementById('room-count2-label').textContent = rooms2 === 1 ? 'room' : 'rooms';
}
function setStay2(on) {
  document.getElementById('stay2').hidden = !on;
  document.querySelectorAll('.stay2-q .yn').forEach(b => { const sel = (b.dataset.yn === 'yes') === on; b.classList.toggle('on', sel); b.setAttribute('aria-pressed', sel); });
  if (!on) { form.elements.checkin2.value = ''; setStay2Counts(0, 1); }
  updateStay();
}
document.querySelectorAll('.stay2-q .yn').forEach(b => b.addEventListener('click', () => {
  setStay2(b.dataset.yn === 'yes');
  if (b.dataset.yn === 'yes') form.elements.checkin2.focus({ preventScroll: true });
}));
document.querySelectorAll('.n-btn[data-n2]').forEach(b => b.addEventListener('click', () => { setStay2Counts(nights2 + Number(b.dataset.n2), rooms2); updateStay(); }));
document.querySelectorAll('.n-btn[data-r2]').forEach(b => b.addEventListener('click', () => { setStay2Counts(nights2, rooms2 + Number(b.dataset.r2)); updateStay(); }));
document.getElementById('form-clear2').addEventListener('click', () => { form.elements.checkin2.value = ''; updateStay(); });

// ---------- Live tariff + total inside the enquiry form ----------
const isoDate = x => { const z = new Date(x.getTime() - x.getTimezoneOffset() * 60000); return z.toISOString().split('T')[0]; };
function formNights() { return form.elements.checkin.value && nights > 0 ? nights : 0; }
function updateEstimate() {
  const box = document.getElementById('form-estimate');
  const field = document.getElementById('estimate-field');
  if (!box) return;
  const o = (form.elements.occupancy.value || '').split(' ')[0].toLowerCase();
  const r = getTariffs()[o];
  if (!r || !r.rate) { box.hidden = true; field.value = ''; return; }
  const money = v => inr(v, v % 1 !== 0);
  const calc = (ci, n, rm) => { const base = r.rate * n * rm, gst = Math.round(base * r.gst) / 100; return { ci, co: addDays(ci, n), n, rm, base, gst, grand: base + gst }; };
  const label = s => `${s.n} ${s.n === 1 ? 'night' : 'nights'}${s.rm > 1 ? ` × ${s.rm} rooms` : ''}`;
  const n = formNights();
  const s1 = n > 0 ? calc(form.elements.checkin.value, n, rooms) : null;
  const s2 = stay2On() && form.elements.checkin2.value && nights2 > 0 ? calc(form.elements.checkin2.value, nights2, rooms2) : null;
  let html = `<div class="fe-row"><span>Tariff</span><strong>${inr(r.rate)} + ${r.gst}% GST <small>per night</small></strong></div>`;
  let text = `${OCC_NAME[o]}: ${inr(r.rate)} + ${r.gst}% GST per night`;
  const rows = (s, title, totalLabel) => {
    if (title) html += `<div class="fe-row fe-sub"><span>${title}</span></div>`;
    html += `<div class="fe-row"><span>Stay</span><strong>${niceDate(s.ci)} → ${niceDate(s.co)}</strong></div>`;
    html += `<div class="fe-row"><span>${label(s)} (without GST)</span><strong>${money(s.base)}</strong></div>`;
    html += `<div class="fe-row"><span>GST (${r.gst}%)</span><strong>${money(s.gst)}</strong></div>`;
    html += `<div class="fe-row fe-total"><span>${totalLabel}</span><strong>${money(s.grand)}</strong></div>`;
    text += ` | ${title ? title + ': ' : ''}${label(s)}: ${money(s.base)} without GST, ${money(s.grand)} with GST`;
  };
  if (s1) {
    rows(s1, s2 ? 'First stay' : '', s2 ? 'First stay total (with GST)' : 'Total (with GST)');
    if (s2) {
      rows(s2, 'Second stay', 'Second stay total (with GST)');
      const both = s1.grand + s2.grand;
      html += `<div class="fe-row fe-total fe-both"><span>Total for both stays (with GST)</span><strong>${money(both)}</strong></div>`;
      html += `<p class="fe-words">${inWords(both)}</p>`;
      text += ` | Both stays: ${money(both)} with GST (${inWords(both)})`;
    } else {
      html += `<p class="fe-words">${inWords(s1.grand)}</p>`;
      text += ` (${inWords(s1.grand)})`;
    }
  } else {
    html += `<p class="fe-hint">${form.elements.checkin.value ? 'Press + to choose the number of nights and see the check-out date and total.' : nights > 0 ? 'Choose your check-in date to see the check-out date and total.' : 'Choose your check-in date and number of nights to see the check-out date and total.'}</p>`;
  }
  if (stay2On() && !s2) html += `<p class="fe-hint">Pick the second stay's check-in date and nights to add it to the estimate.</p>`;
  box.innerHTML = html;
  box.hidden = false;
  field.value = text;
}
form.elements.occupancy.addEventListener('change', updateEstimate);
form.elements.checkin.addEventListener('change', updateStay);
form.addEventListener('reset', () => setTimeout(() => { setNights(0); setRooms(1); setStay2(false); }, 0));
form.elements.checkin2.addEventListener('change', updateStay);

// ---------- Stay picker in the enquiry form: check-in date + nights ----------
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };
const niceDate = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
function setNights(n) {
  nights = Math.min(90, Math.max(0, n)); // − from 1 night goes back to blank
  document.getElementById('nights').textContent = nights || '';
  document.getElementById('nights-label').textContent = !nights ? '' : nights === 1 ? 'night' : 'nights';
  document.getElementById('nights').closest('.n-val').classList.toggle('blank', !nights);
}
function setRooms(n) {
  rooms = Math.min(10, Math.max(1, n));
  document.getElementById('room-count').textContent = rooms;
  document.getElementById('room-count-label').textContent = rooms === 1 ? 'room' : 'rooms';
  renderGuests();
}
function updateStay() {
  const ci = form.elements.checkin.value;
  form.elements.checkout.value = ci && nights ? addDays(ci, nights) : '';
  updateEstimate();
}
document.getElementById('form-clear').addEventListener('click', () => { form.elements.checkin.value = ''; updateStay(); });
// "Send an Enquiry" links (hero, menu bar) just scroll to the form; never remember old dates
function clearRememberedDates() { form.elements.checkin.value = ''; setNights(0); setStay2(false); }
window.addEventListener('pageshow', clearRememberedDates);
updateStay();
updateRoomPrices();
window.qfbUpdateTariffs = () => { updateRoomPrices(); updateStay(); };

// Enquiry tariff boxes: same width as the Standard Room boxes at every screen size
(function () {
  const room = document.querySelector('.room-feature .tariff-grid');
  const formGrid = document.querySelector('.form-occ .tariff-grid');
  if (!room || !formGrid) return;
  const sync = () => { formGrid.style.width = room.getBoundingClientRect().width + 'px'; formGrid.style.maxWidth = '100%'; };
  if (window.ResizeObserver) new ResizeObserver(sync).observe(room); else window.addEventListener('resize', sync);
  sync();
})();

// Enquiry message: live character counter (box is limited to 250 characters)
(() => {
  const ta = document.getElementById('enq-message');
  const out = document.getElementById('msg-count');
  if (!ta || !out) return;
  const max = ta.maxLength > 0 ? ta.maxLength : 250;
  const upd = () => {
    const n = ta.value.length;
    out.textContent = `${n} / ${max}`;
    out.classList.toggle('near', n >= max - 20);
  };
  ta.addEventListener('input', upd);
  ta.form && ta.form.addEventListener('reset', () => setTimeout(upd, 0));
  upd();
})();

// ---------- Enquiry guide: hourglass helper beside the form ----------
// Shows whenever the Enquiry section is on screen, ticks each step as the guest
// fills it in, and always shows Call now, the hotel's WhatsApp number and email.
(() => {
  const guide = document.getElementById('enq-guide');
  const sec = document.querySelector('.enquiry-sec');
  if (!guide || !sec || !form) return;
  const steps = [...guide.querySelectorAll('[data-step]')];
  const now = document.getElementById('eg-now');
  const foot = document.getElementById('eg-foot');
  const toggle = document.getElementById('eg-toggle');
  const title = guide.querySelector('.eg-titles strong');
  const labels = { details: 'Your details', occ: 'Choose occupancy', date: 'Pick check-in date', nights: 'Set nights and rooms' };
  let opened = false;

  const ok = n => form.elements[n] && form.elements[n].value.trim() && form.elements[n].checkValidity();
  const state = () => ({
    details: ok('name') && ok('phone') && ok('email'),
    occ: !!form.elements.occupancy.value,
    date: !!form.elements.checkin.value,
    nights: nights > 0
  });
  const update = () => {
    const st = state();
    let current = null, count = 0;
    steps.forEach(li => {
      const k = li.dataset.step, d = st[k];
      li.classList.toggle('done', d);
      if (d) count++; else if (!current) current = k;
      li.classList.toggle('current', k === current);
    });
    const all = count === steps.length;
    guide.classList.toggle('all-done', all);
    title.textContent = 'Assisting you...';
    now.textContent = all ? 'All set · ready to send' : `Step ${steps.findIndex(l => l.dataset.step === current) + 1} of ${steps.length} · ${labels[current]}`;
    foot.innerHTML = opened
      ? 'Your details are filled in for you. Just press <b>send</b> there. To change anything, edit the form and tap again.'
      : all
        ? 'Your estimate is shown under the dates. Tap the <b>WhatsApp</b> number or <b>email</b> to send us your booking details.'
        : 'Your estimate (tariff + GST) appears right under the dates. Then tap the <b>WhatsApp</b> number or <b>email</b> to send us your booking details.';
  };
  // Back to the steps as soon as the guest changes anything
  form.addEventListener('input', () => { opened = false; });
  ['input', 'change'].forEach(ev => form.addEventListener(ev, () => setTimeout(update, 0)));
  form.addEventListener('click', e => {
    setTimeout(update, 0);
  });

  // Show while the Enquiry section is on screen, and step aside once the guest reaches the
  // Call now / WhatsApp / email card inside the form (so the two never overlap or repeat)
  let secOn = false, cardOn = false;
  const show = () => {
    if (secOn && !cardOn) { update(); guide.hidden = false; requestAnimationFrame(() => guide.classList.add('in')); }
    else guide.classList.remove('in');
  };
  new IntersectionObserver(es => es.forEach(e => { secOn = e.isIntersecting; show(); }), { threshold: 0.12 }).observe(sec);
  const card = document.getElementById('enq-send');
  if (card) new IntersectionObserver(es => es.forEach(e => { cardOn = e.isIntersecting; show(); }), { threshold: 0.25 }).observe(card);

  // Collapse / expand (phones start collapsed so the form stays visible)
  const setOpen = o => { guide.classList.toggle('open', o); toggle.setAttribute('aria-expanded', o); };
  setOpen(!matchMedia('(max-width: 1299px)').matches);
  toggle.addEventListener('click', () => setOpen(!guide.classList.contains('open')));

  // WhatsApp or the mail app was opened: remind the guest to press send there
  window.qfbGuideOpened = () => { opened = true; update(); };
  update();
})();

// ---------- Mobile number: country code + proper validation ----------
// India (+91) is the default: 10 digits starting with 6, 7, 8 or 9.
const PHONE_CC = [
  { iso: 'IN', cc: '91', name: 'India', len: [10], re: /^[6-9]\d{9}$/, ph: '98765 43210' },
  { iso: 'AE', cc: '971', name: 'UAE', len: [9], re: /^5\d{8}$/, ph: '50 123 4567' },
  { iso: 'SA', cc: '966', name: 'Saudi Arabia', len: [9], re: /^5\d{8}$/, ph: '50 123 4567' },
  { iso: 'QA', cc: '974', name: 'Qatar', len: [8], re: /^[3567]\d{7}$/, ph: '3312 3456' },
  { iso: 'OM', cc: '968', name: 'Oman', len: [8], re: /^[79]\d{7}$/, ph: '9212 3456' },
  { iso: 'KW', cc: '965', name: 'Kuwait', len: [8], re: /^[569]\d{7}$/, ph: '5012 3456' },
  { iso: 'BH', cc: '973', name: 'Bahrain', len: [8], re: /^[36]\d{7}$/, ph: '3600 1234' },
  { iso: 'US', cc: '1', name: 'USA / Canada', len: [10], re: /^[2-9]\d{9}$/, ph: '201 555 0123' },
  { iso: 'GB', cc: '44', name: 'United Kingdom', len: [10], re: /^7\d{9}$/, ph: '7400 123456' },
  { iso: 'SG', cc: '65', name: 'Singapore', len: [8], re: /^[89]\d{7}$/, ph: '8123 4567' },
  { iso: 'MY', cc: '60', name: 'Malaysia', len: [9, 10], re: /^1\d{8,9}$/, ph: '12 345 6789' },
  { iso: 'AU', cc: '61', name: 'Australia', len: [9], re: /^4\d{8}$/, ph: '412 345 678' },
  { iso: 'NZ', cc: '64', name: 'New Zealand', len: [8, 9, 10], re: /^2\d{7,9}$/, ph: '21 123 4567' },
  { iso: 'DE', cc: '49', name: 'Germany', len: [10, 11], re: /^1\d{9,10}$/, ph: '1512 3456789' },
  { iso: 'FR', cc: '33', name: 'France', len: [9], re: /^[67]\d{8}$/, ph: '6 12 34 56 78' },
  { iso: 'JP', cc: '81', name: 'Japan', len: [10], re: /^[789]0\d{8}$/, ph: '90 1234 5678' },
  { iso: 'NP', cc: '977', name: 'Nepal', len: [10], re: /^9\d{9}$/, ph: '984 1234567' },
  { iso: 'LK', cc: '94', name: 'Sri Lanka', len: [9], re: /^7\d{8}$/, ph: '71 234 5678' },
  { iso: 'BD', cc: '880', name: 'Bangladesh', len: [10], re: /^1[3-9]\d{8}$/, ph: '1812 345678' }
];
const ccSel = document.getElementById('phone-cc');
const phoneIn = document.getElementById('phone');
const phoneErr = document.getElementById('phone-err');
const flag = iso => iso.replace(/./g, c => String.fromCodePoint(127397 + c.charCodeAt(0)));
PHONE_CC.forEach((c, i) => ccSel.add(new Option(`${flag(c.iso)} +${c.cc}`, String(i), i === 0, i === 0)));
[...ccSel.options].forEach((o, i) => o.title = PHONE_CC[i].name);
const curCC = () => PHONE_CC[+ccSel.value] || PHONE_CC[0];
const phoneDigits = () => {
  let d = phoneIn.value.replace(/\D/g, '');
  const c = curCC();
  if (d.length > Math.max(...c.len) && d.startsWith(c.cc)) d = d.slice(c.cc.length); // typed the code too
  if (d.length === Math.max(...c.len) + 1 && d.startsWith('0')) d = d.slice(1);       // typed a leading 0
  return d;
};
function checkPhone(show) {
  const c = curCC(), d = phoneDigits();
  let msg = '';
  if (!d) msg = 'Please enter your mobile number.';
  else if (!c.len.includes(d.length) || !c.re.test(d)) {
    msg = c.iso === 'IN'
      ? 'Enter a valid 10-digit Indian mobile number (starts with 6, 7, 8 or 9).'
      : `Enter a valid ${c.name} mobile number (${c.len.join(' or ')} digits, without +${c.cc}).`;
  }
  phoneIn.setCustomValidity(msg);
  const wrap = phoneIn.closest('.phone-wrap');
  wrap.classList.toggle('ok', !msg);
  wrap.classList.toggle('bad', !!msg && show);
  phoneErr.textContent = show && d ? msg : '';
  return !msg;
}
phoneIn.addEventListener('input', () => {
  const clean = phoneIn.value.replace(/[^\d\s]/g, '');
  if (clean !== phoneIn.value) phoneIn.value = clean;
  checkPhone(phoneIn.closest('.phone-wrap').classList.contains('bad'));
});
phoneIn.addEventListener('blur', () => checkPhone(true));
phoneIn.addEventListener('invalid', () => { checkPhone(true); });
ccSel.addEventListener('change', () => { phoneIn.placeholder = curCC().ph; checkPhone(!!phoneIn.value); phoneIn.dispatchEvent(new Event('input', { bubbles: true })); });
form.addEventListener('reset', () => setTimeout(() => { ccSel.value = '0'; phoneIn.placeholder = PHONE_CC[0].ph; checkPhone(false); phoneErr.textContent = ''; }, 0));
checkPhone(false);
// Full number in international form, e.g. +91 98765 43210
function fullPhone() {
  const d = phoneDigits();
  if (!d) return '';
  const c = curCC();
  return c.iso === 'IN' ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : `+${c.cc} ${d}`;
}
// Form data with the full mobile number (used for email, WhatsApp and the saved copy)
function enqData() {
  const f = new FormData(form);
  f.set('phone', fullPhone());
  f.delete('phone_cc');
  Array.from({ length: MAX_GUEST_ROWS }, (_, k) => k + 1).forEach(i => {
    const inp = form.elements[`guest${i}_mobile`];
    if (inp && inp.qfbFull) f.set(`guest${i}_mobile`, inp.qfbFull());
    f.delete(`guest${i}_cc`);
  });
  return f;
}

// ---------- Mobile number: slim picker face, grouped digits, live preview ----------
(() => {
  const face = document.getElementById('cc-face');
  const preview = document.getElementById('phone-preview');
  if (!face || !ccSel || !phoneIn) return;
  // Opened list shows the country name too; the closed picker shows only flag + code
  [...ccSel.options].forEach((o, i) => { o.textContent = `${flag(PHONE_CC[i].iso)} +${PHONE_CC[i].cc}  ${PHONE_CC[i].name}`; });
  const syncFace = () => { const c = curCC(); face.textContent = `${flag(c.iso)} +${c.cc}`; };
  // Group digits while typing: India 5+5, others in 3/4 blocks
  const group = d => {
    const c = curCC();
    if (c.iso === 'IN') return d.length > 5 ? d.slice(0, 5) + ' ' + d.slice(5) : d;
    if (c.len[0] === 8) return d.replace(/^(\d{4})(?=\d)/, '$1 ');
    return d.replace(/^(\d{3})(\d{1,3})?(\d*)$/, (m, a, b2, r) => [a, b2, r].filter(Boolean).join(' '));
  };
  const fmt = () => {
    const atEnd = phoneIn.selectionStart === phoneIn.value.length;
    const raw = phoneIn.value.replace(/\D/g, '');
    const want = group(raw);
    if (atEnd && want !== phoneIn.value) phoneIn.value = want;
  };
  const showPreview = () => {
    const ok = phoneIn.value && phoneIn.checkValidity();
    preview.innerHTML = ok ? `We'll call you on <b>${fullPhone()}</b>` : '';
    preview.hidden = !ok;
  };
  phoneIn.addEventListener('input', () => { fmt(); showPreview(); });
  phoneIn.addEventListener('blur', showPreview);
  ccSel.addEventListener('change', () => { syncFace(); fmt(); showPreview(); });
  form.addEventListener('reset', () => setTimeout(() => { syncFace(); showPreview(); }, 0));
  syncFace(); showPreview();
})();

// ---------- Guest Details mobiles: same country code + number box as Your Mobile ----------
function groupPhoneDigits(c, d) {
  if (c.iso === 'IN') return d.length > 5 ? d.slice(0, 5) + ' ' + d.slice(5) : d;
  if (c.len[0] === 8) return d.replace(/^(\d{4})(?=\d)/, '$1 ');
  return d.replace(/^(\d{3})(\d{1,3})?(\d*)$/, (m, a, b2, r) => [a, b2, r].filter(Boolean).join(' '));
}
window.qfbWireGuestPhone = (row, ccIndex) => {
  const sel = row.querySelector('select'), inp = row.querySelector('input[type=tel]');
  const face = row.querySelector('.cc-face'), wrap = row.querySelector('.phone-wrap'), err = row.querySelector('.field-err');
  PHONE_CC.forEach((c, i) => sel.add(new Option(`${flag(c.iso)} +${c.cc}  ${c.name}`, String(i))));
  sel.value = ccIndex && PHONE_CC[+ccIndex] ? ccIndex : '0';
  const cc = () => PHONE_CC[+sel.value] || PHONE_CC[0];
  const digits = () => {
    let d = inp.value.replace(/\D/g, ''); const c = cc();
    if (d.length > Math.max(...c.len) && d.startsWith(c.cc)) d = d.slice(c.cc.length);
    if (d.length === Math.max(...c.len) + 1 && d.startsWith('0')) d = d.slice(1);
    return d;
  };
  const check = show => {
    const c = cc(), d = digits();
    let msg = '';
    if (d && (!c.len.includes(d.length) || !c.re.test(d))) {
      msg = c.iso === 'IN' ? 'Enter a valid 10-digit Indian mobile number (starts with 6, 7, 8 or 9).'
        : `Enter a valid ${c.name} mobile number (${c.len.join(' or ')} digits, without +${c.cc}).`;
    }
    inp.setCustomValidity(msg);
    wrap.classList.toggle('ok', !!d && !msg);
    wrap.classList.toggle('bad', !!msg && show);
    err.textContent = show ? msg : '';
  };
  const sync = () => { const c = cc(); face.textContent = `${flag(c.iso)} +${c.cc}`; };
  inp.addEventListener('input', () => {
    const atEnd = inp.selectionStart === inp.value.length || document.activeElement !== inp;
    const raw = inp.value.replace(/[^\d]/g, '');
    const want = groupPhoneDigits(cc(), raw);
    if (atEnd && want !== inp.value) inp.value = want;
    check(wrap.classList.contains('bad'));
  });
  inp.addEventListener('blur', () => check(true));
  inp.addEventListener('invalid', () => check(true));
  sel.addEventListener('change', () => { sync(); inp.dispatchEvent(new Event('input')); check(!!inp.value); });
  inp.qfbFull = () => { const d = digits(); if (!d) return ''; const c = cc(); return c.iso === 'IN' ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : `+${c.cc} ${d}`; };
  sync(); check(false);
};
guestRows.querySelectorAll('.guest-row').forEach(r => { if (!r.querySelector('select option')) window.qfbWireGuestPhone(r); });
