// Mobile menu
const toggle = document.querySelector('.nav-toggle');
const links = document.querySelector('.nav-links');
toggle.addEventListener('click', () => {
  const open = links.classList.toggle('open');
  toggle.setAttribute('aria-expanded', open);
});
links.querySelectorAll('a').forEach(a => a.addEventListener('click', () => links.classList.remove('open')));

// Footer year
document.getElementById('year').textContent = new Date().getFullYear();

// Gallery lightbox
const imgs = [...document.querySelectorAll('.gallery-grid img')];
const lb = document.getElementById('lightbox');
const lbImg = lb.querySelector('img');
let idx = 0;
const show = i => { idx = (i + imgs.length) % imgs.length; lbImg.src = imgs[idx].src; lbImg.alt = imgs[idx].alt; };
imgs.forEach((img, i) => img.parentElement.addEventListener('click', () => { show(i); lb.classList.add('open'); }));
lb.querySelector('.lb-close').onclick = () => lb.classList.remove('open');
lb.querySelector('.lb-prev').onclick = e => { e.stopPropagation(); show(idx - 1); };
lb.querySelector('.lb-next').onclick = e => { e.stopPropagation(); show(idx + 1); };
lb.addEventListener('click', e => { if (e.target === lb) lb.classList.remove('open'); });
document.addEventListener('keydown', e => {
  if (!lb.classList.contains('open')) return;
  if (e.key === 'Escape') lb.classList.remove('open');
  if (e.key === 'ArrowLeft') show(idx - 1);
  if (e.key === 'ArrowRight') show(idx + 1);
});

// Enquiry form -> email
document.getElementById('enquiry-form').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const to = document.getElementById('c-email').textContent.trim();
  const body = `Name: ${f.get('name')}\nPhone: ${f.get('phone')}\nCheck-in: ${f.get('checkin') || '-'}\nCheck-out: ${f.get('checkout') || '-'}\n\n${f.get('message') || ''}`;
  window.location.href = `mailto:${to}?subject=${encodeURIComponent('Room enquiry - QFB Hotel')}&body=${encodeURIComponent(body)}`;
});
