/** Real SDK + real FastAPI + real quantum execution. The Supabase HTTP service
 * is an explicit fixture, never a live project or a product fallback. */
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import type { SavedCircuit } from '../src/auth/api';
import type { SimulationRequest, SimulationResponse } from '../src/api/types';

let backend: ChildProcess | undefined;
test.beforeAll(async () => {
  const probe = createServer();
  await new Promise<void>((resolve,reject) => { probe.once('error',reject); probe.listen(8001,'127.0.0.1',() => probe.close(() => resolve())); });
  backend = spawn(fileURLToPath(new URL('../../backend/.venv/bin/python', import.meta.url)),
    ['-m','uvicorn','account_browser_app:create_test_app','--factory','--app-dir','tests','--host','127.0.0.1','--port','8001'],
    { cwd:fileURLToPath(new URL('../../backend/',import.meta.url)), env:{...process.env,QLP_AI_ENABLED:'false'}, stdio:['ignore','pipe','pipe'] });
  let log = ''; backend.stderr?.on('data',(c:Buffer) => { log += c.toString(); });
  await once(backend,'spawn');
  await expect.poll(async () => {
    if (backend?.exitCode !== null) throw new Error(log);
    try { return (await fetch('http://127.0.0.1:8001/api/health')).status; } catch { return 0; }
  },{timeout:15000}).toBe(200);
});
test.afterAll(async () => {
  if (!backend || backend.exitCode !== null || backend.signalCode !== null) return;
  const child = backend, done = once(child,'exit'); child.kill('SIGTERM');
  const deadline = setTimeout(() => child.kill('SIGKILL'),5000);
  try { await done; } finally { clearTimeout(deadline); }
});
const button = (page:Page,name:string) => page.getByRole('button',{name,exact:true});
async function login(page:Page, who = 'alice') {
  await page.goto('/login');
  await page.getByLabel('Email',{exact:true}).fill(`${who}@example.test`);
  await page.getByLabel('Password',{exact:true}).fill('quantum-test-password');
  await expect(button(page,'Log in')).toBeEnabled(); await button(page,'Log in').click();
  await expect(page.getByRole('heading',{name:'Your account',exact:true})).toBeVisible();
  await expect(page.getByLabel('Display name',{exact:true})).toBeVisible();
}
async function logout(page:Page) {
  await page.goto('/account'); await button(page,'Log out').click();
  await expect(page).toHaveURL(/\/login$/); await expect(button(page,'Log in')).toBeVisible();
}
async function requestJSON(page:Page):Promise<SimulationRequest> {
  await expect(page.getByRole('heading',{name:'Circuit Lab',exact:true})).toBeVisible();
  if (await button(page,'Results').isVisible()) await button(page,'Results').click();
  const details = page.getByRole('region',{name:'Lab simulation results',exact:true}).locator('details');
  if (await details.getAttribute('open') === null) await details.locator('summary').filter({hasText:/^Details$/}).click();
  return JSON.parse(await page.getByLabel('Current request JSON',{exact:true}).innerText());
}
async function save(page:Page,title:string) {
  await page.locator('.account-save summary').click();
  await page.getByLabel('Circuit title',{exact:true}).fill(title);
  const response = page.waitForResponse(r => r.url().endsWith('/api/account/circuits') && r.request().method() === 'POST');
  await button(page,'Save circuit').click();
  const received = await response; expect(received.status()).toBe(201);
  await expect(page.locator('.account-save [role=status]')).toContainText('Saved');
  return await received.json() as SavedCircuit;
}

test('visual smoke: guest routes, auth screens and protected account are readable without overlays', async ({page},info) => {
  const errors:string[]=[]; page.on('pageerror',e => errors.push(e.message));
  for (const [route,heading] of [['/login','Log in'],['/signup','Create your account'],['/account','Sign in to save your work'],['/lab','Circuit Lab']]) {
    await page.goto(route!); await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    await expect(page.locator('vite-error-overlay')).toHaveCount(0);
  }
  await page.screenshot({path:info.outputPath('guest-lab.png')}); expect(errors).toEqual([]);
});

