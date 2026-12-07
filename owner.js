// =====================================================================
// QFB Hotel - owner sign-in and on-page editing
// ---------------------------------------------------------------------
// Visitors: loads any text/photo changes the owner has saved (Firestore).
// Owner (qfbhotel@gmail.com only): sign in with Google, edit text in place,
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
let saved = { texts: {}, hiddenGallery: [], extras: [] };
let extras = [];        // working list of added text blocks
let editing = false;
const pending = { texts: {}, images: {}, adds: [], delStatic: new Set(), delDocs: new Set(), extras: false };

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
    el.onclick = () => { m.classList.remove('open'); b.onClick && b.onClick(); };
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
    l.textContent = 'Editing: ' + name;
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

// ---------- Room tariffs: read from the owner's "Tariffs" section ----------
// Each line in that section that names Single / Double / Triple is used, e.g.
// "Single Occupancy ₹2250 + 5% GST"  ->  shows "₹2250 + 5% GST" under Single.
function readTariffs() {
  const sec = $$('.custom-section').find(s => /tariff/i.test($('h2', s)?.textContent || ''));
  const out = {};
  if (!sec) return out;
  const lines = $$('p[data-edit]', sec).flatMap(p => (p.innerText || p.textContent).split('\n')).map(l => l.trim()).filter(Boolean);
  ['single', 'double', 'triple'].forEach(kind => {
    const line = lines.find(l => new RegExp('\\b' + kind, 'i').test(l));
    if (!line) return;
    const m = line.match(/(₹|rs\.?|inr)\s*\d[\d,]*.*$/i) || line.match(/\d[\d,]{2,}.*$/);
    if (m) out[kind] = m[0].trim().replace(/^rs\.?\s*/i, '₹').replace(/^inr\s*/i, '₹');
  });
  return out;
}

function updateTariffs() {
  const t = readTariffs();
  $$('.occ').forEach(label => {
    const input = $('input', label);
    const kind = input.value.split(' ')[0].toLowerCase();
    let tag = $('.occ-price', label);
    if (!t[kind]) { tag?.remove(); return; }
    if (!tag) { tag = document.createElement('em'); tag.className = 'occ-price'; $('span', label).appendChild(tag); }
    tag.textContent = (t[kind].match(/₹\s*\d[\d,]*/) || [t[kind]])[0].replace(/\s+/g, '');
  });
  const picked = $('input[name="occ-pick"]:checked');
  const kind = picked ? picked.value.split(' ')[0].toLowerCase() : '';
  let line = $('#occ-tariff');
  if (!line) {
    line = document.createElement('p');
    line.id = 'occ-tariff';
    $('.occ-group')?.after(line);
  }
  line.textContent = t[kind] ? `Tariff: ${t[kind]}` : '';
  line.hidden = !t[kind];
}
document.addEventListener('change', e => { if (e.target.name === 'occ-pick') updateTariffs(); });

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
  const [contentSnap, imgSnap, galSnap] = await Promise.all([
    getDoc(doc(db, 'site', 'content')),
    getDocs(collection(db, 'images')),
    getDocs(query(collection(db, 'gallery'), orderBy('order')))
  ]);
  if (contentSnap.exists()) {
    const d = contentSnap.data();
    saved.texts = d.texts || {};
    saved.hiddenGallery = d.hiddenGallery || [];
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
  galSnap.forEach(s => { const d = s.data(); grid.appendChild(galleryButton(d.full, d.thumb, d.alt, { gid: s.id })); });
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

function pickFiles(multiple) {
  return new Promise(res => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = multiple;
    inp.onchange = () => res([...inp.files]);
    inp.click();
  });
}

// ---------- Owner mode ----------
function pendingCount() {
  return Object.keys(pending.texts).length + Object.keys(pending.images).length +
    pending.adds.length + pending.delStatic.size + pending.delDocs.size + (pending.extras ? 1 : 0);
}
function refreshToolbar() {
  const n = pendingCount();
  const save = $('#ot-save');
  if (save) { save.disabled = n === 0; save.textContent = n ? `Save changes (${n})` : 'Save changes'; }
  const ed = $('#ot-edit');
  if (ed) { ed.classList.toggle('on', editing); ed.textContent = editing ? 'Done editing' : 'Edit page'; }
}

