// =====================================================================
// QFB Hotel - owner sign-in and on-page editing
// ---------------------------------------------------------------------
// Visitors: loads any text/photo changes the owner has saved (Firestore).
// Owner (qfbhotel@gmail.com only): sign in with email + password (asked every time), edit text in place,
// replace photos, add/remove gallery photos, then Save.
// Security is enforced by Firestore rules (only qfbhotel@gmail.com can write),
// not just by this page.
// =====================================================================

// Paste the Firebase web config here (Firebase console > Project settings > Your apps).
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCmQzqaoFYAJ7i2rsstCExFQWU3SDzSuvQ",
  authDomain: "qfb-hotel-b522a.firebaseapp.com",
  projectId: "qfb-hotel-b522a",
  storageBucket: "qfb-hotel-b522a.firebasestorage.app",
  messagingSenderId: "863554162911",
  appId: "1:863554162911:web:aeaf71fd5c84b1c930d96a"
};

const OWNER_EMAIL = 'qfbhotel@gmail.com';
const SDK = 'https://www.gstatic.com/firebasejs/12.19.0';

let fb = null;          // loaded Firebase modules + instances
let saved = { texts: {}, hiddenGallery: [], hiddenRooms: [], extras: [] };
let extras = [];        // working list of added text blocks
let editing = false;
const pending = { texts: {}, images: {}, adds: [], delStatic: new Set(), delDocs: new Set(), delRooms: new Set(), moves: {}, extras: false, menu: null };

// ---------- Small UI helpers ----------
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function modal(title, html, buttons = [{ label: 'OK' }]) {
  let m = $('#owner-modal');
  if (!m) {
    m = document.createElement('div');
    m.id = 'owner-modal';
    m.className = 'om-backdrop';
    m.innerHTML = '<div class="om-box" role="dialog" aria-modal="true"><h3></h3><div class="om-body"></div><div class="om-actions"></div></div>';
    document.body.appendChild(m);
  }
  $('h3', m).textContent = title;
  $('.om-body', m).innerHTML = html;
  const actions = $('.om-actions', m);
  actions.innerHTML = '';
  buttons.forEach(b => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'btn btn-small' + (b.secondary ? ' om-secondary' : '');
    el.textContent = b.label;
    el.onclick = () => { if (!b.keepOpen) m.classList.remove('open'); b.onClick && b.onClick(); };
    actions.appendChild(el);
  });
  m.classList.add('open');
}