test('signup uses real Supabase SDK and displays email-confirmation requirement, not a fake signed-in account', async ({page},info) => {
  await page.goto('/signup'); await page.getByLabel('Email',{exact:true}).fill('new-learner@example.test');
  await page.getByLabel('Password',{exact:true}).fill('quantum-test-password');
  await expect(button(page,'Sign up')).toBeEnabled(); await button(page,'Sign up').click();
  await expect(page.getByRole('status')).toContainText('Check your email');
  await expect(page.getByLabel('Password',{exact:true})).toHaveValue('');
  await page.screenshot({path:info.outputPath('signup-confirmation.png')});
});

test('invalid login remains signed out; password cleared; successful login restores after refresh and logout protects account', async ({page}) => {
  await page.goto('/login'); await page.getByLabel('Email',{exact:true}).fill('alice@example.test');
  await page.getByLabel('Password',{exact:true}).fill('wrong-password');
  await expect(button(page,'Log in')).toBeEnabled(); await button(page,'Log in').click();
  await expect(page.getByRole('alert')).toContainText('Unable to log in');
  await login(page); await page.reload(); await expect(page.getByRole('heading',{name:'Your account',exact:true})).toBeVisible();
  await logout(page); await page.goto('/account'); await expect(page.getByRole('heading',{name:'Sign in to save your work'})).toBeVisible();
});

test('email-confirmation PKCE callback exchanges the SDK verifier and restores the new account', async ({page}) => {
  await page.goto('/signup'); await page.getByLabel('Email',{exact:true}).fill('confirmed-learner@example.test');
  await page.getByLabel('Password',{exact:true}).fill('quantum-test-password');
  const signup = page.waitForResponse(r=>r.url().includes('/auth/v1/signup'));
  await expect(button(page,'Sign up')).toBeEnabled(); await button(page,'Sign up').click();
  const response = await signup, user = await response.json();
  const redirect = new URL(response.request().url()).searchParams.get('redirect_to')!;
  const confirmation = new URL(redirect); confirmation.searchParams.set('code',user.id);
  const exchange = page.waitForResponse(r=>r.url().includes('grant_type=pkce'));
  await page.goto(confirmation.href); expect((await exchange).status()).toBe(200);
  await expect(page.getByRole('heading',{name:'Your account',exact:true})).toBeVisible();
  await expect(page.locator('main')).toContainText('confirmed-learner@example.test');
  await page.reload(); await expect(page.getByLabel('Display name',{exact:true})).toBeVisible();
});

for (const width of [1440,390]) for (const simulator of ['qiskit','pennylane'] as const) {
  test(`Bell save → logout → login → open → real ${simulator} simulation at ${width}px`, async ({page},info) => {
    await page.setViewportSize({width,height:900});
    const errors:string[]=[]; page.on('pageerror',e => errors.push(e.message)); page.on('console',e => { if(e.type()==='error') errors.push(e.text()); });
    await login(page); await page.goto('/lab');
    await page.getByLabel('Load template',{exact:true}).selectOption('bell');
    await page.getByLabel('Simulator',{exact:true}).selectOption(simulator);
    const original = await requestJSON(page);
    const row = await save(page,`Bell ${simulator} ${width}`);
    expect(row.circuitData).toEqual(original);
    await logout(page); await login(page);
    const entry = page.locator('.account-library li').filter({has:page.getByRole('heading',{name:row.title,exact:true})});
    await entry.getByRole('link',{name:'Open circuit'}).click();
    expect(await requestJSON(page)).toEqual(original);
    const response = page.waitForResponse(r => r.url().endsWith('/api/simulate') && r.request().method()==='POST');
    await button(page,'Run Simulation').click(); const result = await (await response).json() as SimulationResponse;
    expect(result.backend).toBe(simulator);
    expect(result.probabilities['00']).toBeCloseTo(.5,10); expect(result.probabilities['11']).toBeCloseTo(.5,10);
    expect(result.probabilities['01']).toBeCloseTo(0,10); expect(result.probabilities['10']).toBeCloseTo(0,10);
    expect(Object.values(result.counts).reduce((a,b)=>a+b,0)).toBe(1024);
    console.log(`Saved Bell ${simulator} ${width}: ${JSON.stringify({probabilities:result.probabilities,counts:result.counts})}`);
    await page.getByTestId('lab-probability-00').scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath('saved-bell-result.png')});
    await button(page,'Explore steps').click(); await expect(page.getByLabel('Trace step',{exact:true})).toBeVisible();
    await page.screenshot({path:info.outputPath('saved-bell-trace.png')});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true); expect(errors).toEqual([]);
  });
}