function addDeleteBadges() {
  $$('#gallery-grid button[data-full]').forEach(b => {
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
  if (on) addDeleteBadges(); else $$('.g-del').forEach(x => x.remove());
  addButtons(on);
  updateEmpty();
  updateSectionLabels();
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
    <button type="button" id="ot-save" class="ot-btn ot-primary" disabled>Save changes</button>
    <button type="button" id="ot-out" class="ot-btn ot-ghost">Sign out</button>`;
  document.body.appendChild(bar);

  $('#ot-edit').onclick = () => setEditing(!editing);
  $('#ot-add').onclick = addGalleryPhotos;
  $('#ot-save').onclick = saveAll;
  $('#ot-out').onclick = async () => {
    if (pendingCount() && !confirmDiscard()) return;
    await fb.signOut(fb.auth); location.reload();
  };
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
  pending.texts[el.dataset.edit] = val;
  if (!val) el.textContent = '';
  updateEmpty();
  if (el.tagName === 'H2') updateSectionLabels();
  if (el.closest('.custom-section')) updateTariffs();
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
    if (b.dataset.gid) pending.delDocs.add(b.dataset.gid);
    else if (b.dataset.tmp) pending.adds = pending.adds.filter(a => a.tmp !== b.dataset.tmp);
    else pending.delStatic.add(b.dataset.full);
    b.remove(); refreshToolbar(); toast('Photo removed. Press Save to confirm.');
    return;
  }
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

async function addGalleryPhotos() {
  const files = await pickFiles(true);
  if (!files.length) return;
  toast(`Preparing ${files.length} photo(s)...`);
  const grid = $('#gallery-grid');
  for (const f of files) {
    const [full, thumb] = await Promise.all([makeFull(f), makeThumb(f)]);
    const tmp = 't' + Date.now() + Math.random().toString(36).slice(2, 6);
    pending.adds.push({ tmp, full, thumb });
    grid.appendChild(galleryButton(full, thumb, 'QFB Hotel photo', { tmp }));
  }
  if (!editing) setEditing(true); else addDeleteBadges();
  refreshToolbar();
  $('#gallery').scrollIntoView({ behavior: 'smooth' });
  toast('Photos added to the gallery. Press Save to publish.');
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
    await setDoc(doc(db, 'site', 'content'), { texts, hiddenGallery: hidden, extras: finalExtras, updatedAt: serverTimestamp() });
    for (const [key, v] of Object.entries(pending.images)) {
      await setDoc(doc(db, 'images', key), { full: v.full, thumb: v.thumb, updatedAt: serverTimestamp() });
    }
    let order = Date.now();
    for (const a of pending.adds) {
      const ref = await addDoc(collection(db, 'gallery'), { full: a.full, thumb: a.thumb, alt: 'QFB Hotel photo', order: order++, createdAt: serverTimestamp() });
      $$(`button[data-tmp="${a.tmp}"]`).forEach(b => { delete b.dataset.tmp; b.dataset.gid = ref.id; });
    }
    for (const id of pending.delDocs) await deleteDoc(doc(db, 'gallery', id));

    saved = { texts, hiddenGallery: hidden, extras: finalExtras };
    extras = finalExtras.map(x => ({ ...x }));
    Object.assign(pending, { texts: {}, images: {}, adds: [], delStatic: new Set(), delDocs: new Set(), extras: false });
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

// ---------- Sign-in ----------
async function signIn() {
  if (!FIREBASE_CONFIG) {
    modal('Sign in', '<p>Sign-in will be available soon.</p>');
    return;
  }
  if (fb?.auth.currentUser) { $('#owner-toolbar')?.scrollIntoView(); return; }
  // Open Google's own account chooser straight away (no extra pop-up, no pre-filled account).
  try {
    if (!fb) await loadFirebase();
    const provider = new fb.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await fb.signInWithPopup(fb.auth, provider);
  } catch (err) {
    if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
      modal('Sign-in failed', `<p>${err.code === 'auth/unauthorized-domain' ? 'This website address is not yet allowed. In Firebase: Authentication > Settings > Authorized domains, add kotrenatraj.github.io.' : err.code === 'auth/operation-not-allowed' ? 'Google sign-in is not switched on. In Firebase: Authentication > Sign-in method > Google > Enable.' : 'Please allow pop-ups for this site and try again.'}</p><p class="om-small">${esc(err.code || err.message)}</p>`);
    }
  }
}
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
  fb.onAuthStateChanged(fb.auth, async user => {
    if (!user) return;
    if (user.email?.toLowerCase() !== OWNER_EMAIL || !user.emailVerified) {
      await fb.signOut(fb.auth);
      modal('Access denied', '<p>This account is not allowed to edit this website.</p>');
      return;
    }
    if (!$('#owner-toolbar')) { buildToolbar(user); toast('Welcome! Tap "Edit page" to make changes.'); }
  });
})();