function toast(msg) {
  let t = $('#owner-toast');
  if (!t) { t = document.createElement('div'); t.id = 'owner-toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------- Firebase loading ----------
async function loadFirebase() {
  if (fb) return fb;
  const [app, auth, fs] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`)
  ]);
  const a = app.initializeApp(FIREBASE_CONFIG);
  fb = { ...auth, ...fs, auth: auth.getAuth(a), db: fs.getFirestore(a) };
  // Signed in only while this tab is open: closing it signs the owner out.
  try { await auth.setPersistence(fb.auth, auth.browserSessionPersistence); } catch (err) { console.warn(err); }
  return fb;
}

// ---------- Empty text: hide it (and its list row if everything in the row is empty) ----------
function updateEmpty() {
  $$('[data-edit]').forEach(el => el.classList.toggle('is-empty', el.textContent.trim() === ''));
  $$('li').forEach(li => {
    if (li.matches('[data-edit]')) return;
    const eds = $$('[data-edit]', li);
    li.classList.toggle('all-empty', eds.length > 0 && eds.every(el => el.classList.contains('is-empty')));
  });
}

// ---------- Added text blocks (paragraphs, tags, amenities, whole sections) ----------
const SLOT_TYPES = { about: 'p', room: 'p', contact: 'p', room_tags: 'tag', amenities: 'amenity', sections: 'section' };
const ADD_LABELS = { p: '+ Add paragraph', tag: '+ Add tag', amenity: '+ Add amenity', section: '+ Add new section' };
const PLACEHOLDERS = { p: 'Type your text here', tag: 'New tag', amenity: 'New amenity', section_t: 'Section title', section_p: 'Section text' };

function makeEditable(el) {
  if (!editing) return;
  el.setAttribute('contenteditable', 'plaintext-only');
  if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true');
}

function buildExtra(x) {
  let el;
  if (x.type === 'p') {
    el = document.createElement('p'); el.className = 'extra-p'; el.dataset.edit = x.id;
  } else if (x.type === 'tag') {
    el = document.createElement('li'); el.dataset.edit = x.id;
  } else if (x.type === 'amenity') {
    el = document.createElement('li');
    el.innerHTML = '<svg><use href="#i-check"/></svg><span></span>';
    el.querySelector('span').dataset.edit = x.id;
  } else if (x.type === 'section') {
    el = document.createElement('section');
    el.className = 'section container custom-section';
    el.innerHTML = '<div class="section-head"><h2></h2><p></p><div class="extra-slot"></div></div>';
    el.querySelector('h2').dataset.edit = x.id + '_t';
    el.querySelector('p').dataset.edit = x.id + '_p';
    el.querySelector('.extra-slot').dataset.slot = x.id;
  }
  el.dataset.extra = x.id;
  return el;
}
const slotTypeOf = slot => SLOT_TYPES[slot] || 'p';   // custom sections hold paragraphs

function renderExtras() {
  $$('[data-extra]').forEach(el => el.remove());
  // sections first so their own paragraph slots exist
  const ordered = [...extras.filter(x => x.type === 'section'), ...extras.filter(x => x.type !== 'section')];
  ordered.forEach(x => {
    const slot = $(`[data-slot="${x.slot}"]`);
    if (!slot) return;
    const el = buildExtra(x);
    const addBtn = $(':scope > .add-li, :scope > .add-btn', slot);
    slot.insertBefore(el, addBtn || null);
  });
  const all = { ...saved.texts, ...pending.texts };
  extras.forEach(x => extraKeys(x).forEach(k => {
    if (all[k] != null) $$(`[data-edit="${k}"]`).forEach(el => el.textContent = String(all[k]).replace(/[ \t]*\n\s*/g, '\n'));
  }));
}

// ---------- While editing: show each section's name at its top ----------
const SECTION_NAMES = { about: 'About', rooms: 'Rooms', amenities: 'Amenities', gallery: 'Gallery', contact: 'Contact & Enquiries' };
function updateSectionLabels() {
  $$('.sec-label').forEach(l => l.remove());
  if (!editing) return;
  const hero = $('.hero');
  if (hero) { const l = document.createElement('div'); l.className = 'sec-label'; l.textContent = 'Editing: Top banner'; hero.prepend(l); }
  $$('section.section').forEach(sec => {
    const h2 = $('h2', sec);
    const name = (h2 && h2.textContent.trim()) || SECTION_NAMES[sec.id] || 'New section (type a title)';
    const l = document.createElement('div');
    l.className = 'sec-label';
    l.textContent = sec.classList.contains('legacy-tariff') ? 'Old tariff text, hidden from visitors. Delete its text to remove it.' : 'Editing: ' + name;
    sec.prepend(l);
  });
}

function extraKeys(x) { return x.type === 'section' ? [x.id + '_t', x.id + '_p'] : [x.id]; }

function addButtons(on) {
  $$('.add-btn, .add-li').forEach(b => b.remove());
  if (!on) return;
  $$('[data-slot]').forEach(slot => {
    const type = slotTypeOf(slot.dataset.slot);
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'add-btn'; btn.textContent = ADD_LABELS[type];
    btn.dataset.addSlot = slot.dataset.slot;
    if (slot.tagName === 'UL') { const li = document.createElement('li'); li.className = 'add-li'; li.appendChild(btn); slot.appendChild(li); }
    else slot.appendChild(btn);
  });
}

function addExtra(slotName) {
  const type = slotTypeOf(slotName);
  const x = { id: 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type, slot: slotName };
  extras.push(x);
  pending.extras = true;
  const slot = $(`[data-slot="${slotName}"]`);
  const el = buildExtra(x);
  slot.insertBefore(el, $(':scope > .add-li, :scope > .add-btn', slot) || null);
  if (type === 'section') addButtons(true);   // new section needs its own "+ Add paragraph"
  el.classList.add('just-added');
  setTimeout(() => el.classList.remove('just-added'), 1600);
  $$('[data-edit]', el.matches('[data-edit]') ? el.parentNode : el).forEach(e => {
    if (!e.closest(`[data-extra="${x.id}"]`)) return;
    const ph = type === 'section' ? (e.tagName === 'H2' ? PLACEHOLDERS.section_t : PLACEHOLDERS.section_p) : PLACEHOLDERS[type];
    e.dataset.placeholder = ph;
    makeEditable(e);
  });
  if (el.matches('[data-edit]')) { el.dataset.placeholder = PLACEHOLDERS[type]; makeEditable(el); }
  updateEmpty();
  const first = el.matches('[data-edit]') ? el : $('[data-edit]', el);
  first.focus();
  setTimeout(() => first.scrollIntoView({ block: 'center', behavior: 'smooth' }), 250);
  updateSectionLabels();
  refreshToolbar();
}

const updateTariffs = () => { window.qfbUpdateTariffs && window.qfbUpdateTariffs(); renderInlineLists(); };

// Display only: an added section whose lines are all short (like Nearby Places) is shown as
// "Name • Name • Name" wrapping over as many lines as needed. The owner still edits one per line.
function renderInlineLists() {
  $$('.custom-section').forEach(sec => {
    $$('.inline-list', sec).forEach(x => x.remove());
    sec.classList.remove('as-list');
    if (editing) return;
    const lines = $$('.section-head p[data-edit]', sec)
      .flatMap(p => p.textContent.split('\n')).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2 || lines.some(l => l.length > 50)) return;
    const list = document.createElement('p');
    list.className = 'inline-list';
    lines.forEach((l, i) => {
      if (i) list.append(' ');
      const t = document.createElement('span'); t.className = 'item'; t.textContent = l; list.appendChild(t);
    });
    $('.section-head', sec).appendChild(list);
    sec.classList.add('as-list');
  });
}

// ---------- Apply saved content for every visitor ----------
function setImage(key, full, thumb) {
  $$(`[data-edit-img="${key}"]`).forEach(img => {
    if (key === 'hero') {
      img.src = full;
      const src = img.closest('picture')?.querySelector('source');
      if (src) src.srcset = full;
    } else {
      img.src = thumb || full;
    }
    const btn = img.closest('button[data-full]');
    if (btn) btn.dataset.full = full;
  });
}

function galleryButton(full, thumb, alt, extra = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.full = full;
  Object.entries(extra).forEach(([k, v]) => b.dataset[k] = v);
  const img = document.createElement('img');
  img.src = thumb; img.alt = alt || 'QFB Hotel photo'; img.loading = 'lazy'; img.width = 480; img.height = 360;
  b.appendChild(img);
  return b;
}

async function loadContent() {
  const { db, doc, getDoc, getDocs, collection, query, orderBy } = fb;
  // Gallery photos are large, so start that download now but apply the small page settings first
  const galPromise = getDocs(query(collection(db, 'gallery'), orderBy('order')));
  const [contentSnap, imgSnap] = await Promise.all([
    getDoc(doc(db, 'site', 'content')),
    getDocs(collection(db, 'images'))
  ]);
  if (contentSnap.exists()) {
    const d = contentSnap.data();
    saved.texts = d.texts || {};
    saved.hiddenGallery = d.hiddenGallery || [];
    saved.hiddenRooms = d.hiddenRooms || [];
    saved.extras = d.extras || [];
  }
  extras = saved.extras.map(x => ({ ...x }));
  renderExtras();
  Object.entries(saved.texts).forEach(([k, v]) => $$(`[data-edit="${k}"]`).forEach(el => el.textContent = String(v).replace(/[ \t]*\n\s*/g, '\n')));
  updateEmpty();
  updateTariffs();
  imgSnap.forEach(s => { const d = s.data(); setImage(s.id, d.full, d.thumb); });

  const grid = $('#gallery-grid');
  saved.hiddenGallery.forEach(path => $$(`button[data-full="${CSS.escape(path)}"]`, grid).forEach(b => b.remove()));
  saved.hiddenRooms.forEach(key => $$(`.rf-media [data-edit-img="${key}"]`).forEach(img => img.closest('button')?.remove()));
  updateRoomMedia();
  // Remember what is hidden, so the next visit hides it before anything is drawn
  try { localStorage.setItem('qfbHidden', JSON.stringify({ rooms: saved.hiddenRooms, gallery: saved.hiddenGallery })); } catch (e) {}
  document.documentElement.classList.remove('rooms-loading');

  const galSnap = await galPromise;
  galSnap.forEach(s => {
    const d = s.data();
    albumGrid(d.album).appendChild(galleryButton(d.full, d.thumb, d.alt, { gid: s.id, album: d.album || '' }));
  });
  updateFoodPhotos();
  loadMenu().catch(err => console.warn('Menu load failed', err));
}

// Standard Room card: drop the photo column when every room photo has been removed
function updateRoomMedia() {
  const media = $('.rf-media');
  if (!media) return;
  const empty = !$('button[data-full]', media);
  media.hidden = empty;
  media.closest('.room-feature')?.classList.toggle('no-media', empty);
}

// ---------- Image compression (keeps each photo small) ----------
async function compress(file, maxW, maxH, cover, maxBytes) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  const src = bmp || await new Promise((res, rej) => {
    const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file);
  });
  const sw = src.width, sh = src.height;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  if (cover) {
    c.width = maxW; c.height = maxH;
    const s = Math.max(maxW / sw, maxH / sh);
    const w = sw * s, h = sh * s;
    ctx.drawImage(src, (maxW - w) / 2, (maxH - h) / 2, w, h);
  } else {
    const s = Math.min(1, maxW / sw, maxH / sh);
    c.width = Math.round(sw * s); c.height = Math.round(sh * s);
    ctx.drawImage(src, 0, 0, c.width, c.height);
  }
  let q = 0.78, out = c.toDataURL('image/jpeg', q);
  while (out.length > maxBytes && q > 0.35) { q -= 0.08; out = c.toDataURL('image/jpeg', q); }
  return out;
}
const makeFull = f => compress(f, 1400, 1400, false, 650000);
const makeThumb = f => compress(f, 480, 360, true, 90000);

function pickFiles(multiple, accept = 'image/*') {
  return new Promise(res => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept; inp.multiple = multiple;
    inp.onchange = () => res([...inp.files]);
    inp.click();
  });
}

// ---------- Restaurant menu PDF (owner can replace it in Edit mode) ----------
// Saved in the Firestore collection "menu":
//   meta            { pages, chunks, name, updatedAt }
//   pdf_0..         the PDF itself, as pieces of a data URL (each doc must stay under 1 MB)
//   thumb_1.., page_1..  small and large pictures of each page
// Without a saved menu, the page keeps showing menu/QFB-Menu.pdf from the website files.
const MENU_CHUNK = 700000;
const MENU_MAX_PAGES = 8;
const MENU_MAX_BYTES = 5 * 1024 * 1024;
let menuPdfUrl = null;    // blob URL of the saved (or newly chosen) PDF
let menuPdfLoad = null;   // promise while that PDF is downloading
const range1 = n => Array.from({ length: n }, (_, i) => i + 1);

function renderMenuPages(pages) {
  const box = $('#menu-pages');
  if (!box) return;
  box.innerHTML = '';
  pages.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.full = p.full || p.thumb;
    b.dataset.menuPage = i + 1;
    b.setAttribute('aria-label', `View menu page ${i + 1} of ${pages.length}`);
    const img = document.createElement('img');
    img.src = p.thumb; img.alt = `QFB Hotel restaurant menu, page ${i + 1}`;
    img.width = p.w || 560; img.height = p.h || 786;
    b.appendChild(img);
    box.appendChild(b);
  });
}
function setMenuPdf(url) {
  menuPdfUrl = url;
  $$('#menu-open, #menu-download').forEach(a => a.href = url);
}

async function loadMenu() {
  const { db, doc, getDoc } = fb;
  const metaSnap = await getDoc(doc(db, 'menu', 'meta'));
  if (!metaSnap.exists() || pending.menu) return;
  const m = metaSnap.data();
  if (!m.pages || !m.chunks) return;
  // Download the PDF in the background; the PDF buttons wait for it if tapped early.
  menuPdfLoad = (async () => {
    const parts = await Promise.all([...Array(m.chunks).keys()].map(i => getDoc(doc(db, 'menu', 'pdf_' + i))));
    const blob = await (await fetch(parts.map(s => s.data().data).join(''))).blob();
    if (!pending.menu) setMenuPdf(URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })));
  })();
  const thumbs = await Promise.all(range1(m.pages).map(i => getDoc(doc(db, 'menu', 'thumb_' + i))));
  if (pending.menu) return;
  renderMenuPages(thumbs.map(s => s.data()).map(d => ({ thumb: d.data, w: d.w, h: d.h })));
  const fulls = await Promise.all(range1(m.pages).map(i => getDoc(doc(db, 'menu', 'page_' + i))));
  if (pending.menu) return;
  fulls.forEach((s, i) => {
    const b = $(`#menu-pages button[data-menu-page="${i + 1}"]`);
    if (b && s.exists()) b.dataset.full = s.data().data;
  });
}