test('saved workspace preserves free draft, Code Mode, Undo/Redo and snapshot update', async ({page}) => {
  await page.goto('/lab'); await page.getByLabel('Load template',{exact:true}).selectOption('bell');
  const free = await requestJSON(page); await login(page); await page.goto('/lab');
  expect(await requestJSON(page)).toEqual(free);
  const row = await save(page,'Isolated editing');
  await page.goto(`/lab?saved=${row.id}`); await expect(page.getByRole('heading',{name:'Circuit Lab',exact:true})).toBeVisible();
  await button(page,'Code').click();
  const code = page.getByLabel('OpenQASM source',{exact:true});
  const originalCode = await code.inputValue();
  await code.fill(originalCode + '\n// personal unsaved note');
  await page.getByRole('link',{name:'Back to account',exact:true}).click();
  await page.locator('.account-library li').filter({has:page.getByRole('heading',{name:row.title,exact:true})}).getByRole('link',{name:'Open circuit'}).click();
  await button(page,'Code').click(); await expect(code).toHaveValue(originalCode + '\n// personal unsaved note');
  await button(page,'Circuit editor').click();
  await button(page,'Reset').click(); expect((await requestJSON(page)).gates).toEqual([]);
  await button(page,'Undo').click(); expect(await requestJSON(page)).toEqual(free);
  await button(page,'Redo').click(); expect((await requestJSON(page)).gates).toEqual([]);
  await page.locator('.account-save summary').click();
  await page.getByLabel('Circuit title',{exact:true}).fill('Isolated editing updated');
  await button(page,'Update saved circuit').click(); await expect(page.locator('.account-save [role=status]')).toContainText('version 2');
  await page.goto('/lab?workspace=free'); expect(await requestJSON(page)).toEqual(free);
  await page.goto(`/lab?saved=${row.id}`); expect((await requestJSON(page)).gates).toEqual([]);
});

test('delete requires confirmation and does not delete free draft; direct deleted link gives recovery', async ({page}) => {
  await login(page); await page.goto('/lab'); await page.getByLabel('Load template',{exact:true}).selectOption('bell');
  const original = await requestJSON(page), row = await save(page,'Delete only this record');
  await page.goto('/account'); await button(page,`Delete ${row.title}`).click(); await button(page,'Keep circuit').click();
  await expect(page.getByRole('heading',{name:row.title,exact:true})).toBeVisible();
  await button(page,`Delete ${row.title}`).click(); await button(page,'Confirm delete').click();
  await expect(page.getByRole('heading',{name:row.title,exact:true})).toHaveCount(0);
  await page.goto(`/lab?saved=${row.id}`); await expect(page.getByRole('alert')).toContainText('not found');
  await page.goto('/lab?workspace=free'); expect(await requestJSON(page)).toEqual(original);
});

test('ownership isolation after logout/login as another user prevents opening another account record', async ({page}) => {
  await login(page); await page.goto('/lab'); const row = await save(page,'Alice private circuit');
  await logout(page); await login(page,'bob');
  await expect(page.getByRole('heading',{name:row.title,exact:true})).toHaveCount(0);
  await page.goto(`/lab?saved=${row.id}`); await expect(page.getByRole('alert')).toContainText('not found in this account');
});

test('late saved-circuit response cannot replace a newer workspace or expose it after signout', async ({page}) => {
  await login(page); await page.goto('/lab'); const row = await save(page,'Late circuit');
  let release!:()=>void; const hold = new Promise<void>(resolve => { release=resolve; });
  let received!:()=>void; const entered = new Promise<void>(resolve => { received=resolve; });
  await page.route(`**/api/account/circuits/${row.id}`,async route => { const response=await route.fetch(); received(); await hold; await route.fulfill({response}); });
  await page.goto(`/lab?saved=${row.id}`); await entered;
  await page.getByRole('link',{name:'Back to account',exact:true}).click(); await button(page,'Log out').click();
  release(); await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading',{name:'Circuit Lab',exact:true})).toHaveCount(0);
});

