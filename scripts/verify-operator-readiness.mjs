/** Browser check using only a disposable loopback fixture and synthetic credentials. */
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const browserPackage = process.env.MCPHUB_BROWSER_TEST_PACKAGE;
const { chromium } = browserPackage
  ? await import(pathToFileURL(resolve(browserPackage)).href)
  : await import('playwright');
const root = resolve(import.meta.dirname, '../frontend/dist');
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};
const fixtureUser = { username: 'fixture', isAdmin: true, permissions: [] };
const limitedUser = { username: 'fixture-limited', isAdmin: false, permissions: [] };
const sample = [
  {
    name: 'fixture-online',
    enabled: true,
    status: 'connected',
    tools: [
      {
        name: 'fixture-private-tool',
        description: 'fixture-only',
        inputSchema: { type: 'object' },
      },
    ],
  },
  { name: 'fixture-oauth', enabled: true, status: 'oauth_required' },
  { name: 'fixture-idle', enabled: true, status: 'disconnected', config: { startOnDemand: true } },
  { name: 'fixture-disabled', enabled: false, status: 'disconnected' },
];
let complete = true;
const json = (res, body, status = 200) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const ok = (res, data) => json(res, { success: true, data });
const fixture = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/config')
      return ok(res, { basePath: '', version: 'fixture', name: 'mcphub' });
    if (pathname === '/public-config')
      return ok(res, { skipAuth: false, allowRegistration: false });
    if (pathname === '/api/better-auth/user') return json(res, { success: false });
    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const login = JSON.parse(Buffer.concat(chunks).toString());
      if (login.username === 'fixture' && login.password === 'fixture-pass') {
        return json(res, { success: true, token: 'fixture-local-test-token', user: fixtureUser });
      }
      if (login.username === 'fixture-limited' && login.password === 'fixture-pass') {
        return json(res, { success: true, token: 'fixture-limited-test-token', user: limitedUser });
      }
      return json(res, { success: false }, 401);
    }
    if (pathname === '/api/auth/user') {
      if (req.headers['x-auth-token'] === 'fixture-limited-test-token')
        return json(res, { success: true, user: limitedUser });
      return req.headers['x-auth-token'] === 'fixture-local-test-token'
        ? json(res, { success: true, user: fixtureUser })
        : json(res, { success: false }, 401);
    }
    if (pathname === '/api/servers') {
      if (req.headers['x-auth-token'] === 'fixture-limited-test-token') return ok(res, [sample[1]]);
      if (req.headers['x-auth-token'] !== 'fixture-local-test-token') {
        return json(res, { success: false }, 401);
      }
      const data = complete ? sample : sample.slice(0, 1);
      return json(res, {
        success: true,
        data,
        pagination: {
          page: 1,
          limit: 5,
          total: sample.length,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
        ...(complete ? { allServers: sample } : {}),
      });
    }
    if (pathname === '/api/groups')
      return req.headers['x-auth-token'] === 'fixture-limited-test-token'
        ? ok(res, [])
        : ok(res, [
            {
              id: 'fixture-group',
              name: 'fixture-visible-group',
              servers: ['fixture-online', 'fixture-oauth', 'fixture-invisible'],
            },
          ]);
    if (pathname === '/api/settings') return ok(res, { systemConfig: {} });
    if (pathname.startsWith('/api/')) return ok(res, []);
    const relative = pathname === '/' || pathname === '/login' ? '/index.html' : pathname;
    const filename = resolve(root, '.' + relative);
    if (!filename.startsWith(root + sep)) {
      res.writeHead(404);
      res.end();
      return;
    }
    const bytes = await readFile(filename);
    const ext = filename.match(/\.[^.]+$/)?.[0];
    res.writeHead(200, { 'Content-Type': mime[ext] ?? 'application/octet-stream' });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + fixture.address().port;
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.MCPHUB_BROWSER_EXECUTABLE || undefined,
    headless: true,
  });
  const context = await browser.newContext({ locale: 'en-US' });
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(origin + '/')) await route.continue();
    else await route.abort();
  });
  const page = await context.newPage();
  await page.goto(origin);
  await page.locator('#username').fill('fixture');
  await page.locator('#password').fill('fixture-pass');
  await page.locator('button[type=submit]').click();
  const card = page.getByRole('region', { name: 'Operator readiness', exact: true });
  const downloadButton = card.getByRole('button', { name: 'Download aggregate report' });
  await downloadButton.waitFor();
  await card.getByText('fixture-online', { exact: true }).waitFor();
  assert.equal(await downloadButton.isEnabled(), true);
  assert.equal(await card.locator('li').count(), 4);
  await card.locator('select').selectOption('oauthRequired');
  assert.deepEqual(await card.locator('li .hub-mono').allTextContents(), ['fixture-oauth']);
  const download = await Promise.all([page.waitForEvent('download'), downloadButton.click()]).then(
    (x) => x[0],
  );
  const report = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(report.totalVisible, 4);
  assert.equal(report.counts.connectedWithTools, 1);
  assert.equal(report.counts.oauthRequired, 1);
  assert.equal(report.counts.idleOnDemand, 1);
  assert.equal(report.counts.disabled, 1);
  assert.equal(report.businessAccessVerified, false);
  assert.doesNotMatch(JSON.stringify(report), /fixture|https?:/);
  console.log('PASS dashboard authenticated fixture login, filter and safe aggregate download');
  const input = card.getByLabel('Import baseline JSON');
  const baseline = { ...report, totalVisible: 3, counts: { ...report.counts, oauthRequired: 0 } };
  await input.setInputFiles({
    name: 'fixture-report.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(baseline)),
  });
  await card
    .getByText('Visible service count changed (+1); comparisons may reflect a scope change.')
    .waitFor();
  const oauthRow = card
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: 'OAuth required' }) });
  assert.deepEqual(await oauthRow.locator('td').allTextContents(), ['0', '1', '+1']);
  assert.equal(await card.getByRole('table').count(), 1);
  await card.getByRole('button', { name: 'Clear baseline' }).click();
  assert.equal(await card.getByRole('table').count(), 0);
  await input.setInputFiles({
    name: 'fixture-bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...baseline, secret: 'fixture-secret' })),
  });
  await card.getByRole('alert').waitFor();
  assert.equal(await card.getByRole('table').count(), 0);
  assert.doesNotMatch(await card.innerText(), /fixture-secret|fixture-bad.json/);
  console.log(
    'PASS dashboard baseline import, aggregate count delta, clear and reject extra private fields',
  );

  const migration = page.getByRole('region', {
    name: 'Migration acceptance workspace',
    exact: true,
  });
  await migration.getByLabel('Batch scope').selectOption('group:fixture-group');
  await migration.getByRole('button', { name: 'Select visible batch' }).click();
  await migration.getByText('Selected: 2').waitFor();
  assert.doesNotMatch(await migration.innerText(), /fixture-invisible|fixture-idle/);
  const start = migration.getByRole('button', { name: 'Capture before-state and start' });
  assert.equal(await start.isDisabled(), true);
  await migration
    .getByLabel(
      'I have prepared a recovery/rollback plan separately. This does not create a backup.',
    )
    .check();
  await start.click();
  await migration.getByText('Draft checklist; review is incomplete.').waitFor();
  await migration
    .getByLabel('I reviewed the current displayed connection and tool-enumeration observations.')
    .check();
  await migration.getByLabel('Human report: fixture-online').selectOption('accepted');
  await migration.getByLabel('Human report: fixture-oauth').selectOption('blocked');
  await migration.getByText('Checklist recorded, manual blockers remain.').waitFor();
  const handoff = await Promise.all([
    page.waitForEvent('download'),
    migration.getByRole('button', { name: 'Download redacted work package' }).click(),
  ]).then((x) => x[0]);
  const handoffReport = JSON.parse(await readFile(await handoff.path(), 'utf8'));
  assert.equal(handoffReport.checklistComplete, true);
  assert.equal(handoffReport.manualBlockersPresent, true);
  assert.equal(handoffReport.businessAccessVerified, false);
  assert.equal(handoffReport.manualBusinessReview.accepted, 1);
  assert.equal(handoffReport.manualBusinessReview.blocked, 1);
  assert.equal(handoffReport.selectedTotal, 2);
  assert.doesNotMatch(JSON.stringify(handoffReport), /fixture|https?:/);
  const reviewCenter = page.getByRole('region', { name: 'Redacted handoff review', exact: true });
  const reviewInput = reviewCenter.getByLabel('Import aggregate reports');
  const laterReport = {
    ...report,
    exportedAt: '2030-01-01T00:00:00.000Z',
    totalVisible: report.totalVisible + 1,
    counts: { ...report.counts, connectedWithTools: report.counts.connectedWithTools + 1 },
  };
  const payload = (name, content) => ({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(content)),
  });
  await reviewInput.setInputFiles([
    payload('fixture-readiness.json', report),
    payload('fixture-handoff.json', handoffReport),
    payload('fixture-later.json', laterReport),
  ]);
  await reviewCenter
    .getByText('Reports: 3 · migration 1 · with manual blockers 1 · incomplete checklists 0')
    .waitFor();
  await reviewCenter.getByLabel('Baseline report').selectOption('1');
  await reviewCenter.getByLabel('Current report').selectOption('2');
  await reviewCenter.getByText('Scope labels differ. Results are separate observations.').waitFor();
  const reviewDownload = await Promise.all([
    page.waitForEvent('download'),
    reviewCenter.getByRole('button', { name: 'Download redacted review' }).click(),
  ]).then((x) => x[0]);
  const reviewReport = JSON.parse(await readFile(await reviewDownload.path(), 'utf8'));
  assert.equal(reviewReport.summary.reportCount, 3);
  assert.equal(reviewReport.businessAccessVerified, false);
  assert.equal(reviewReport.sameServiceSetVerified, false);
  assert.equal(reviewReport.comparison.totalDelta, 3);
  assert.doesNotMatch(JSON.stringify(reviewReport), /fixture|https?:/);

  const baselineSelect = reviewCenter.getByLabel('Baseline report');
  const currentSelect = reviewCenter.getByLabel('Current report');
  const show = reviewCenter.getByLabel('Show reports');
  const reviewButton = (name) => reviewCenter.getByRole('button', { name, exact: true });
  const openReview = async (file) => {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      reviewButton('Open saved review').click(),
    ]);
    await chooser.setFiles(file);
  };
  // Keep a different draft comparison and filter behind the read-only view.
  await baselineSelect.selectOption('2');
  await currentSelect.selectOption('0');
  await show.selectOption('blocked');
  const assertDraft = async () => {
    assert.equal(await baselineSelect.inputValue(), '2');
    assert.equal(await currentSelect.inputValue(), '0');
    assert.equal(await show.inputValue(), 'blocked');
    assert.equal(await reviewCenter.locator('details').count(), 1);
  };
  await openReview(
    payload('fixture-private.json', {
      ...reviewReport,
      comparison: { ...reviewReport.comparison, totalDelta: 99 },
    }),
  );
  await reviewCenter.getByRole('alert').waitFor();
  assert.doesNotMatch(await reviewCenter.innerText(), /fixture-private|99 items/);
  await assertDraft();
  await openReview(await reviewDownload.path());
  await reviewCenter.getByText('Saved comparison · Report 2 → Report 3').waitFor();
  assert.equal(await reviewInput.count(), 0);
  assert.equal(await reviewButton('Download redacted review').count(), 0);
  assert.equal(await baselineSelect.inputValue(), '1');
  assert.equal(await currentSelect.inputValue(), '2');
  await reviewCenter.getByText('Recorded total change: +3').waitFor();
  await show.selectOption('incomplete');
  await reviewCenter.getByText('No reports match this filter.').waitFor();
  await baselineSelect.selectOption('0');
  await reviewButton('Restore saved comparison').click();
  assert.equal(await reviewButton('Restore saved comparison').isDisabled(), true);
  assert.equal(await baselineSelect.inputValue(), '1');
  assert.equal(await show.inputValue(), 'incomplete');
  await reviewCenter.getByText('Recorded total change: +3').waitFor();
  await reviewButton('Back to my reports').click();
  await assertDraft();

  await reviewButton('View example').click();
  await reviewCenter.getByText(/Synthetic example · Read-only/).waitFor();
  for (const [filter, number] of [
    ['blocked', 2],
    ['incomplete', 3],
  ]) {
    await show.selectOption(filter);
    assert.equal(await reviewCenter.locator('details').count(), 1);
    await reviewCenter
      .getByRole('heading', { name: new RegExp('^Report ' + number + ' ·') })
      .waitFor();
    assert.equal(await currentSelect.locator('option').count(), 3);
  }
  await reviewButton('Back to my reports').click();
  await assertDraft();
  console.log(
    'PASS reopen downloaded review, reject altered comparison, restore pair, triage and preserve draft',
  );
  const timeline = reviewCenter.getByRole('region', { name: 'Timeline', exact: true });
  const timelineScope = timeline.getByLabel('Report scope');
  const metric = timeline.getByLabel('Metric');
  const observations = timeline.getByRole('listitem');
  // Review-list filters must not hide observations, renumber reports or alter the draft.
  await reviewButton('Timeline').click();
  assert.equal(await observations.count(), 3);
  await timelineScope.selectOption('visible-server-list');
  await timeline.getByText('Total changed').waitFor();
  assert.equal(await timeline.getByRole('button', { name: /^Compare / }).count(), 0);

  await reviewButton('View timeline example').click();
  await timeline.getByText('Intervals 4 · largest change 2').waitFor();
  assert.equal(await observations.count(), 7);
  assert.equal(await timeline.getByRole('button', { name: /^Compare / }).count(), 4);
  await observations.nth(1).getByText('Scope changed').waitFor();
  await observations.nth(4).getByText('Largest change', { exact: true }).waitFor();
  await observations.nth(4).getByText('-2', { exact: true }).waitFor();
  await observations.nth(5).getByText('Total changed').waitFor();
  if (process.env.HANDOFF_SCREENSHOTS) {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await timeline.screenshot({
        animations: 'disabled',
        path: process.env.HANDOFF_SCREENSHOTS + '-' + width + '.png',
      });
    }
    await page.setViewportSize({ width: 1280, height: 720 });
  }
  const from = timeline.getByLabel('From (UTC)');
  const through = timeline.getByLabel('Through (UTC)');
  const csvDownload = timeline.getByRole('button', { name: 'Download timeline CSV' });
  await from.fill('2026-12-02');
  await through.fill('2026-12-01');
  await timeline.getByRole('alert').waitFor();
  assert.equal(await csvDownload.isDisabled(), true);
  await from.fill('2026-12-01');
  await timeline.getByLabel('Show intervals').selectOption('down');
  assert.equal(await observations.count(), 2);
  const [csv] = await Promise.all([page.waitForEvent('download'), csvDownload.click()]);
  const lines = (await readFile(await csv.path(), 'utf8')).trim().split('\n');
  assert.equal(lines.length, 3);
  assert.match(lines[1], /,4,-2,,false/);
  await timeline.getByLabel('Show intervals').selectOption('gaps');
  assert.equal(await observations.count(), 2);
  await timeline.getByRole('button', { name: 'Reset filters' }).click();
  assert.equal(await observations.count(), 7);
  await metric.selectOption('blocked');
  await observations.first().getByText('No manual data').waitFor();
  await timelineScope.selectOption('visible-server-list');
  await timeline.getByText('No adjacent reports to compare').waitFor();
  assert.equal(await observations.count(), 1);
  await timelineScope.selectOption('visible-group-selection');
  assert.equal(await observations.count(), 6);
  await reviewButton('Compare 4 → 5').click();
  assert.equal(await baselineSelect.inputValue(), '3');
  assert.equal(await currentSelect.inputValue(), '4');
  const manualBlocked = reviewCenter.getByRole('row', { name: /^Manually blocked / });
  assert.deepEqual(await manualBlocked.locator('td').allTextContents(), ['1', '0', '-1']);
  await reviewButton('Restore saved comparison').click();
  assert.equal(await baselineSelect.inputValue(), '1');
  assert.equal(await currentSelect.inputValue(), '2');
  await reviewButton('Report list').click();
  await show.selectOption('blocked');
  assert.equal(await reviewCenter.locator('details').count(), 4);
  await reviewButton('Timeline').click();
  assert.equal(await timelineScope.inputValue(), 'visible-group-selection');
  assert.equal(await metric.inputValue(), 'blocked');
  await reviewButton('Back to my reports').click();
  assert.equal(await timelineScope.inputValue(), 'visible-server-list');
  assert.equal(await metric.inputValue(), 'disconnected');
  await reviewButton('Report list').click();
  await assertDraft();
  console.log(
    'PASS timeline scope, gaps, biggest interval, manual differences, saved pair and isolated filters',
  );

  await reviewInput.setInputFiles(
    payload('fixture-rejected.json', { ...handoffReport, secret: 'fixture-secret' }),
  );
  await reviewCenter.getByRole('alert').waitFor();
  assert.doesNotMatch(await reviewCenter.innerText(), /fixture-secret|fixture-rejected/);
  await reviewCenter
    .getByText('Reports: 3 · migration 1 · with manual blockers 1 · incomplete checklists 0')
    .waitFor();
  console.log(
    'PASS three-report handoff review, manual blocker summary, scope caveat, redaction and invalid import preservation',
  );
  await reviewInput.setInputFiles([
    payload('fixture-duplicate.json', report),
    payload('fixture-older.json', { ...report, exportedAt: '2020-01-01T00:00:00.000Z' }),
  ]);
  await reviewCenter
    .getByText('Reports: 4 · migration 1 · with manual blockers 1 · incomplete checklists 0')
    .waitFor();
  assert.equal(await baselineSelect.inputValue(), '3');
  assert.equal(await currentSelect.inputValue(), '1');
  assert.equal(await show.inputValue(), 'blocked');
  await reviewButton('Timeline').click();
  assert.equal(await timelineScope.inputValue(), 'visible-server-list');
  assert.equal(await metric.inputValue(), 'disconnected');
  await reviewButton('Report list').click();
  const [updated] = await Promise.all([
    page.waitForEvent('download'),
    reviewButton('Download redacted review').click(),
  ]);
  const saved = JSON.parse(await readFile(await updated.path(), 'utf8'));
  assert.equal(saved.comparison.baselineReportNumber, 4);
  assert.equal(saved.comparison.currentReportNumber, 2);
  assert.equal(saved.reports[3].exportedAt, laterReport.exportedAt);
  assert.equal(saved.reports[1].exportedAt, report.exportedAt);
  console.log('PASS inserting earlier reports preserves comparison, filters and download');
  sample[0].status = 'disconnected';
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await migration.getByText('Draft checklist; review is incomplete.').waitFor();
  assert.equal(
    await migration.getByLabel('Human report: fixture-online').inputValue(),
    'unreviewed',
  );
  assert.equal(
    await migration
      .getByLabel('I reviewed the current displayed connection and tool-enumeration observations.')
      .isChecked(),
    false,
  );
  console.log(
    'PASS staged migration workspace group/selection, separate rollback, manual review, redaction and re-review on state change',
  );

  complete = false;
  await page.reload();
  await reviewButton('Open saved review').waitFor();
  assert.equal(await reviewCenter.getByRole('table').count(), 0);
  await card.getByText('Complete server list unavailable. Refresh before exporting.').waitFor();
  assert.equal(await downloadButton.isDisabled(), true);
  assert.equal(await card.locator('li').count(), 0);
  console.log('PASS dashboard incomplete server list blocks report');
  // Template estimates come from the sample catalog even with incomplete group data.
  await page.locator('aside a[href="/groups"]').click();
  await page.locator('summary').filter({ hasText: 'Group planning examples' }).click();
  await page.getByRole('button', { name: 'Template fit', exact: true }).click();
  const fit = page.getByRole('region', { name: 'Template fit', exact: true });
  const budget = fit.getByLabel('Budget (tokens)');
  const method = fit.getByLabel('Counting method');
  const plans = fit.locator('button[aria-pressed]');
  assert.equal(await plans.count(), 7);
  await fit.getByText('Reference + Editorial · 2030 token', { exact: true }).waitFor();
  await budget.fill('2000');
  await fit.getByText('Full coverage needs at least 30 more tokens').waitFor();
  await budget.fill('1550');
  await method.selectOption('unique');
  await fit.getByText('Reference + Editorial · 1550 token', { exact: true }).waitFor();
  assert.equal(await fit.getByText('Fits', { exact: true }).count(), 2);
  await plans.filter({ has: page.getByText('Editorial', { exact: true }) }).click();
  assert.equal(await fit.getByText('Missing', { exact: true }).count(), 2);
  assert.equal(await fit.getByText('Extra', { exact: true }).count(), 1);
  for (const name of ['Desk', 'Reader', 'Studio'])
    await fit.getByLabel(name, { exact: true }).uncheck();
  await fit.getByText('Select at least one sample client.').waitFor();
  assert.equal(await plans.count(), 0);
  await fit.getByRole('button', { name: 'Reset example' }).click();
  assert.equal(await budget.inputValue(), '2100');
  assert.doesNotMatch(await fit.innerText(), /fixture-/);
  console.log(
    'PASS Groups template coverage, count modes, budget shortfall, missing definitions and reset',
  );

  await context.close();
  complete = true;
  const second = await browser.newContext({ locale: 'en-US' });
  await second.route('**/*', async (route) =>
    route
      .request()
      .url()
      .startsWith(origin + '/')
      ? route.continue()
      : route.abort(),
  );
  const secondPage = await second.newPage();
  await secondPage.goto(origin);
  await secondPage.locator('#username').fill('fixture-limited');
  await secondPage.locator('#password').fill('fixture-pass');
  await secondPage.locator('button[type=submit]').click();
  const secondWorkspace = secondPage.getByRole('region', {
    name: 'Migration acceptance workspace',
    exact: true,
  });
  await secondWorkspace.getByText('fixture-oauth', { exact: true }).waitFor();
  assert.doesNotMatch(
    await secondWorkspace.innerText(),
    /fixture-online|fixture-visible-group|fixture-invisible|fixture-idle/,
  );
  assert.equal(
    await secondWorkspace
      .getByRole('button', { name: 'Capture before-state and start' })
      .isDisabled(),
    true,
  );
  assert.equal(await secondWorkspace.getByRole('table').count(), 0);
  console.log(
    'PASS separate lower-visibility account sees only its allowed list and no prior workspace state',
  );
  const secondReview = secondPage.getByRole('region', {
    name: 'Redacted handoff review',
    exact: true,
  });
  assert.equal(
    await secondReview.getByRole('button', { name: 'Download redacted review' }).isDisabled(),
    true,
  );
  assert.equal(await secondReview.getByRole('table').count(), 0);
  console.log('PASS independent account has no imported report history');
  await second.close();
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => fixture.close(resolve));
}
