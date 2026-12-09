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

// Guest rows follow occupancy (1, 2 or 3 guests)
const guestRows = document.getElementById('guest-rows');
const renderGuests = () => {
  const n = { 'Single occupancy': 1, 'Double occupancy': 2, 'Triple occupancy': 3 }[form.elements.occupancy.value] || 1;
  const old = {};
  guestRows.querySelectorAll('input').forEach(i => old[i.name] = i.value);
  guestRows.innerHTML = '';
  for (let i = 1; i <= n; i++) {
    const row = document.createElement('div');
    row.className = 'guest-row';
    row.innerHTML = `<span class="gn">${i}</span>
      <input type="text" name="guest${i}_name" placeholder="Name" aria-label="Guest ${i} name" autocomplete="off">
      <input type="tel" name="guest${i}_mobile" placeholder="Mobile" aria-label="Guest ${i} mobile" inputmode="tel" pattern="[0-9+()\\-\\s]{7,}" title="Please enter a valid mobile number" autocomplete="off">`;
    guestRows.appendChild(row);
    row.querySelectorAll('input').forEach(inp => { if (old[inp.name]) inp.value = old[inp.name]; });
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

// Check-out can't be before check-in
const today = new Date().toISOString().split('T')[0];
form.elements.checkin.min = today;
form.elements.checkout.min = today;
form.elements.checkin.addEventListener('change', () => {
  form.elements.checkout.min = form.elements.checkin.value || today;
  if (form.elements.checkout.value && form.elements.checkout.value < form.elements.checkin.value) form.elements.checkout.value = '';
});

// ---------- Enquiry form ----------
// Paste the Web3Forms access key for qfbhotel@gmail.com here (get one free at https://web3forms.com).
// While it is empty, "Send Enquiry" sends the details on WhatsApp instead, so no enquiry is lost.
const WEB3FORMS_KEY = 'dc3e5f78-1977-4621-87a2-dc470ba55bfb';

const statusEl = document.getElementById('form-status');
const setStatus = (msg, cls) => { statusEl.textContent = msg; statusEl.className = 'form-status ' + (cls || ''); };

const enquiryText = () => {
  const f = new FormData(form);
  return [
    'Hello QFB Hotel, I would like to enquire about a room.',
    f.get('name') && `Name: ${f.get('name')}`,
    f.get('phone') && `Phone: ${f.get('phone')}`,
    f.get('email') && `Email: ${f.get('email')}`,
    f.get('checkin') && `Check-in: ${f.get('checkin')}`,
    f.get('checkout') && `Check-out: ${f.get('checkout')}`,
    'Room: Standard Room',
    `Occupancy: ${f.get('occupancy')}`,
    f.get('estimate') && `Estimate: ${f.get('estimate')}`,
    ...[1, 2, 3].map(i => (f.get(`guest${i}_name`) || f.get(`guest${i}_mobile`)) && `Guest ${i}: ${f.get(`guest${i}_name`) || '-'} (${f.get(`guest${i}_mobile`) || '-'})`),
    f.get('message') && `Message: ${f.get('message')}`
  ].filter(Boolean).join('\n');
};
const sendWhatsApp = () => window.open(`https://wa.me/918310516238?text=${encodeURIComponent(enquiryText())}`, '_blank', 'noopener');

document.getElementById('wa-send').addEventListener('click', () => {
  if (!form.reportValidity()) return;
  if (window.qfbDatesMissing && window.qfbDatesMissing()) return;
  sendWhatsApp();
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (window.qfbDatesMissing && window.qfbDatesMissing()) return;
  if (!WEB3FORMS_KEY) {
    sendWhatsApp();
    setStatus('Opening WhatsApp with your enquiry. Just press send there.', 'ok');
    return;
  }
  const btn = document.getElementById('email-send');
  btn.disabled = true; btn.textContent = 'Sending...'; setStatus('');
  const f = new FormData(form);
  // First line of the email body (Web3Forms' own intro line can only be changed on a paid plan)
  const payload = { booking_enquiry: 'A new booking enquiry has been submitted on the QFB Hotel website.', ...Object.fromEntries(f.entries()) };
  payload.access_key = WEB3FORMS_KEY;
  payload.subject = 'New booking enquiry - QFB Hotel website';
  payload.from_name = 'QFB Hotel Website';
  try {
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.message || 'failed');
    form.reset();
    setFormOcc('single');
    setStatus('Thank you! Your enquiry has been sent. We will call you shortly.', 'ok');
  } catch (err) {
    setStatus('Email could not be sent just now, so we opened WhatsApp with your enquiry instead.', 'err');
    sendWhatsApp();
  } finally {
    btn.disabled = false; btn.textContent = 'Send Enquiry';
  }
});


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
let nights = 1;

function selectOcc(o) {
  selectedOcc = o;
  document.querySelectorAll('.tariff-card[data-occ]').forEach(c => {
    const on = c.dataset.occ === o;
    c.classList.toggle('selected', on);
    c.setAttribute('aria-checked', on);
  });
  updateRoomPrices();
  updateStay();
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
    card.querySelector('.tc-price').textContent = r && r.rate ? inr(r.rate) : '';
    card.querySelector('.tc-gst').textContent = r && r.rate ? `+ ${r.gst}% GST` : '';
  });
  updateEstimate();
  // An old free-text "Tariffs" section (made before this one existed) is hidden from visitors
  document.querySelectorAll('.custom-section').forEach(sec => {
    sec.classList.toggle('legacy-tariff', /tariff/i.test(sec.querySelector('h2')?.textContent || ''));
  });
}