test('concurrent saved update produces a readable conflict and retains edited draft', async ({page}) => {
  await login(page); await page.goto('/lab'); const row = await save(page,'Version conflict');
  await page.goto(`/lab?saved=${row.id}`); await page.locator('.account-save summary').click();
  await page.getByLabel('Circuit title',{exact:true}).fill('My unsaved title');
  await page.route(`**/api/account/circuits/${row.id}`,async route => {
    if(route.request().method()!=='PATCH') return route.continue();
    // One real concurrent write consumes version 1, then the original write conflicts.
    await route.fetch({postData:JSON.stringify({...route.request().postDataJSON(),title:'Other tab update'})});
    await route.continue();
  });
  await button(page,'Update saved circuit').click(); await expect(page.getByRole('alert')).toContainText('changed in another tab');
  await expect(page.getByLabel('Circuit title',{exact:true})).toHaveValue('My unsaved title');
});

test('challenge progress is explicitly imported, server regraded, deduplicated and retained on next login', async ({page}) => {
  await login(page); await page.goto('/challenges/flip');
  await button(page,'Choose X gate').click();
  await page.getByRole('button',{name:'Place gate on q0 at step 1',exact:true}).click();
  await button(page,'Submit for grading').click(); await expect(page.getByRole('heading',{name:'Target achieved',exact:true})).toBeVisible();
  await page.goto('/account'); const panel=page.getByRole('region',{name:'Account learning record',exact:true});
  const firstCount = await panel.innerText();
  await button(page,'Add this tab’s progress to account').click();
  await expect(panel).toContainText('flip — best server-graded score 100/100');
  await expect(panel.getByRole('status')).toContainText('Saved 1 record');
  await button(page,'Add this tab’s progress to account').click();
  await expect(panel).toContainText('1 saved challenge attempts');
  await logout(page); await login(page); await expect(page.getByRole('region',{name:'Account learning record'})).toContainText('flip — best server-graded score 100/100');
  expect(firstCount).not.toContain('flip — best server-graded score 100/100');
});

test('unconfigured account mode leaves guests usable with honest setup message', async ({page}) => {
  await page.route('**/api/account/config',route => route.fulfill({json:{configured:false,storageConfigured:false,url:null,publishableKey:null}}));
  await page.goto('/signup'); await expect(page.getByRole('status')).toContainText('not configured'); await expect(button(page,'Sign up')).toBeDisabled();
  await page.getByRole('link',{name:'Continue as guest',exact:true}).click(); await expect(button(page,'Run Simulation')).toBeEnabled();
});

for (const width of [1440, 390, 320]) test(`personal dashboard and account library use owner data at ${width}px`, async ({page}, info) => {
  await page.setViewportSize({ width, height: 1000 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page);
  await page.getByLabel('Display name', { exact: true }).fill('Quantum Explorer');
  await button(page, 'Save profile').click(); await expect(page.getByRole('status').filter({ hasText: 'Profile saved.' })).toBeVisible();
  await page.goto('/lab?workspace=free'); await page.getByLabel('Load template', { exact: true }).selectOption('bell');
  const row = await save(page, `My Bell experiment ${width}`);
  await page.goto('/account'); await expect(page.getByRole('heading', { name: row.title, exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath(`account-${width}.png`), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('/dashboard'); await expect(page.getByRole('heading', { level: 1 })).toContainText('Quantum Explorer');
  const library = page.getByRole('region', { name: 'Recent saved circuits', exact: true });
  await expect(library.getByRole('heading', { name: row.title, exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Recent quantum activity', exact: true })).toContainText(row.title);
  await expect(page.getByRole('region', { name: 'Learning milestones', exact: true }).getByText('Achieved', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath(`personal-dashboard-${width}.png`), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await logout(page); await login(page, 'bob'); await page.goto('/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).not.toContainText('Quantum Explorer');
  await expect(page.getByRole('region', { name: 'Recent saved circuits', exact: true })).not.toContainText(row.title);
});

test('dashboard library failure is retryable without fabricated results', async ({page}) => {
  await login(page);
  await page.getByLabel('Display name', { exact: true }).fill('Library Retry Tester');
  await button(page, 'Save profile').click(); await expect(page.getByRole('status').filter({ hasText: 'Profile saved.' })).toBeVisible();
  await page.route('**/api/account/circuits?offset=0', route => route.fulfill({ status: 503, body: '{}' }));
  await page.goto('/dashboard'); await expect(page.getByText('Your library couldn’t load.')).toBeVisible();
  await page.unroute('**/api/account/circuits?offset=0');
  await button(page, 'Retry library').click(); await expect(page.getByRole('heading', { level: 1 })).toContainText('Library Retry Tester');
  await expect(page.getByText('Your library couldn’t load.')).toHaveCount(0);
});
