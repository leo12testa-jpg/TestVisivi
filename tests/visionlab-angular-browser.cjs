// M6-DELIVERY-003: VMT-AD01 section in the real atleta.html with synthetic Auth + Firestore emulators and the
// candidate rules. Desktop, tablet and smartphone; granular M6 marker hides only the angular section.
// Requires: static server (TEST_URL), Firestore emulator (TV_FIRESTORE_PORT) and Auth emulator (TV_AUTH_PORT).
// No cloud traffic: every non-loopback request is aborted and reported.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const base = process.env.TEST_URL || 'http://127.0.0.1:8766';
const fsPort = Number(process.env.TV_FIRESTORE_PORT), authPort = Number(process.env.TV_AUTH_PORT);
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base) || !fsPort || !authPort) throw new Error('Loopback server and emulators required');
const project = 'demo-testvisivi-ui', email = 'synthetic-owner@example.test', password = 'synthetic-password';
const out = path.join(__dirname, '..', 'reports', 'visionlab-angular-browser');
fs.mkdirSync(out, { recursive: true });

const value = (v) => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } :
  typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) :
  typeof v === 'string' ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(value) } } :
  { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)])) } };
const fsUrl = (p) => `http://127.0.0.1:${fsPort}/v1/projects/${project}/databases/(default)/documents/${p}`;
async function put(p, data) {
  const r = await fetch(fsUrl(p), { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: value(data).mapValue.fields }) });
  if (!r.ok) throw new Error('seed failed ' + p + ' ' + r.status);
}
async function del(p) { await fetch(fsUrl(p), { method: 'DELETE', headers: { Authorization: 'Bearer owner' } }); }

const phase = (total, valid, v, cursor) => ({ total, valid, invalid: total - valid, medianHandErrorDeg: v, medianInitialErrorDeg: v, medianAbsoluteCursorErrorDeg: cursor, medianMovementMs: 312.5 });
const metrics = { schema: 'vl.visuomotor-angular.v1', physicalTimingVerified: false, comparisonAllowed: false, scoredTrials: 128, validTrials: 126, invalidTrials: 2,
  phases: { baseline: phase(24, 24, 0.25, 1.5), adaptation: phase(80, 78, -10.123456, 19.75), aftereffect: phase(24, 24, -4.5, null) } };
const device = { schema: 'nv.device.v2', profileId: 'station-a', revision: 1, category: 'pc', input: 'mouse', diagonalInches: 15.6, screenWidthCssPx: 1536, screenHeightCssPx: 960,
  viewportWidthPx: 1536, viewportHeightPx: 960, pixelRatio: 1.25, zoom: 1, distanceCm: 60, orientation: 'landscape', cardCssPxPerMm: 3.78, timingCheck: 'unverified' };
const athlete = 'nv_' + 'a'.repeat(64);
const sid = (i) => 'vl_19_cliente-sintetico-a_' + String(i).repeat(32);
const angular = (i) => ({ schema: 'nv.angular-sync-event.v1', sourceOwnerId: 'owner', sourceAthleteId: 'cliente-sintetico-a', atletaId: athlete, kind: 'angular_session', aggregateId: sid(i), revision: 1,
  occurredAt: `2026-12-0${i}T10:00:00.000Z`, payload: { state: 'completed', reasonCode: null, device, result: { schema: 'nv.angular-result.v1', source: 'neurovision', sessionId: sid(i), exerciseId: 'VMT-AD01',
    slotId: 'visuomotor', mode: 'test', validation: 'experimental', protocolVersion: 'vmt-ad01-synthetic', protocolHash: 'b'.repeat(64), completedAt: `2026-12-0${i}T10:00:00.000Z`, metrics } } });