document.querySelectorAll('.tariff-card[data-occ]').forEach(card => {
  card.addEventListener('click', () => { if (!document.body.classList.contains('owner-editing')) selectOcc(card.dataset.occ); });
  card.addEventListener('keydown', e => {
    if (document.body.classList.contains('owner-editing')) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectOcc(card.dataset.occ); }
  });
});
document.querySelectorAll('.n-btn').forEach(b => b.addEventListener('click', () => {
  nights = Math.min(90, Math.max(1, nights + Number(b.dataset.n)));
  document.getElementById('nights').textContent = nights;
  document.getElementById('nights-label').textContent = nights === 1 ? 'night' : 'nights';
  updateStay();
}));

// ---------- Live tariff + total inside the enquiry form ----------
const isoDate = x => { const z = new Date(x.getTime() - x.getTimezoneOffset() * 60000); return z.toISOString().split('T')[0]; };
function formNights() {
  const a = form.elements.checkin.value, b = form.elements.checkout.value;
  if (!a || !b) return 0;
  return Math.max(0, Math.round((new Date(b) - new Date(a)) / 86400000));
}
function updateEstimate() {
  const box = document.getElementById('form-estimate');
  const field = document.getElementById('estimate-field');
  if (!box) return;
  const o = (form.elements.occupancy.value || '').split(' ')[0].toLowerCase();
  const r = getTariffs()[o];
  if (!r || !r.rate) { box.hidden = true; field.value = ''; return; }
  const n = formNights();
  let html = `<div class="fe-row"><span>Tariff</span><strong>${inr(r.rate)} + ${r.gst}% GST <small>per night</small></strong></div>`;
  let text = `${OCC_NAME[o]}: ${inr(r.rate)} + ${r.gst}% GST per night`;
  if (n > 0) {
    const base = r.rate * n, gst = Math.round(base * r.gst) / 100, grand = base + gst;
    html += `<div class="fe-row"><span>${n} ${n === 1 ? 'night' : 'nights'} (without GST)</span><strong>${inr(base, base % 1 !== 0)}</strong></div>`;
    html += `<div class="fe-row"><span>GST (${r.gst}%)</span><strong>${inr(gst, gst % 1 !== 0)}</strong></div>`;
    html += `<div class="fe-row fe-total"><span>Total (with GST)</span><strong>${inr(grand, grand % 1 !== 0)}</strong></div>`;
    html += `<p class="fe-words">${inWords(grand)}</p>`;
    text += ` | ${n} night(s): ${inr(base, base % 1 !== 0)} without GST, ${inr(grand, grand % 1 !== 0)} with GST (${inWords(grand)})`;
  } else {
    html += `<p class="fe-hint">Choose check-in and check-out dates to see your total.</p>`;
  }
  box.innerHTML = html;
  box.hidden = false;
  field.value = text;
}
['occupancy', 'checkin', 'checkout'].forEach(n => form.elements[n].addEventListener('change', updateEstimate));
form.elements.checkin.addEventListener('change', () => {
  // keep the same number of nights when check-in moves
  if (form.elements.checkin.value && !form.elements.checkout.value) {
    const d = new Date(form.elements.checkin.value); d.setDate(d.getDate() + 1);
    form.elements.checkout.value = isoDate(d);
  }
  updateEstimate();
});
form.addEventListener('reset', () => setTimeout(updateEstimate, 0));