// PDF buttons tapped before the saved PDF has finished downloading
document.addEventListener('click', async e => {
  const a = e.target.closest('#menu-open, #menu-download');
  if (!a || editing || menuPdfUrl || !menuPdfLoad) return;
  e.preventDefault();
  const w = a.id === 'menu-open' ? window.open('', '_blank') : null;
  try { await menuPdfLoad; } catch (err) { console.warn('Menu PDF load failed', err); }
  if (!menuPdfUrl) { if (w) w.close(); return; }
  if (w) w.location.href = menuPdfUrl; else a.click();
});

function canvasJpeg(c, maxBytes) {
  let q = 0.82, out = c.toDataURL('image/jpeg', q);
  while (out.length > maxBytes && q > 0.35) { q -= 0.08; out = c.toDataURL('image/jpeg', q); }
  return out;
}

async function replaceMenuPdf() {
  const [file] = await pickFiles(false, 'application/pdf,.pdf');
  if (!file) return;
  if (file.type && file.type !== 'application/pdf') { modal('Not a PDF', '<p>Please choose the menu as a PDF file.</p>'); return; }
  if (file.size > MENU_MAX_BYTES) { modal('PDF too large', '<p>Please choose a menu PDF smaller than 5 MB.</p>'); return; }
  toast('Reading the menu PDF...');
  try {
    const base = document.baseURI;
    const pdfjs = await import(new URL('vendor/pdfjs/pdf.min.mjs', base).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', base).href;
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    if (pdf.numPages > MENU_MAX_PAGES) {
      modal('Too many pages', `<p>The menu can have up to ${MENU_MAX_PAGES} pages. This PDF has ${pdf.numPages}.</p>`);
      return;
    }
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      toast(`Preparing page ${i} of ${pdf.numPages}...`);
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 1400 / page.getViewport({ scale: 1 }).width });
      const c = document.createElement('canvas');
      c.width = Math.round(viewport.width); c.height = Math.round(viewport.height);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvas: c, canvasContext: ctx, viewport }).promise;
      const t = document.createElement('canvas');
      t.width = 560; t.height = Math.round(c.height * 560 / c.width);
      const tctx = t.getContext('2d');
      tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(c, 0, 0, t.width, t.height);
      pages.push({ full: canvasJpeg(c, 650000), thumb: canvasJpeg(t, 150000), w: t.width, h: t.height });
    }
    const pdfData = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    pending.menu = { pages, pdfData, name: file.name };
    menuPdfLoad = null;
    renderMenuPages(pages);
    setMenuPdf(URL.createObjectURL(file));
    refreshToolbar();
    toast('New menu ready. Press Save to publish it.');
  } catch (err) {
    console.error(err);
    modal('Could not read the PDF', '<p>This file could not be opened as a menu. Please check it is a normal PDF and try again.</p>' + `<p class="om-small">${esc(err.message || err)}</p>`);
  }
}

