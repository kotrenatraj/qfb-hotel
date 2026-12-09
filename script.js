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
  guestRows.querySelectorAll('input, select').forEach(i => old[i.name] = i.value);
  guestRows.innerHTML = '';
  for (let i = 1; i <= n; i++) {
    const row = document.createElement('div');
    row.className = 'guest-row';
    row.innerHTML = `<span class="gn">${i}</span>
      <div class="guest-fields">
        <input type="text" name="guest${i}_name" placeholder="Guest ${i} name" aria-label="Guest ${i} name" autocomplete="off">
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

// Check-out can't be before check-in
const today = new Date().toISOString().split('T')[0];
form.elements.checkin.min = today;

// ---------- Enquiry form ----------
// EmailJS sends the enquiry email through the hotel's own Gmail (https://www.emailjs.com).
// While any of the three values is empty, "Send Enquiry" opens WhatsApp instead, so no enquiry is lost.
const EMAILJS = { serviceId: 'service_un8g72h', templateId: 'template_ujew50k', publicKey: 'PsjSd9nXZzN6UcGOT' };
// Google reCAPTCHA v2 ("I'm not a robot"). Paste the Site Key here; EmailJS then checks every
// enquiry on its own servers (template Settings > Enable reCAPTCHA V2 verification + Secret Key),
// so emails without a ticked box are refused even if someone changes this page's code.
// While it is empty, no box is shown and enquiries are sent as before.
const RECAPTCHA_SITE_KEY = '6LfuqkMuAAAAAJSaGiSJHGP0hGI9KzkpQbHl_C0K';
let captchaId = null;
const captchaOn = () => !!RECAPTCHA_SITE_KEY;
function captchaRender() {
  const box = document.getElementById('captcha-box');
  if (!box || captchaId !== null || !window.grecaptcha || !grecaptcha.render) return;
  box.hidden = false;
  captchaId = grecaptcha.render(box.querySelector('.captcha-slot'), {
    sitekey: RECAPTCHA_SITE_KEY,
    callback: () => box.classList.remove('need'),
    'expired-callback': () => grecaptcha.reset(captchaId)
  });
}
window.qfbCaptchaReady = captchaRender;
if (captchaOn()) {
  const s = document.createElement('script');
  s.src = 'https://www.google.com/recaptcha/api.js?render=explicit&onload=qfbCaptchaReady';
  s.async = true; s.defer = true;
  document.head.appendChild(s);
}
const captchaToken = () => (captchaId !== null && window.grecaptcha ? grecaptcha.getResponse(captchaId) : '');
const captchaReset = () => { if (captchaId !== null && window.grecaptcha) grecaptcha.reset(captchaId); };
function captchaAsk(msg) {
  const box = document.getElementById('captcha-box');
  box.classList.add('need');
  box.querySelector('.captcha-msg').textContent = msg;
  box.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

const statusEl = document.getElementById('form-status');
const setStatus = (msg, cls) => { statusEl.textContent = msg; statusEl.className = 'form-status ' + (cls || ''); };
// "or email us from your own mail app": opens the guest's mail app with whatever they have filled in
document.getElementById('mail-alt-link').addEventListener('click', e => {
  const body = enquiryText();
  e.currentTarget.href = 'mailto:qfbhotel@gmail.com?subject=' + encodeURIComponent('Room enquiry') + '&body=' + encodeURIComponent(body);
});
// Pop-up shown whenever the email could not go out, so a guest never thinks it was sent
function showEmailDown() {
  setStatus('Email could not be sent just now. Please call +91 83105 16238, or WhatsApp that number from your own phone.', 'err');
  const d = document.getElementById('enq-fail');
  if (d && d.showModal && !d.open) d.showModal();
}
(() => {
  const d = document.getElementById('enq-fail');
  if (!d) return;
  document.getElementById('ef-close').addEventListener('click', () => d.close());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  const copy = document.getElementById('ef-copy');
  copy.addEventListener('click', () => {
    const ok = () => { copy.textContent = 'Number copied'; setTimeout(() => { copy.textContent = 'Copy number'; }, 2500); };
    if (navigator.clipboard) navigator.clipboard.writeText('+918310516238').then(ok, ok); else ok();
  });
})();

const enquiryText = () => {
  const f = enqData();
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
  // Details missing or incomplete: still open WhatsApp with whatever is filled in, like the
  // mail-app link. This is just like the WhatsApp link in the bottom bar, so it is not counted
  // towards the 2-enquiry limit; the guest finishes the message in WhatsApp.
  const complete = form.checkValidity() && !!form.elements.checkin.value;
  if (!complete) {
    sendWhatsApp();
    setStatus('WhatsApp is opening. Add your details there and press send.', 'ok');
    return;
  }
  const guard = enqGuardCheck('w');
  if (guard === 'bot') { sendWhatsApp(); return; }
  if (guard !== 'ok') return;
  const sig = enqSignature();
  sendWhatsApp();
  enqGuardRecord(sig, 'w');
  if (window.qfbGuideFinish) window.qfbGuideFinish();
  setStatus('WhatsApp is opening with your enquiry. Just press send there.', 'ok');
  enqGuardApply();
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (window.qfbDatesMissing && window.qfbDatesMissing()) return;
  const guard = enqGuardCheck();
  if (guard === 'bot') { setStatus('Thank you! Your enquiry has been sent. We will call you shortly.', 'ok'); return; }
  if (guard !== 'ok') return;
  const sendSig = enqSignature();
  const captcha = captchaOn() ? captchaToken() : '';
  if (captchaOn() && !captcha) return captchaAsk(captchaId === null
    ? 'The robot check is still loading. Please wait a moment, or call +91 83105 16238.'
    : 'Please tick \u201cI\u2019m not a robot\u201d, then press Send Enquiry.');
  if (!(EMAILJS.serviceId && EMAILJS.templateId && EMAILJS.publicKey)) {
    sendWhatsApp();
    setStatus('Opening WhatsApp with your enquiry. Just press send there.', 'ok');
    return;
  }
  const btn = document.getElementById('email-send');
  btn.disabled = true; btn.textContent = 'Sending...'; setStatus('');
  const f = enqData();
  if (f.get('botcheck')) { setStatus('Thank you! Your enquiry has been sent. We will call you shortly.', 'ok'); btn.disabled = false; btn.textContent = 'Send Enquiry'; return; }
  const guests = [1, 2, 3].map(i => (f.get(`guest${i}_name`) || f.get(`guest${i}_mobile`)) ? `${f.get(`guest${i}_name`) || '-'} (${f.get(`guest${i}_mobile`) || '-'})` : '').filter(Boolean).join(', ');
  const record = {
    name: f.get('name'), phone: f.get('phone'), email: f.get('email'),
    checkin: f.get('checkin'), checkout: f.get('checkout'), nights: f.get('checkin') ? String(nights) : '',
    occupancy: f.get('occupancy'), estimate: f.get('estimate'), guests, message: f.get('message'), site: location.host
  };
  // 1) Save a copy for the owner (shown under "Enquiries" after sign-in)
  const saved = (window.qfbSaveEnquiry ? window.qfbSaveEnquiry(record) : Promise.reject(new Error('not ready')))
    .then(() => true, err => { console.warn('Enquiry not saved', err); return false; });
  // 2) Email it through EmailJS (hotel Gmail)
  const emailed = fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service_id: EMAILJS.serviceId, template_id: EMAILJS.templateId, user_id: EMAILJS.publicKey,
          template_params: { ...record, enquiry_text: enquiryText(), ...(captcha ? { 'g-recaptcha-response': captcha } : {}) } })
      }).then(async r => {
        if (!r.ok && captcha && /captcha/i.test(await r.text().catch(() => ''))) return 'captcha';
        return r.ok;
      }).catch(err => { console.warn('Enquiry email failed', err); return false; });
  const [okSaved, okEmailed] = await Promise.all([saved, emailed]);
  captchaReset();
  if (okEmailed === 'captcha') {
    btn.disabled = false; btn.textContent = 'Send Enquiry';
    return captchaAsk('The robot check timed out. Please tick \u201cI\u2019m not a robot\u201d again and press Send Enquiry.');
  }
  if (!okEmailed) {
    // e.g. the email service's monthly limit is used up: never show "sent" when no email went out
    btn.disabled = false; btn.textContent = 'Send Enquiry';
    enqGuardApply();
    return showEmailDown();
  }
  if (okSaved || okEmailed) {
    enqGuardRecord(sendSig);
    if (window.qfbGuideFinish) window.qfbGuideFinish();
    form.reset();
    setFormOcc('single');
    setStatus('Thank you! Your enquiry has been sent. We will call you shortly.', 'ok');
  } else {
    setStatus('Email could not be sent just now, so we opened WhatsApp with your enquiry instead.', 'err');
    sendWhatsApp();
  }
  btn.disabled = false; btn.textContent = 'Send Enquiry';
  enqGuardApply();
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


document.querySelectorAll('.n-btn').forEach(b => b.addEventListener('click', () => {
  setNights(nights + Number(b.dataset.n));
  updateStay();
}));

// ---------- Live tariff + total inside the enquiry form ----------
const isoDate = x => { const z = new Date(x.getTime() - x.getTimezoneOffset() * 60000); return z.toISOString().split('T')[0]; };
function formNights() { return form.elements.checkin.value ? nights : 0; }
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
    const ci = form.elements.checkin.value, co = addDays(ci, n);
    html += `<div class="fe-row"><span>Stay</span><strong>${niceDate(ci)} → ${niceDate(co)}</strong></div>`;
    html += `<div class="fe-row"><span>${n} ${n === 1 ? 'night' : 'nights'} (without GST)</span><strong>${inr(base, base % 1 !== 0)}</strong></div>`;
    html += `<div class="fe-row"><span>GST (${r.gst}%)</span><strong>${inr(gst, gst % 1 !== 0)}</strong></div>`;
    html += `<div class="fe-row fe-total"><span>Total (with GST)</span><strong>${inr(grand, grand % 1 !== 0)}</strong></div>`;
    html += `<p class="fe-words">${inWords(grand)}</p>`;
    text += ` | ${n} night(s): ${inr(base, base % 1 !== 0)} without GST, ${inr(grand, grand % 1 !== 0)} with GST (${inWords(grand)})`;
  } else {
    html += `<p class="fe-hint">Choose your check-in date to see the check-out date and total.</p>`;
  }
  box.innerHTML = html;
  box.hidden = false;
  field.value = text;
}
form.elements.occupancy.addEventListener('change', updateEstimate);
form.elements.checkin.addEventListener('change', updateStay);
form.addEventListener('reset', () => setTimeout(() => { setNights(1); updateStay(); }, 0));

// ---------- Stay picker in the enquiry form: check-in date + nights ----------
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };
const niceDate = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
function setNights(n) {
  nights = Math.min(90, Math.max(1, n));
  document.getElementById('nights').textContent = nights;
  document.getElementById('nights-label').textContent = nights === 1 ? 'night' : 'nights';
}
function updateStay() {
  const ci = form.elements.checkin.value;
  form.elements.checkout.value = ci ? addDays(ci, nights) : '';
  updateEstimate();
}
document.getElementById('form-clear').addEventListener('click', () => { form.elements.checkin.value = ''; updateStay(); });
// "Send an Enquiry" links (hero, menu bar) just scroll to the form; never remember old dates
function clearRememberedDates() { form.elements.checkin.value = ''; updateStay(); }
window.addEventListener('pageshow', clearRememberedDates);
function datesMissing() {
  if (form.elements.checkin.value) return false;
  setStatus('Please select your check-in date.', 'err');
  form.elements.checkin.focus();
  try { form.elements.checkin.showPicker(); } catch (e) {}
  return true;
}
window.qfbDatesMissing = datesMissing;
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
// fills it in, and always shows the hotel's WhatsApp number and email. It stays after
// an enquiry is sent (showing "sent") and in the quiet state after the enquiry limit.
(() => {
  const guide = document.getElementById('enq-guide');
  const sec = document.querySelector('.enquiry-sec');
  if (!guide || !sec || !form) return;
  const steps = [...guide.querySelectorAll('[data-step]')];
  const now = document.getElementById('eg-now');
  const foot = document.getElementById('eg-foot');
  const toggle = document.getElementById('eg-toggle');
  const title = guide.querySelector('.eg-titles strong');
  const labels = { details: 'Your details', occ: 'Choose occupancy', date: 'Pick check-in date', nights: 'Set number of nights' };
  let nightsTouched = false;
  let sent = false;

  const ok = n => form.elements[n] && form.elements[n].value.trim() && form.elements[n].checkValidity();
  const state = () => ({
    details: ok('name') && ok('phone') && ok('email'),
    occ: !!form.elements.occupancy.value,
    date: !!form.elements.checkin.value,
    nights: !!form.elements.checkin.value || nightsTouched
  });
  const update = () => {
    const quiet = document.documentElement.classList.contains('enq-quiet');
    const st = state();
    let current = null, count = 0;
    steps.forEach(li => {
      const k = li.dataset.step, d = sent || st[k];
      li.classList.toggle('done', d);
      if (d) count++; else if (!current) current = k;
      li.classList.toggle('current', !quiet && k === current);
    });
    const all = count === steps.length;
    guide.classList.toggle('all-done', all || quiet);
    guide.classList.toggle('quiet', quiet);
    if (quiet) {
      title.textContent = 'Reach us directly';
      now.textContent = 'Call, WhatsApp or email us';
      foot.innerHTML = 'Please <b>call us</b>, or send your booking details on <b>WhatsApp</b> or <b>email</b> to the contacts below.';
    } else if (sent) {
      title.textContent = 'Enquiry sent';
      now.textContent = 'Thank you · we will call you shortly';
      foot.innerHTML = 'Your enquiry is with us. To add anything, send it on <b>WhatsApp</b> or <b>email</b> to the contacts below.';
    } else {
      title.textContent = 'Get your estimate';
      now.textContent = all ? 'All set · ready to send' : `Step ${steps.findIndex(l => l.dataset.step === current) + 1} of ${steps.length} · ${labels[current]}`;
      foot.innerHTML = all
        ? 'Your estimate is shown under the dates. Press <b>Send Enquiry</b> to send it to us.'
        : 'Your estimate (tariff + GST) appears right under the dates. Then press <b>Send Enquiry</b>.';
    }
  };
  // A new enquiry starts as soon as the guest types again after sending
  form.addEventListener('input', () => { sent = false; });
  ['input', 'change'].forEach(ev => form.addEventListener(ev, () => setTimeout(update, 0)));
  form.addEventListener('click', e => {
    if (e.target.closest('.n-btn')) nightsTouched = true;
    setTimeout(update, 0);
  });

  // Show whenever the Enquiry section is on screen
  const show = on => {
    if (on) { update(); guide.hidden = false; requestAnimationFrame(() => guide.classList.add('in')); }
    else guide.classList.remove('in');
  };
  new IntersectionObserver(es => es.forEach(e => show(e.isIntersecting)), { threshold: 0.12 }).observe(sec);

  // Collapse / expand (phones start collapsed so the form stays visible)
  const setOpen = o => { guide.classList.toggle('open', o); toggle.setAttribute('aria-expanded', o); };
  setOpen(!matchMedia('(max-width: 1299px)').matches);
  toggle.addEventListener('click', () => setOpen(!guide.classList.contains('open')));

  // Called only once an enquiry really went out (email or WhatsApp): show "sent", stay on screen
  window.qfbGuideFinish = () => { sent = true; nightsTouched = false; update(); };
  window.qfbGuideUpdate = update;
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
  [1, 2, 3].forEach(i => {
    const inp = form.elements[`guest${i}_mobile`];
    if (inp && inp.qfbFull) f.set(`guest${i}_mobile`, inp.qfbFull());
    f.delete(`guest${i}_cc`);
  });
  return f;
}

// ---------- Enquiry protection: repeats, limits and bots ----------
// - The same enquiry (nothing changed) can't be sent twice
// - 2 minutes between enquiries from the same phone/browser
// - At most 2 enquiries by email and 2 by WhatsApp per guest (this browser or the same
//   mobile number); after that the form quietly offers only Call Now, the number to
//   WhatsApp from their own mobile, and the hotel email to write to from their own email
// - Forms completed in under 3 seconds are treated as bots (shown "thank you", nothing sent)
const ENQ_GUARD = { max: 2, coolMs: 2 * 60 * 1000, minFillMs: 3000, key: 'qfbEnqSent' };
let enqFirstTouch = 0;
['focusin', 'input', 'pointerdown', 'keydown'].forEach(ev => form.addEventListener(ev, () => { if (!enqFirstTouch) enqFirstTouch = Date.now(); }, { passive: true }));
function enqSent() {
  try { const a = JSON.parse(localStorage.getItem(ENQ_GUARD.key) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function enqSignature() {
  const f = enqData();
  f.delete('botcheck');
  return [...f.entries()].map(([k, v]) => `${k}=${String(v).trim().toLowerCase().replace(/\s+/g, ' ')}`).sort().join('&');
}
function enqPhoneKey() { return (typeof fullPhone === 'function' ? fullPhone() : '').replace(/\D/g, ''); }
function enqGuardNote(html, kind) {
  let n = document.getElementById('enq-guard-note');
  if (!n) {
    n = document.createElement('p');
    n.id = 'enq-guard-note';
    n.setAttribute('role', 'status');
    document.getElementById('email-send').before(n);
  }
  if (html && kind !== 'limit') setStatus('');
  n.className = 'enq-guard-note ' + (kind || '');
  n.innerHTML = html;
  n.hidden = !html;
}
const isWa = s => s.c === 'w';
const enqLimitReached = (channel, pk) => {
  const sent = enqSent().filter(s => channel === 'w' ? isWa(s) : !isWa(s));
  return sent.length >= ENQ_GUARD.max || (!!pk && sent.filter(s => s.p === pk).length >= ENQ_GUARD.max);
};
function enqGuardApply() {
  const pk = enqPhoneKey();
  // Once a guest has used up their enquiries (2 by email or 2 by WhatsApp), quietly offer only
  // Call Now and "WhatsApp us from your mobile": no counts or limits are mentioned
  const quiet = enqLimitReached('e', pk) || enqLimitReached('w', pk);
  form.classList.toggle('enq-limited', quiet);
  form.classList.toggle('enq-closed', quiet);
  document.getElementById('email-send').hidden = quiet;
  document.getElementById('wa-send').hidden = quiet;
  document.documentElement.classList.toggle('wa-closed', quiet);
  document.documentElement.classList.toggle('enq-quiet', quiet);
  if (window.qfbGuideUpdate) window.qfbGuideUpdate();
  const cur = document.getElementById('enq-guard-note');
  if (quiet) enqGuardNote('<span class="q-line">For a quick reply, please call us, or send your enquiry from your own mobile on WhatsApp or from your own email:</span>'
    + '<a class="btn q-call" href="tel:+918310516238"><svg class="ic"><use href="#i-phone"/></svg>Call Now</a>'
    + '<span class="q-num"><svg class="ic"><use href="#i-wa"/></svg>+91 83105 16238</span>'
    + '<a class="q-num q-mail" href="mailto:qfbhotel@gmail.com?subject=Room%20enquiry"><svg class="ic"><use href="#i-mail"/></svg>qfbhotel@gmail.com</a>', 'limit quiet');
  else if (cur && cur.classList.contains('limit')) enqGuardNote('');
  return quiet;
}
function enqGuardCheck(channel) {
  channel = channel || 'e';
  if (form.elements.botcheck && form.elements.botcheck.checked) return 'bot';
  if (!enqFirstTouch || Date.now() - enqFirstTouch < ENQ_GUARD.minFillMs) return 'bot';
  if (enqGuardApply()) return 'limit';
  const sent = enqSent(), sig = enqSignature();
  if (sent.some(s => s.s === sig)) {
    enqGuardNote('We have already received <b>this same enquiry</b>' + '. Change your dates or details to send a new one.', 'dup');
    return 'dup';
  }
  const last = sent.reduce((m, s) => Math.max(m, s.t || 0), 0);
  const wait = last + ENQ_GUARD.coolMs - Date.now();
  if (wait > 0) {
    const secs = Math.ceil(wait / 1000);
    enqGuardNote(`Thanks, your last enquiry is with us. Please wait <b>${secs > 60 ? Math.ceil(secs / 60) + ' min' : secs + ' sec'}</b> before sending another.`, 'wait');
    return 'wait';
  }
  enqGuardNote('');
  return 'ok';
}
function enqGuardRecord(sig, channel) {
  const sent = enqSent();
  sent.push({ t: Date.now(), s: sig, p: enqPhoneKey(), c: channel === 'w' ? 'w' : 'e' });
  try { localStorage.setItem(ENQ_GUARD.key, JSON.stringify(sent.slice(-20))); } catch (e) {}
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="https://wa.me"]');
  if (a && document.documentElement.classList.contains('wa-closed')) e.preventDefault();
}, true);
// Clear a "same enquiry" / "please wait" note as soon as something changes
form.addEventListener('input', () => { const n = document.getElementById('enq-guard-note'); if (n && !n.classList.contains('limit')) enqGuardNote(''); enqGuardApply(); });
form.addEventListener('change', () => enqGuardApply());
enqGuardApply();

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
