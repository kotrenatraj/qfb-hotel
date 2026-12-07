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
links.querySelectorAll('a[href^="#"]:not(.btn)').forEach(a => navMap[a.getAttribute('href').slice(1)] = a);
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
const items = [...document.querySelectorAll('.gallery-grid button')];
const lb = document.getElementById('lightbox');
const lbImg = lb.querySelector('img');
const lbCap = lb.querySelector('figcaption');
let idx = 0;
const show = i => {
  idx = (i + items.length) % items.length;
  const thumb = items[idx].querySelector('img');
  lbImg.src = items[idx].dataset.full;
  lbImg.alt = thumb.alt;
  lbCap.textContent = `${thumb.alt}  ·  ${idx + 1} / ${items.length}`;
};
const openLb = i => { show(i); lb.classList.add('open'); lb.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; };
const closeLb = () => { lb.classList.remove('open'); lb.setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; };
items.forEach((b, i) => b.addEventListener('click', () => openLb(i)));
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

// ---------- Room "Enquire" pre-selects the room ----------
const form = document.getElementById('enquiry-form');
document.querySelectorAll('[data-room]').forEach(btn => btn.addEventListener('click', () => {
  form.elements.room.value = btn.dataset.room;
}));

// Check-out can't be before check-in
const today = new Date().toISOString().split('T')[0];
form.elements.checkin.min = today;
form.elements.checkout.min = today;
form.elements.checkin.addEventListener('change', () => {
  form.elements.checkout.min = form.elements.checkin.value || today;
  if (form.elements.checkout.value && form.elements.checkout.value < form.elements.checkin.value) form.elements.checkout.value = '';
});

// ---------- Enquiry form: email via FormSubmit ----------
const statusEl = document.getElementById('form-status');
const setStatus = (msg, cls) => { statusEl.textContent = msg; statusEl.className = 'form-status ' + (cls || ''); };

form.addEventListener('submit', async e => {
  e.preventDefault();
  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Sending...';
  setStatus('');
  try {
    const res = await fetch('https://formsubmit.co/ajax/qfbhotel@gmail.com', {
      method: 'POST',
      headers: { 'Accept': 'application/json' },
      body: new FormData(form)
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && String(data.success) === 'true') {
      form.reset();
      setStatus('Thank you! Your enquiry has been sent. We will call you shortly.', 'ok');
    } else {
      throw new Error(data.message || 'Send failed');
    }
  } catch (err) {
    setStatus('Sorry, we could not send that right now. Please call +91 83105 16238 or use WhatsApp.', 'err');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Send Enquiry';
  }
});

// ---------- Send enquiry on WhatsApp ----------
document.getElementById('wa-send').addEventListener('click', () => {
  const f = new FormData(form);
  const lines = [
    'Hello QFB Hotel, I would like to enquire about a room.',
    f.get('name') && `Name: ${f.get('name')}`,
    f.get('phone') && `Phone: ${f.get('phone')}`,
    f.get('checkin') && `Check-in: ${f.get('checkin')}`,
    f.get('checkout') && `Check-out: ${f.get('checkout')}`,
    `Room: ${f.get('room')}`,
    f.get('guests') && `Guests: ${f.get('guests')}`,
    f.get('message') && `Message: ${f.get('message')}`
  ].filter(Boolean);
  window.open(`https://wa.me/918310516238?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
});