function menuEditButton(on) {
  $$('.menu-replace').forEach(b => b.remove());
  const actions = $('#restaurant .menu-actions');
  if (!on || !actions) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'menu-replace';
  b.textContent = 'Replace menu PDF';
  b.onclick = e => { e.preventDefault(); e.stopPropagation(); replaceMenuPdf(); };
  actions.after(b);
}

// ---------- Enquiries: a copy of each WhatsApp / email enquiry is saved in Firestore ("enquiries") ----------
// Visitors can only add one; only the owner can read or delete them (see Firestore rules).
// Enquiry copies are saved by script.js (sendEnquiryCopy); only the owner reads them here.
// When the owner is signed in on this device, each copy's result is shown, so a test is easy to check.
document.addEventListener('qfb-enquiry-copy', e => {
  if (!$('#owner-toolbar')) return;
  const d = e.detail || {};
  toast(d.ok ? `Enquiry copy saved (${d.via}). It is in Enquiries now.` : `Enquiry copy NOT saved: ${d.error || 'unknown error'}`);
  if (d.ok) countEnquiries();
});

async function fetchEnquiries() {
  const { db, getDocs, collection, query, orderBy, limit } = fb;
  return getDocs(query(collection(db, 'enquiries'), orderBy('createdAt', 'desc'), limit(2000)));
}
// "New" = arrived since the owner last opened the Enquiries list on this device
const ENQ_SEEN = 'qfbEnqSeen';
const enqMs = d => d.createdAt?.toMillis ? d.createdAt.toMillis() : d.createdAt?.toDate ? d.createdAt.toDate().getTime() : 0;
const seenAt = () => Number(localStorage.getItem(ENQ_SEEN) || 0);
async function countEnquiries() {
  try {
    const snap = await fetchEnquiries();
    let n = 0, fresh = 0; const seen = seenAt();
    snap.forEach(s => { n++; if (enqMs(s.data()) > seen) fresh++; });
    const b = $('#ot-enq');
    if (b) b.innerHTML = `Enquiries (${n})${fresh ? ` <span class="ot-new">${fresh}<span class="ot-new-w"> new</span></span>` : ''}`;
    return { n, fresh };
  } catch (err) { console.warn('Enquiries not readable yet (check Firestore rules)', err); return { n: 0, fresh: 0 }; }
}
// Right after sign-in: a welcome box when there are new enquiries
async function welcomeOwner() {
  const { fresh } = await countEnquiries();
  const again = sessionStorage.getItem('qfbWelcomed'); sessionStorage.setItem('qfbWelcomed', '1');
  if (again) return;                       // once per sign-in (not after every page refresh)
  if (!fresh) { toast('Welcome! Tap "Edit page" to make changes.'); return; }
  modal('Welcome back!', `<p class="om-welcome"><span class="om-new-num">${fresh}</span> new enquir${fresh === 1 ? 'y' : 'ies'} since you last looked.</p>`, [
    { label: 'View enquiries', onClick: () => showEnquiries() },
    { label: 'Later', secondary: true }
  ]);
}
const enqWhen = ts => ts?.toDate ? ts.toDate().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const enqNice = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
const ENQ_COLS = [['createdAt', 'Received'], ['via', 'Sent on'], ['name', 'Name'], ['phone', 'Mobile'], ['email', 'Email'],
  ['occupancy', 'Occupancy'], ['checkin', 'Check-in'], ['nights', 'Nights'], ['checkout', 'Check-out'], ['rooms', 'Rooms'],
  ['stay2', 'Second stay'], ['guests', 'Guests'], ['message', 'Message'], ['estimate', 'Estimate']];

