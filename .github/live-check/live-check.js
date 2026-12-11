// Live check of the REAL website (https://qfbhotel.com) and the REAL Firebase, on a phone and a computer.
// Runs on GitHub after every publish (see .github/workflows/live-check.yml). Free, no extra accounts.
//
// For each device it: opens the site (fresh, not from cache), checks it serves the newest files,
// fills in the enquiry form, taps the WhatsApp number (WhatsApp itself is not opened), confirms that
// Firebase stored the enquiry copy, and then deletes that test copy again.
// On a computer it also checks that tapping the email shows the Gmail / Outlook / mail-app choice.
const { chromium, devices } = require('playwright');
const fs = require('fs');

const SITE = process.env.SITE || 'https://qfbhotel.com/';
const KEY = 'AIzaSyCmQzqaoFYAJ7i2rsstCExFQWU3SDzSuvQ';   // public web key, same as in the website files
const expectedHtml = fs.readFileSync(process.env.INDEX || 'index.html', 'utf8');
const expectVer = f => (expectedHtml.match(new RegExp(f.replace('.', '\\.') + '\\?v=(\\d+)')) || [])[1];

let pass = 0, fail = 0, warn = 0;
const ok = (name, cond, extra) => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? `  [${extra}]` : '')); };
const note = (name, extra) => { warn++; console.log('WARN ' + name + (extra ? `  [${extra}]` : '')); };

(async () => {
  const b = await chromium.launch();
  for (const [dev, opts] of [['Android phone', devices['Pixel 7']], ['iPhone', devices['iPhone 13']], ['computer', { viewport: { width: 1440, height: 900 } }]]) {
    console.log(`--- ${dev}`);
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    const commits = [];
    p.on('response', async r => {
      if (/documents:commit/.test(r.url())) commits.push({ status: r.status(), req: r.request().postData() || '', body: await r.text().catch(() => '') });
    });
    await p.route(/wa\.me|api\.whatsapp|mail\.google|outlook\.live/, r => r.abort());   // never open WhatsApp / mail
    const stamp = Date.now();
    // 1. The site serves the newest files (not an old copy). Publishing can take a few minutes, so retry.
    let live = '';
    for (let t = 0; t < 8; t++) {
      await p.goto(`${SITE}?livecheck=${stamp}-${t}`, { waitUntil: 'load', timeout: 60000 });
      await p.waitForTimeout(2500);
      live = await p.content();
      if (['script.js', 'owner.js', 'styles.css'].every(f => live.includes(`${f}?v=${expectVer(f)}`))) break;
      console.log('INFO newest files not live yet, waiting 30 s');
      await p.waitForTimeout(30000);
    }
    for (const f of ['script.js', 'owner.js', 'styles.css']) {
      const want = expectVer(f), got = (live.match(new RegExp(f.replace('.', '\\.') + '\\?v=(\\d+)')) || [])[1];
      ok(`Newest ${f} is live`, want && got === want, `live ${got} / expected ${want}`);
    }

    // 2. Fill in the form like a guest and tap the WhatsApp number
    const name = `Live check ${stamp}`;
    await p.evaluate(() => document.getElementById('enquiry').scrollIntoView());
    await p.fill('#enquiry-form input[name=name]', name);
    await p.fill('#phone', '9000000000');
    await p.fill('#enquiry-form input[name=email]', 'livecheck@example.com');
    await p.fill('#enq-message', 'Automatic live check after publishing. It deletes itself.');
    await p.evaluate(() => { window.open = () => null; const a = document.querySelector('#enq-send a.egc-num'); a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click(); });
    for (let i = 0; i < 20 && !commits.length; i++) await p.waitForTimeout(500);
    const c = commits.find(x => x.req.includes(name));
    ok('Tapping WhatsApp sends the enquiry copy to Firebase', !!c, c ? '' : 'no request seen');
    ok('Firebase stored it (rules accepted it)', c && c.status === 200, c ? `${c.status} ${c.body.replace(/\s+/g, ' ').slice(0, 120)}` : '');

    // 3. Clean up the test copy
    const docName = c && (c.req.match(/"name":"(projects\/[^"]+\/enquiries\/[^"]+)"/) || [])[1];
    if (docName && c.status === 200) {
      const del = await fetch(`https://firestore.googleapis.com/v1/${docName}?key=${KEY}`, { method: 'DELETE' });
      if (del.ok) console.log('INFO test copy deleted');
      else note('Could not delete the test copy (add the "Live check" delete line to the Firestore rules, or delete it by hand)', `${del.status}`);
    }

    // 4. On a computer, the email shows the choice box; on phones the mail app opens directly
    await p.evaluate(() => { const a = document.querySelector('#enq-send a.egc-mail'); a.addEventListener('click', e => { window._mailNav = a.href; e.preventDefault(); }, { once: true }); a.click(); });
    await p.waitForTimeout(400);
    const picked = await p.evaluate(() => !!document.querySelector('#mail-pick.open'));
    if (dev === 'computer') ok('Computer: email opens the Gmail / Outlook / mail app choice', picked && /mail\.google\.com/.test(await p.getAttribute('#mp-gmail', 'href')));
    else ok(`${dev}: email opens the mail app with the details`, !picked && /^mailto:qfbhotel@gmail\.com\?subject=Booking/.test(await p.evaluate(() => window._mailNav || '')));

    ok('No page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed, ${warn} warnings`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