(async () => {
  const rules = fs.readFileSync(path.join(__dirname, '..', 'security', 'firestore.neurovision-candidate.rules'), 'utf8');
  let r = await fetch(`http://127.0.0.1:${fsPort}/emulator/v1/projects/${project}:securityRules`, { method: 'PUT', body: JSON.stringify({ rules: { files: [{ content: rules }] } }) });
  assert.ok(r.ok, 'candidate rules not loaded');
  r = await fetch(`http://127.0.0.1:${authPort}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
  const uid = (await r.json()).localId;
  assert.ok(uid, 'synthetic account not created');
  const root = `users/${uid}`;
  await put(`${root}/atleti/${athlete}`, { nome: 'Atleta', cognome: 'Sintetico', dataNascita: '2000-01-01', note: '' });
  for (const i of [1, 2]) await put(`${root}/visionlabAngularCurrent/nv_5_owner_angular_session_${sid(i)}`, angular(i));
  await put(`${root}/visionlabAngularCurrent/nv_5_owner_angular_session_broken`, { ...angular(3), atletaId: athlete, payload: { state: 'completed' } });

  const config = `firebase.initializeApp({apiKey:'demo-key',authDomain:'${project}.firebaseapp.com',projectId:'${project}'});
firebase.auth().useEmulator('http://127.0.0.1:${authPort}',{disableWarnings:true});
firebase.firestore().useEmulator('127.0.0.1',${fsPort});`;
  const browser = await chromium.launch();
  const results = [];
  const viewports = [['desktop', { width: 1440, height: 900 }, false], ['tablet', { width: 820, height: 1180 }, true], ['smartphone', { width: 390, height: 844 }, true]];
  for (const [name, viewport, mobile] of viewports) {
    const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
    const page = await context.newPage();
    const external = [], errors = [];
    await page.route('**/*', (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') { external.push(u.origin); return route.abort(); }
      if (u.pathname.endsWith('/js/firebase-config.js')) return route.fulfill({ contentType: 'text/javascript', body: config });
      return route.continue();
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => { window.TESTVISIVI_VISIONLAB_ANGULAR = true; });
    await page.goto(base + '/login.html');
    await page.evaluate(([e, p]) => firebase.auth().signInWithEmailAndPassword(e, p), [email, password]);
    await page.goto(`${base}/atleta.html?id=${athlete}`);
    const section = page.locator('section', { has: page.locator('h2', { hasText: 'VMT-AD01' }) });
    await section.locator('table').first().waitFor({ timeout: 15000 });
    const state = await section.evaluate((s) => ({
      status: s.querySelector('[role=status]').textContent,
      note: s.querySelector('p.meta').textContent,
      tables: s.querySelectorAll('table').length,
      heads: [...s.querySelectorAll('table')[0].querySelectorAll('tr')].map((tr) => tr.firstChild.textContent),
      nullCell: [...s.querySelectorAll('td')].filter((td) => td.textContent === '—').every((td) => !td.hasAttribute('title')) ? 'no-title' : 'titled',
      precise: [...s.querySelectorAll('td')].find((td) => td.title === '-10.123456')?.textContent,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      sectionOverflow: s.scrollWidth - s.clientWidth,
      // Every table is either fully visible or inside a horizontally scrollable wrapper that reaches its last column.
      clipped: [...s.querySelectorAll('table')].filter((t) => {
        const w = t.parentElement, fits = t.getBoundingClientRect().right <= document.documentElement.clientWidth + 0.5;
        const scrollable = getComputedStyle(w).overflowX === 'auto' && w.scrollWidth >= t.scrollWidth && w.getBoundingClientRect().right <= document.documentElement.clientWidth + 0.5;
        return !fits && !scrollable;
      }).length,
      columns: s.querySelectorAll('table')[0].querySelectorAll('tr')[0].children.length,
      text: [...s.querySelectorAll('table, [role=status]')].map((n) => n.textContent).join(' '),
    }));
    await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true });
    assert.equal(state.tables, 2, name + ': two sessions');
    assert.deepEqual(state.heads, ['Fase', 'Baseline', 'Adattamento', 'Post-effetto']);
    assert.match(state.status, /2 sessioni trasferite · 1 elementi non leggibili esclusi/);
    assert.match(state.note, /Sperimentale · non confrontabile/);
    assert.equal(state.nullCell, 'no-title', 'null shown as dash without invented value');
    assert.equal(state.precise, '-10.123456', 'original value preserved, not rounded');
    assert.doesNotMatch(state.text, /Accuratezza|accuracy|%|trend/i);
    assert.ok(state.overflow <= 0, name + ': no horizontal page overflow (' + state.overflow + ')');
    assert.equal(state.clipped, 0, name + ': table clipped');
    assert.equal(state.columns, 7, name + ': all phase columns rendered');
    // Granular M6 withdrawal: marker hides the angular section's data; the page stays usable.
    await put(`${root}/neurovisionAngularRevocations/${athlete}`, { targetAthleteId: athlete, pairs: ['5_owner_cliente-sintetico-a'] });
    await section.getByRole('button', { name: 'Aggiorna risultati' }).click();
    await page.waitForFunction(() => /non disponibile o non autorizzato/.test(document.body.textContent), null, { timeout: 15000 });
    const hidden = await section.locator('table').count();
    await page.screenshot({ path: path.join(out, `${name}-revoked.png`), fullPage: true });
    await del(`${root}/neurovisionAngularRevocations/${athlete}`);
    assert.equal(hidden, 0);
    assert.deepEqual(external, [], name + ': no external requests');
    const unexpected = errors.filter((e) => !/permission|insufficient permissions|Missing or insufficient/i.test(e));
    assert.deepEqual(unexpected, [], name + ': console errors');
    results.push({ name, viewport, overflow: state.overflow, clipped: state.clipped, deniedAfterMarker: hidden === 0 });
    await context.close();
  }
  // Flag off (default): no section, same data.
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.route('**/*', (route) => new URL(route.request().url()).hostname === '127.0.0.1' ? (route.request().url().endsWith('/js/firebase-config.js') ? route.fulfill({ contentType: 'text/javascript', body: config }) : route.continue()) : route.abort());
  await page.goto(base + '/login.html');
  await page.evaluate(([e, p]) => firebase.auth().signInWithEmailAndPassword(e, p), [email, password]);
  await page.goto(`${base}/atleta.html?id=${athlete}`);
  await page.waitForTimeout(2500);
  assert.equal(await page.locator('h2', { hasText: 'VMT-AD01' }).count(), 0, 'flag off hides the section');
  await browser.close();
  console.log(JSON.stringify({ ok: true, results }, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