// Download every enquiry as a real Excel file (.xlsx), built right here in the browser (no extra service).
// An .xlsx is a small zip of XML files; this writes one sheet with a bold header row and sensible column widths.
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipFiles(files) {          // files: [[name, string]] -> Uint8Array (stored, no compression)
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const u16 = n => [n & 255, (n >>> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  for (const [name, text] of files) {
    const nm = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const head = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nm.length), ...u16(0)];
    parts.push(new Uint8Array(head), nm, data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), nm);
    offset += head.length + nm.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(offset), ...u16(0)]);
  const all = [...parts, ...central, end], out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let o = 0; all.forEach(p => { out.set(p, o); o += p.length; });
  return out;
}
function makeXlsx(rows, widths) {   // rows: array of arrays of strings; first row = header (bold)
  const x = v => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const sheetRows = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => `<c r="${col(ci)}${ri + 1}" t="inlineStr"${ri === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${x(v)}</t></is></c>`).join('')}</row>`).join('');
  const cols = `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zipFiles([
    ['[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Enquiries" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${H}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${H}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${sheetRows}</sheetData></worksheet>`]
  ]);
}
function downloadEnquiries(docs) {
  const rows = [ENQ_COLS.map(c => c[1])];
  docs.forEach(({ d }) => rows.push(ENQ_COLS.map(([k]) => k === 'createdAt' ? enqWhen(d.createdAt) : (d[k] ?? ''))));
  const widths = { createdAt: 22, via: 10, name: 24, phone: 18, email: 28, occupancy: 18, checkin: 12, nights: 8, checkout: 12, rooms: 8, stay2: 30, guests: 40, message: 50, estimate: 30 };
  const blob = new Blob([makeXlsx(rows, ENQ_COLS.map(([k]) => widths[k] || 15))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `QFB-enquiries-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Downloaded. Open the file in Excel or Google Sheets.');
}

// Delete in bulk: before this month, before this year, or everything
async function clearEnquiries(docs, which) {
  const now = new Date();
  const cut = which === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1) : which === 'year' ? new Date(now.getFullYear(), 0, 1) : null;
  const gone = docs.filter(({ d }) => !cut || !d.createdAt?.toDate || d.createdAt.toDate() < cut);
  const what = which === 'month' ? 'from before this month' : which === 'year' ? `from before ${now.getFullYear()}` : 'ALL';
  if (!gone.length) { toast(`No enquiries ${which === 'all' ? 'to delete' : what}.`); return; }
  if (!window.confirm(`Delete ${gone.length} enquir${gone.length === 1 ? 'y' : 'ies'} ${what}? This cannot be undone. Tip: download them first.`)) return;
  toast('Deleting...');
  try {
    for (let i = 0; i < gone.length; i += 400) {
      const batch = fb.writeBatch(fb.db);
      gone.slice(i, i + 400).forEach(({ id }) => batch.delete(fb.doc(fb.db, 'enquiries', id)));
      await batch.commit();
    }
    toast(`Deleted ${gone.length}.`);
  } catch (err) { toast('Could not delete: ' + (err.code || err.message)); }
  countEnquiries();
  showEnquiries();
}

async function showEnquiries() {
  let snap;
  try { snap = await fetchEnquiries(); }
  catch (err) {
    modal('Enquiries', `<p>Saved enquiries could not be opened. In Firebase: Firestore Database &gt; Rules, publish the rules from the website instructions.</p><p class="om-small">${esc(err.code || err.message || err)}</p>`);
    return;
  }
  const docs = [];
  snap.forEach(s => docs.push({ id: s.id, d: s.data() }));
  const seen = seenAt();
  const rows = docs.map(({ id, d }) => {
    const tel = (d.phone || '').replace(/[^\d+]/g, '');
    const isNew = enqMs(d) > seen;
    return `<div class="enq" data-id="${esc(id)}">
      <div class="enq-top"><strong>${isNew ? '<span class="enq-new">New</span>' : ''}${esc(d.name || '(no name)')}</strong><span>${esc(enqWhen(d.createdAt))}</span></div>
      ${d.via ? `<div class="enq-small">Sent on ${esc(d.via)}</div>` : ''}
      <div>${tel ? `<a href="tel:${esc(tel)}">${esc(d.phone)}</a>` : ''}${d.email ? ` · <a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : ''}</div>
      <div>${esc(d.occupancy || '')}${d.checkin ? ` · ${esc(enqNice(d.checkin))} → ${esc(enqNice(d.checkout))}` : ''}${d.nights ? ` (${esc(d.nights)} night${d.nights === '1' ? '' : 's'})` : ''}${d.rooms && d.rooms !== '1' ? ` · ${esc(d.rooms)} rooms` : ''}</div>
      ${d.stay2 ? `<div class="enq-small">Second stay: ${esc(d.stay2)}</div>` : ''}
      ${d.estimate ? `<div class="enq-small">${esc(d.estimate)}</div>` : ''}
      ${d.guests ? `<div class="enq-small">Guests: ${esc(d.guests)}</div>` : ''}
      ${d.message ? `<div class="enq-msg">${esc(d.message)}</div>` : ''}
      <button type="button" class="enq-del">Delete</button>
    </div>`;
  });
  const tools = docs.length ? `<div class="enq-tools">
      <button type="button" class="enq-tool" data-enq="download">Download for Excel</button>
      <button type="button" class="enq-tool enq-danger" data-enq="month">Delete before this month</button>
      <button type="button" class="enq-tool enq-danger" data-enq="year">Delete before this year</button>
      <button type="button" class="enq-tool enq-danger" data-enq="all">Delete all</button>
    </div>` : '';
  // Opening the list marks everything as seen (on this device)
  const newest = docs.reduce((m, { d }) => Math.max(m, enqMs(d)), 0);
  if (newest > seen) { localStorage.setItem(ENQ_SEEN, String(newest)); setTimeout(countEnquiries, 0); }
  modal(`Enquiries (${rows.length})`, rows.length ? `${tools}<div class="enq-list">${rows.join('')}</div>` : '<p>No enquiries yet.</p>', [{ label: 'Close' }]);
  $$('#owner-modal .enq-tool').forEach(btn => btn.onclick = () => btn.dataset.enq === 'download' ? downloadEnquiries(docs) : clearEnquiries(docs, btn.dataset.enq));
  $$('#owner-modal .enq-del').forEach(btn => btn.onclick = async () => {
    const row = btn.closest('.enq');
    if (!window.confirm('Delete this enquiry?')) return;
    try { await fb.deleteDoc(fb.doc(fb.db, 'enquiries', row.dataset.id)); row.remove(); countEnquiries(); }
    catch (err) { toast('Could not delete: ' + (err.code || err.message)); }
  });
}

// ---------- Owner mode ----------
function pendingCount() {
  return Object.keys(pending.texts).length + Object.keys(pending.images).length +
    pending.adds.length + pending.delStatic.size + pending.delDocs.size + pending.delRooms.size + Object.keys(pending.moves).length + (pending.extras ? 1 : 0) + (pending.menu ? 1 : 0);
}
function refreshToolbar() {
  const n = pendingCount();
  const save = $('#ot-save');
  if (save) { save.disabled = n === 0; save.textContent = n ? `Save changes (${n})` : 'Save changes'; }
  const ed = $('#ot-edit');
  if (ed) { ed.classList.toggle('on', editing); ed.textContent = editing ? 'Done editing' : 'Edit page'; }
}

function addDeleteBadges() {
  $$('#gallery-grid button[data-full], #food-grid button[data-full], #room-grid button[data-full], #resto-grid button[data-full], .rf-media button[data-full]').forEach(b => {
    // Owner-added photos in Gallery / Kitchen can be moved between the two
    if (b.dataset.gid && b.closest('#gallery-grid, #food-grid') && !$('.g-move', b)) {
      const m = document.createElement('span');
      const toFood = !!b.closest('#gallery-grid');
      m.className = 'g-move'; m.dataset.to = toFood ? 'food' : '';
      m.textContent = toFood ? '→ Kitchen' : '→ Gallery';
      m.title = toFood ? 'Move to From Our Kitchen' : 'Move to Gallery';
      b.appendChild(m);
    }
    if ($('.g-del', b)) return;
    const x = document.createElement('span');
    x.className = 'g-del'; x.textContent = '✕'; x.title = 'Remove photo';
    b.appendChild(x);
  });
}

function setEditing(on) {
  editing = on;
  document.body.classList.toggle('owner-editing', on);
  $$('[data-edit]').forEach(el => {
    if (on) { el.setAttribute('contenteditable', 'plaintext-only'); if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true'); el.spellcheck = true; }
    else el.removeAttribute('contenteditable');
  });
  if (on) addDeleteBadges(); else $$('.g-del, .g-move').forEach(x => x.remove());
  addButtons(on);
  menuEditButton(on);
  updateFoodPhotos();
  updateRoomAdd();
  updateEmpty();
  updateSectionLabels();
  renderInlineLists();
  if (on) toast('Tap any text to change it. Tap a photo to replace it.');
  refreshToolbar();
}

function buildToolbar(user) {
  document.body.classList.add('owner-mode');
  const bar = document.createElement('div');
  bar.id = 'owner-toolbar';
  bar.innerHTML = `
        <button type="button" id="ot-edit" class="ot-btn">Edit page</button>
    <button type="button" id="ot-add" class="ot-btn">+ Photos</button>
    <button type="button" id="ot-enq" class="ot-btn">Enquiries</button>
    <button type="button" id="ot-save" class="ot-btn ot-primary" disabled>Save changes</button>
    <button type="button" id="ot-out" class="ot-btn ot-ghost">Sign out</button>`;
  document.body.appendChild(bar);

  $('#ot-edit').onclick = () => setEditing(!editing);
  $('#ot-add').onclick = choosePhotoPlace;
  $('#ot-enq').onclick = showEnquiries;
  $('#ot-save').onclick = saveAll;
  $('#ot-out').onclick = async () => {
    if (pendingCount() && !confirmDiscard()) return;
    sessionStorage.removeItem('qfbWelcomed'); await fb.signOut(fb.auth); location.reload();
  };
  const mbOut = $('#mb-logout');
  if (mbOut) { mbOut.hidden = false; mbOut.onclick = e => { e.preventDefault(); $('#ot-out').click(); }; }
  $$('[data-owner-signin]').forEach(b => b.innerHTML = '<svg class="ic"><use href="#i-user"/></svg>Signed in');
}
function confirmDiscard() { return window.confirm('You have unsaved changes. Leave without saving?'); }

// Text edits
const isMultiline = el => el.tagName === 'P';
document.addEventListener('input', e => {
  const el = e.target.closest?.('[data-edit]');
  if (!el || !editing) return;
  // Paragraphs keep line breaks (one place/item per line); titles and tags stay single-line.
  const val = (isMultiline(el) ? el.innerText : el.textContent).replace(/\u00a0/g, ' ').replace(/[ \t]*\n\s*/g, '\n').trim();
  pending.texts[el.dataset.edit] = el.classList.contains('num') ? val.replace(/[^\d.]/g, '') : val;
  if (!val) el.textContent = '';
  updateEmpty();
  if (el.tagName === 'H2') updateSectionLabels();
  if (el.closest('.custom-section, .tariff-grid')) updateTariffs();
  refreshToolbar();
});
document.addEventListener('keydown', e => {
  const el = editing && e.key === 'Enter' && e.target.closest?.('[data-edit]');
  if (!el) return;
  e.preventDefault();
  if (isMultiline(el)) document.execCommand('insertLineBreak');   // new line inside the paragraph
  // single-line fields (titles, tags): Enter does nothing, so typing continues in the same box
});
document.addEventListener('paste', e => {
  const el = e.target.closest?.('[data-edit]');
  if (!el || !editing) return;
  e.preventDefault();
  document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain'));
});

// Clicks in edit mode: replace photo / delete gallery photo / block navigation
document.addEventListener('click', async e => {
  if (!editing) return;
  const add = e.target.closest('.add-btn');
  if (add) { e.preventDefault(); e.stopPropagation(); addExtra(add.dataset.addSlot); return; }
  const del = e.target.closest('.g-del');
  if (del) {
    e.preventDefault(); e.stopPropagation();
    const b = del.closest('button');
    const roomKey = b.closest('.rf-media') && $('[data-edit-img]', b)?.dataset.editImg;
    if (b.dataset.gid) { pending.delDocs.add(b.dataset.gid); delete pending.moves[b.dataset.gid]; }
    else if (b.dataset.tmp) pending.adds = pending.adds.filter(a => a.tmp !== b.dataset.tmp);
    else if (roomKey) { pending.delRooms.add(roomKey); delete pending.images[roomKey]; }
    else pending.delStatic.add(b.dataset.full);
    b.remove(); updateFoodPhotos(); updateRoomMedia(); refreshToolbar(); toast('Photo removed. Press Save to confirm.');
    return;
  }
  const mv = e.target.closest('.g-move');
  if (mv) {
    e.preventDefault(); e.stopPropagation();
    const b = mv.closest('button');
    const to = mv.dataset.to;
    if ((b.dataset.album || '') === to) delete pending.moves[b.dataset.gid];
    else pending.moves[b.dataset.gid] = to;
    mv.remove();
    albumGrid(to).appendChild(b);
    addDeleteBadges(); updateFoodPhotos(); refreshToolbar();
    toast(to === 'food' ? 'Moved to From Our Kitchen. Press Save to confirm.' : 'Moved to Gallery. Press Save to confirm.');
    return;
  }
  if (e.target.closest('#menu-pages button')) { e.preventDefault(); e.stopPropagation(); replaceMenuPdf(); return; }
  const img = e.target.closest('[data-edit-img]');
  if (img) {
    e.preventDefault(); e.stopPropagation();
    const [file] = await pickFiles(false);
    if (!file) return;
    toast('Preparing photo...');
    const full = await makeFull(file);
    const thumb = img.dataset.editImg === 'hero' ? null : await makeThumb(file);
    pending.images[img.dataset.editImg] = { full, thumb: thumb || full };
    setImage(img.dataset.editImg, full, thumb || full);
    refreshToolbar(); toast('Photo replaced. Press Save to publish.');
    return;
  }
  if (e.target.closest('a[href], [data-edit]')) e.preventDefault();
}, true);

// album: undefined for the main Gallery, 'food' for the food photos under Restaurant
async function addGalleryPhotos(album) {
  const files = await pickFiles(true);
  if (!files.length) return;
  toast(`Preparing ${files.length} photo(s)...`);
  const food = album === 'food', room = album === 'room', resto = album === 'resto';
  const grid = albumGrid(album);
  const alt = food ? 'QFB Hotel restaurant dish' : room ? 'QFB Hotel room' : resto ? 'QFB Hotel restaurant' : 'QFB Hotel photo';
  for (const f of files) {
    const [full, thumb] = await Promise.all([makeFull(f), makeThumb(f)]);
    const tmp = 't' + Date.now() + Math.random().toString(36).slice(2, 6);
    pending.adds.push({ tmp, full, thumb, album, alt });
    grid.appendChild(galleryButton(full, thumb, alt, { tmp }));
  }
  if (!editing) setEditing(true); else addDeleteBadges();
  updateFoodPhotos();
  refreshToolbar();
  (food || room || resto ? grid : $('#gallery')).scrollIntoView({ behavior: 'smooth', block: food || room || resto ? 'center' : 'start' });
  toast(food ? 'Food photos added. Press Save to publish.' : resto ? 'Restaurant photos added. Press Save to publish.' : room ? 'Room photos added. Press Save to publish.' : 'Photos added to the gallery. Press Save to publish.');
}
function albumGrid(album) {
  return (album === 'food' && $('#food-grid')) || (album === 'room' && $('#room-grid')) || (album === 'resto' && $('#resto-grid')) || $('#gallery-grid');
}

// Toolbar "+ Photos": ask where the photos should go
function choosePhotoPlace() {
  modal('Add photos to...', '<p>Where should the new photos appear?</p>', [
    { label: 'Gallery', onClick: () => addGalleryPhotos() },
    { label: 'From Our Kitchen (food)', onClick: () => addGalleryPhotos('food') },
    { label: 'Our Rooms', onClick: () => addGalleryPhotos('room') },
    { label: 'Restaurant', onClick: () => addGalleryPhotos('resto') },
    { label: 'Cancel', secondary: true }
  ]);
}

// Room photos gallery above Standard Room: hidden from visitors while empty; "+ Add room photos" while editing
function updateRoomAdd() {
  const box = $('#room-photos');
  if (!box) return;
  const has = !!$('#room-grid button[data-full]');
  box.hidden = !editing && !has;
  box.classList.toggle('is-empty-rooms', !has);
  $$('.room-add', box).forEach(b => b.remove());
  if (!editing) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'food-add room-add';
  b.textContent = has ? '+ Add more room photos' : '+ Add room photos';
  b.onclick = e => { e.preventDefault(); e.stopPropagation(); addGalleryPhotos('room'); };
  box.appendChild(b);
}

// Restaurant photos at the top of the Restaurant section: same behaviour as the room photos
function updateRestoAdd() {
  const box = $('#resto-photos');
  if (!box) return;
  const has = !!$('#resto-grid button[data-full]');
  box.hidden = !editing && !has;
  box.classList.toggle('is-empty-rooms', !has);
  $$('.resto-add', box).forEach(b => b.remove());
  if (!editing) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'food-add room-add resto-add';
  b.textContent = has ? '+ Add more restaurant photos' : '+ Add restaurant photos';
  b.onclick = e => { e.preventDefault(); e.stopPropagation(); addGalleryPhotos('resto'); };
  box.appendChild(b);
}

// Food photos block: hidden from visitors until it has photos; always shown while editing.
function updateFoodPhotos() {
  const box = $('#food-photos');
  if (!box) return;
  const has = !!$('#food-grid button[data-full]');
  box.hidden = false;
  box.classList.toggle('is-empty-food', !has);
  $$('.food-add', box).forEach(b => b.remove());
  updateRoomAdd();
  updateRestoAdd();
  if (!editing) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'food-add';
  b.textContent = has ? '+ Add more food photos' : '+ Add food photos';
  b.onclick = e => { e.preventDefault(); e.stopPropagation(); addGalleryPhotos('food'); };
  box.appendChild(b);
}

async function saveAll() {
  const { db, doc, setDoc, addDoc, deleteDoc, collection, serverTimestamp } = fb;
  const btn = $('#ot-save');
  btn.disabled = true; btn.textContent = 'Saving...';
  try {
    const allTexts = { ...saved.texts, ...pending.texts };
    const keep = extras.filter(x => extraKeys(x).some(k => (allTexts[k] || '').trim()));
    const keepIds = new Set(keep.map(x => x.id));
    const keptSlots = new Set([...Object.keys(SLOT_TYPES), ...keep.filter(x => x.type === 'section').map(x => x.id)]);
    const finalExtras = keep.filter(x => keptSlots.has(x.slot));
    const texts = {};
    Object.entries(allTexts).forEach(([k, v]) => {
      const owner = extras.find(x => extraKeys(x).includes(k));
      if (!owner || finalExtras.includes(owner)) texts[k] = v;
    });
    const hidden = [...new Set([...saved.hiddenGallery, ...pending.delStatic])];
    const hiddenRooms = [...new Set([...saved.hiddenRooms, ...pending.delRooms])];
    await setDoc(doc(db, 'site', 'content'), { texts, hiddenGallery: hidden, hiddenRooms, extras: finalExtras, updatedAt: serverTimestamp() });
    for (const [key, v] of Object.entries(pending.images)) {
      await setDoc(doc(db, 'images', key), { full: v.full, thumb: v.thumb, updatedAt: serverTimestamp() });
    }
    let order = Date.now();
    for (const a of pending.adds) {
      const ref = await addDoc(collection(db, 'gallery'), { full: a.full, thumb: a.thumb, alt: a.alt || 'QFB Hotel photo', ...(a.album ? { album: a.album } : {}), order: order++, createdAt: serverTimestamp() });
      $$(`button[data-tmp="${a.tmp}"]`).forEach(b => { delete b.dataset.tmp; b.dataset.gid = ref.id; b.dataset.album = a.album || ''; });
    }
    for (const id of pending.delDocs) await deleteDoc(doc(db, 'gallery', id));
    for (const [id, album] of Object.entries(pending.moves)) {
      await setDoc(doc(db, 'gallery', id), { album }, { merge: true });
      $$(`button[data-gid="${id}"]`).forEach(b => b.dataset.album = album);
    }
    if (pending.menu) {
      const m = pending.menu;
      const chunks = [];
      for (let i = 0; i < m.pdfData.length; i += MENU_CHUNK) chunks.push(m.pdfData.slice(i, i + MENU_CHUNK));
      for (const [i, c] of chunks.entries()) await setDoc(doc(db, 'menu', 'pdf_' + i), { data: c });
      for (const [i, p] of m.pages.entries()) {
        await setDoc(doc(db, 'menu', 'thumb_' + (i + 1)), { data: p.thumb, w: p.w, h: p.h });
        await setDoc(doc(db, 'menu', 'page_' + (i + 1)), { data: p.full });
      }
      // meta last, so visitors never see a half-saved menu
      await setDoc(doc(db, 'menu', 'meta'), { pages: m.pages.length, chunks: chunks.length, name: m.name, updatedAt: serverTimestamp() });
    }

    saved = { texts, hiddenGallery: hidden, hiddenRooms, extras: finalExtras };
    extras = finalExtras.map(x => ({ ...x }));
    Object.assign(pending, { texts: {}, images: {}, adds: [], delStatic: new Set(), delDocs: new Set(), delRooms: new Set(), moves: {}, extras: false, menu: null });
    setEditing(false);
    renderExtras();
    Object.entries(texts).forEach(([k, v]) => $$(`[data-edit="${k}"]`).forEach(el => el.textContent = String(v).replace(/[ \t]*\n\s*/g, '\n')));
    updateEmpty();
    updateTariffs();
    modal('Changes saved ✅',
      '<p>Your changes have been saved and will take effect for visitors shortly.</p><p><strong>Please refresh the page after a minute</strong> to see the updated website.</p>',
      [{ label: 'Refresh now', onClick: () => location.reload() }, { label: 'Close', secondary: true }]);
  } catch (err) {
    console.error(err);
    modal('Could not save', `<p>${err.code === 'permission-denied' ? 'Saving was refused. In Firebase: Firestore Database > Rules, make sure the owner rules are published.' : 'Something went wrong while saving. Please check your internet connection and try again.'}</p><p class="om-small">${esc(err.code || err.message || err)}</p>`);
  } finally {
    refreshToolbar();
  }
}

window.addEventListener('beforeunload', e => { if (pendingCount()) { e.preventDefault(); e.returnValue = ''; } });

// ---------- Sign-in: email + password, typed every time ----------
const signInMsg = code => ({
  'auth/invalid-credential': 'Email or password is not right.',
  'auth/wrong-password': 'Email or password is not right.',
  'auth/user-not-found': 'Email or password is not right.',
  'auth/invalid-email': 'Please type a valid email.',
  'auth/too-many-requests': 'Too many tries. Please wait a few minutes, or use "Forgot or set password".',
  'auth/operation-not-allowed': 'Password sign-in is not switched on yet. In Firebase: Authentication > Sign-in method > Email/Password > Enable.',
  'auth/network-request-failed': 'No internet connection. Please try again.'
}[code] || 'Sign-in failed. Please try again.');

async function signIn() {
  if (!FIREBASE_CONFIG) {
    modal('Sign in', '<p>Sign-in will be available soon.</p>');
    return;
  }
  if (fb?.auth.currentUser && $('#owner-toolbar')) { $('#owner-toolbar').scrollIntoView(); return; }
  if (!fb) await loadFirebase();
  modal('Owner sign-in', `<form id="si-form" class="si-form" novalidate>
      <label>Email<input type="email" id="si-email" autocomplete="username" inputmode="email" required></label>
      <label>Password<input type="password" id="si-pass" autocomplete="current-password" required></label>
      <p class="si-err" id="si-err" role="alert"></p>
      <button type="button" class="si-forgot" id="si-forgot">Forgot or set password</button>
      <button type="submit" hidden></button>
    </form>`, [
    { label: 'Sign in', keepOpen: true, onClick: () => doSignIn() },
    { label: 'Cancel', secondary: true }
  ]);
  const err = $('#si-err');
  $('#si-form').onsubmit = e => { e.preventDefault(); doSignIn(); };
  $('#si-forgot').onclick = async () => {
    const email = $('#si-email').value.trim().toLowerCase();
    if (!email) { err.textContent = 'Type the owner email first, then tap "Forgot or set password".'; $('#si-email').focus(); return; }
    err.textContent = 'Sending...';
    try {
      if (email === OWNER_EMAIL) await fb.sendPasswordResetEmail(fb.auth, email);
      err.textContent = 'If this is the owner email, a link to set a new password has been sent to it. Check the inbox (and Spam).';
    } catch (e) { err.textContent = signInMsg(e.code); }
  };
  setTimeout(() => $('#si-email')?.focus(), 50);
}
let signingIn = false;
async function doSignIn() {
  const email = $('#si-email').value.trim().toLowerCase(), pass = $('#si-pass').value, err = $('#si-err');
  if (!email || !pass) { err.textContent = 'Please type the email and password.'; return; }
  if (signingIn) return;
  signingIn = true; err.textContent = 'Signing in...';
  try {
    await fb.signInWithEmailAndPassword(fb.auth, email, pass);
    $('#owner-modal')?.classList.remove('open');
  } catch (e) { err.textContent = signInMsg(e.code); $('#si-pass').value = ''; $('#si-pass').focus(); }
  finally { signingIn = false; }
}

// Signed out automatically after 30 minutes without a tap or key (unless there are unsaved changes)
const IDLE_MS = 30 * 60 * 1000;
let lastActive = Date.now();
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
setInterval(async () => {
  if (!fb?.auth.currentUser || Date.now() - lastActive < IDLE_MS || pendingCount()) return;
  sessionStorage.removeItem('qfbWelcomed'); await fb.signOut(fb.auth); location.reload();
}, 60 * 1000);

$$('[data-owner-signin]').forEach(b => b.addEventListener('click', e => {
  e.preventDefault();
  document.getElementById('nav-links')?.classList.remove('open');
  signIn();
}));

// ---------- Start ----------
(async () => {
  if (!FIREBASE_CONFIG) return;
  try {
    await loadFirebase();
    await loadContent();
  } catch (err) { console.warn('Content load failed', err); }
  document.documentElement.classList.remove('content-loading', 'rooms-loading');
  fb.onAuthStateChanged(fb.auth, async user => {
    if (!user) return;
    // Only a password sign-in counts: an older remembered Google sign-in is signed out.
    const how = (await user.getIdTokenResult().catch(() => null))?.signInProvider;
    if (how !== 'password') { await fb.signOut(fb.auth); return; }
    if (user.email?.toLowerCase() !== OWNER_EMAIL || !user.emailVerified) {
      await fb.signOut(fb.auth);
      modal('Access denied', '<p>This account is not allowed to edit this website.</p>');
      return;
    }
    if (!$('#owner-toolbar')) { buildToolbar(user); welcomeOwner(); }
  });
})();
