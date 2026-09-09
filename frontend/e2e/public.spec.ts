import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { TraceResponse } from '../src/api/types';

let backend: ChildProcess;
test.beforeAll(async () => {
  backend = spawn(fileURLToPath(new URL('../../backend/.venv/bin/python', import.meta.url)),
    ['-m', 'uvicorn', 'app.main:create_app', '--factory', '--host', '127.0.0.1', '--port', '8001'],
    { cwd: fileURLToPath(new URL('../../backend/', import.meta.url)), env: { ...process.env, QLP_CORS_ORIGINS: '[]', PYTHONDONTWRITEBYTECODE: '1' }, stdio: 'ignore' });
  await once(backend, 'spawn');
  await expect.poll(async () => {
    if (backend.exitCode !== null) throw new Error('Test API failed to start');
    try { return (await fetch('http://127.0.0.1:8001/api/health')).status; } catch { return 0; }
  }).toBe(200);
});
test.afterAll(async () => {
  if (!backend || backend.exitCode !== null || backend.signalCode !== null) return;
  const done = once(backend, 'exit'); backend.kill('SIGTERM');
  const deadline = setTimeout(() => backend.kill('SIGKILL'), 5000);
  try { await done; } finally { clearTimeout(deadline); }
});

for (const width of [1440, 768, 390, 320]) test(`hero explains the product and offers clear keyboard entry at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const hero = page.locator('.home-hero');
  const title = hero.getByRole('heading', { level: 1, name: 'Learn quantum computing by building it.', exact: true });
  await expect(title).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(hero.getByText('QUANTUM LEARNING PLATFORM', { exact: true })).toBeVisible();
  await expect(hero.locator('.home-intro')).toHaveText('Explore qubits, quantum gates, circuits and algorithms through interactive simulations and visual experiments.');
  const tagline = hero.locator('.home-hero-tagline');
  await expect(tagline).toHaveText('Big ideas. Small qubits. Your move.');
  const primary = hero.getByRole('link', { name: 'Build your first circuit', exact: true });
  await expect(primary).toHaveAttribute('href', '/lab?workspace=free');
  expect((await primary.boundingBox())!.y + (await primary.boundingBox())!.height).toBeLessThan(900);
  expect((await tagline.boundingBox())!.y).toBeGreaterThan((await primary.boundingBox())!.y);
  expect(await title.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(40);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await primary.focus(); await page.keyboard.press('Tab');
  const secondary = hero.getByRole('link', { name: 'See how learning works', exact: true });
  await expect(secondary).toBeFocused(); await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#approach$/);
  await expect(page.locator('#approach')).toBeInViewport();
  await primary.focus(); await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Circuit Lab', exact: true })).toBeVisible();
});

for (const width of [1440, 390, 320]) test(`public homepage and auth are standalone and fit ${width}px`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  for (const route of ['/', '/login', '/signup']) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Application sidebar' })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`${route === '/' ? 'home' : route.slice(1)}-${width}.png`), fullPage: true });
  }
  await page.getByLabel('Password', { exact: true }).fill('a-test-password');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password');
  await page.getByRole('link', { name: 'Continue as guest' }).click();
  await expect(page.getByRole('heading', { name: 'Circuit Lab', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('homepage Bell steps display validated real states in backend basis order', async ({ page }) => {
  await page.goto('/');
  const response = page.waitForResponse(r => r.url().endsWith('/api/simulate/trace') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Run Bell experiment', exact: true }).click();
  const data = await (await response).json() as TraceResponse;
  expect(data.steps).toHaveLength(3);
  expect(data.steps[2]!.probabilities['00']).toBeCloseTo(.5, 10);
  expect(data.steps[2]!.probabilities['11']).toBeCloseTo(.5, 10);
  await expect(page.locator('.bell-bar code')).toHaveText(['|00⟩', '|01⟩', '|10⟩', '|11⟩']);
  await expect(page.locator('.bell-bar strong')).toHaveText(['100%', '0%', '0%', '0%']);
  await page.getByRole('button', { name: 'Bell step 1: Make a superposition' }).click();
  await expect(page.locator('.bell-bar strong')).toHaveText(['50%', '50%', '0%', '0%']);
  await page.getByRole('button', { name: 'Bell step 2: Connect their outcomes' }).click();
  await expect(page.locator('.bell-bar strong')).toHaveText(['50%', '0%', '0%', '50%']);
  expect(await page.evaluate(() => sessionStorage.getItem('qlp-superposition-v1'))).toBeNull();
});

test('homepage trace failure offers a retry and never displays invented probabilities', async ({ page }) => {
  await page.route('**/api/simulate/trace', route => route.fulfill({ status: 503, body: '{}' }));
  await page.goto('/'); await page.getByRole('button', { name: 'Run Bell experiment', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('simulator couldn’t connect');
  await expect(page.locator('.bell-output')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Run Bell experiment', exact: true })).toBeEnabled();
});

test('pointer mesh rests when idle, offscreen and reduced motion is enabled', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript(() => {
    let frames = 0;
    Object.defineProperty(window, '__meshFrames', { get: () => frames });
    const original = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.classList.contains('soft-surface')) frames++;
      return original.apply(this, args);
    };
  });
  const frames = () => page.evaluate(() => Reflect.get(window, '__meshFrames') as number);
  await page.goto('/'); await expect(page.locator('.soft-surface')).toBeVisible();
  await expect.poll(frames).toBeGreaterThan(0);
  // ResizeObserver and IntersectionObserver can each request an initial draw.
  // Wait for initialization to settle before measuring steady-state work.
  await expect(async () => { const at = await frames(); await page.waitForTimeout(250); expect(await frames()).toBe(at); }).toPass({ timeout: 5000 });
  const initial = await frames(); await page.waitForTimeout(250); expect(await frames()).toBe(initial);
  const region = (await page.locator('.home-experiment').boundingBox())!;
  const image = () => page.locator('canvas.soft-surface').evaluate((node: HTMLCanvasElement) => node.toDataURL());
  const before = await image();
  await page.mouse.move(region.x + region.width * .18, region.y + region.height * .58);
  await expect.poll(frames).toBeGreaterThan(initial + 2); expect(await image()).not.toBe(before);
  await page.mouse.move(2, 2);
  await expect(async () => { const at = await frames(); await page.waitForTimeout(250); expect(await frames()).toBe(at); }).toPass({ timeout: 5000 });
  await page.mouse.move(region.x + 30, region.y + 150); await page.locator('.public-footer').scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  const offscreen = await frames(); await page.waitForTimeout(250); expect(await frames()).toBe(offscreen);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(250);
  const reduced = await frames(); await page.mouse.move(region.x + 40, region.y + 200); await page.waitForTimeout(250); expect(await frames()).toBe(reduced);
  expect(await page.evaluate(() => document.getAnimations().filter(animation => animation.playState === 'running').length)).toBe(0);
});