const calcModal = document.getElementById('calc-modal');
const closeCalc = () => { calcModal.classList.remove('open'); document.body.style.overflow = ''; };
document.getElementById('calc-total').addEventListener('click', () => {
  const r = getTariffs()[selectedOcc];
  const base = r.rate * nights;
  const gst = Math.round(base * r.gst) / 100;
  const grand = base + gst;
  const ci = stayIn.value;
  const dates = ci ? ` · ${niceDate(ci)} to ${niceDate(addDays(ci, nights))}` : '';
  document.getElementById('calc-sub').textContent = `${OCC_NAME[selectedOcc]} · ${nights} ${nights === 1 ? 'night' : 'nights'} × ${inr(r.rate)}${dates}`;
  document.getElementById('calc-base').textContent = inr(base, base % 1 !== 0);
  document.getElementById('calc-base-words').textContent = inWords(base);
  document.getElementById('calc-gst-label').textContent = `GST (${r.gst}%)`;
  document.getElementById('calc-gst').textContent = inr(gst, gst % 1 !== 0);
  document.getElementById('calc-grand').textContent = inr(grand, grand % 1 !== 0);
  document.getElementById('calc-grand-words').textContent = inWords(grand);
  calcModal.classList.add('open');
  document.body.style.overflow = 'hidden';
});
calcModal.addEventListener('click', e => { if (e.target === calcModal || e.target.closest('.calc-close, .calc-close-btn')) closeCalc(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && calcModal.classList.contains('open')) closeCalc(); });
// ---------- One stay picker (check-in date + nights) shared by Rooms, the pop-up and the form ----------
const stayIn = document.getElementById('stay-checkin');
const staySummary = document.getElementById('stay-summary');
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };
const niceDate = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
stayIn.min = isoDate(new Date());

function updateStay() {
  const r = getTariffs()[selectedOcc];
  staySummary.classList.remove('warn');
  if (!stayIn.value) {
    staySummary.textContent = 'Select your check-in date to see the check-out date and total.';
    return;
  }
  const base = r.rate * nights, grand = base + Math.round(base * r.gst) / 100;
  staySummary.innerHTML = '';
  staySummary.append(`${niceDate(stayIn.value)} → ${niceDate(addDays(stayIn.value, nights))} · ${nights} ${nights === 1 ? 'night' : 'nights'} · `);
  const t = document.createElement('strong'); t.textContent = `Total ${inr(grand, grand % 1 !== 0)} incl. GST`; staySummary.appendChild(t);
}
stayIn.addEventListener('change', updateStay);
document.getElementById('stay-clear').addEventListener('click', () => { stayIn.value = ''; updateStay(); });

function askForDate() {
  document.getElementById('rooms').scrollIntoView({ behavior: 'smooth' });
  staySummary.textContent = 'Please select your check-in date first.';
  staySummary.classList.add('warn');
  setTimeout(() => { stayIn.focus(); try { stayIn.showPicker(); } catch (e) {} }, 600);
}

function sendStayToForm(e) {
  e.preventDefault();
  closeCalc();
  if (!stayIn.value) { askForDate(); return; }
  setFormOcc(selectedOcc);
  form.elements.checkin.value = stayIn.value;
  form.elements.checkout.min = stayIn.value;
  form.elements.checkout.value = addDays(stayIn.value, nights);
  updateEstimate();
  document.getElementById('enquiry').scrollIntoView({ behavior: 'smooth' });
  setTimeout(() => form.elements.name.focus({ preventScroll: true }), 700);
}
document.getElementById('calc-enquire').addEventListener('click', sendStayToForm);
document.getElementById('room-enquire').addEventListener('click', sendStayToForm);

// Form: Clear dates button, never remember old dates, and ask for dates if missing
document.getElementById('clear-dates').addEventListener('click', () => {
  form.elements.checkin.value = ''; form.elements.checkout.value = '';
  form.elements.checkout.min = isoDate(new Date());
  updateEstimate();
});
function clearRememberedDates() {
  [form.elements.checkin, form.elements.checkout, stayIn].forEach(i => { i.value = ''; });
  updateEstimate(); updateStay();
}
window.addEventListener('pageshow', clearRememberedDates);
function datesMissing() {
  if (form.elements.checkin.value && form.elements.checkout.value) return false;
  setStatus('Please select your check-in and check-out dates.', 'err');
  (form.elements.checkin.value ? form.elements.checkout : form.elements.checkin).focus();
  return true;
}
window.qfbDatesMissing = datesMissing;
updateStay();
updateRoomPrices();
window.qfbUpdateTariffs = () => { updateRoomPrices(); updateStay(); };
