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
const revealEls = document.querySelectorAll('.section-head, .room-card, .about-text, .about-media, .amenity-grid, .gallery-grid, .contact-info, .contact-form');
revealEls.forEach(el => el.classList.add('reveal'));
const revealObs = new IntersectionObserver(entries => {
  entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); revealObs.unobserve(en.target); } });
}, { threshold: 0.12 });
revealEls.forEach(el => revealObs.observe(el));

// ---------- Footer year ----------
document.getElementById('year').textContent = new Date().getFullYear();

// ---------- Gallery lightbox ----------
// Items are looked up on each open, so photos added by the owner are included.
const LB_SEL = '.gallery-grid button[data-full], .rf-media button[data-full]';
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
  items = [...document.querySelectorAll(LB_SEL)];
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

// ---------- Room occupancy picker -> pre-selects form ----------
const form = document.getElementById('enquiry-form');
document.getElementById('room-enquire').addEventListener('click', () => {
  const picked = document.querySelector('input[name="occ-pick"]:checked');
  if (picked) form.elements.occupancy.value = picked.value;
});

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
document.getElementById('room-enquire').addEventListener('click', renderGuests);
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
    ...[1, 2, 3].map(i => (f.get(`guest${i}_name`) || f.get(`guest${i}_mobile`)) && `Guest ${i}: ${f.get(`guest${i}_name`) || '-'} (${f.get(`guest${i}_mobile`) || '-'})`),
    f.get('message') && `Message: ${f.get('message')}`
  ].filter(Boolean).join('\n');
};
const sendWhatsApp = () => window.open(`https://wa.me/918310516238?text=${encodeURIComponent(enquiryText())}`, '_blank', 'noopener');

document.getElementById('wa-send').addEventListener('click', () => {
  if (!form.reportValidity()) return;
  sendWhatsApp();
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (!WEB3FORMS_KEY) {
    sendWhatsApp();
    setStatus('Opening WhatsApp with your enquiry. Just press send there.', 'ok');
    return;
  }
  const btn = document.getElementById('email-send');
  btn.disabled = true; btn.textContent = 'Sending...'; setStatus('');
  const f = new FormData(form);
  const payload = Object.fromEntries(f.entries());
  payload.access_key = WEB3FORMS_KEY;
  payload.subject = 'New room enquiry - QFB Hotel website';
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
    renderGuests();
    setStatus('Thank you! Your enquiry has been sent. We will call you shortly.', 'ok');
  } catch (err) {
    setStatus('Email could not be sent just now, so we opened WhatsApp with your enquiry instead.', 'err');
    sendWhatsApp();
  } finally {
    btn.disabled = false; btn.textContent = 'Send Enquiry';
  }
});
