import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { level, loadDeck, openBooth, probe, startDeck, trackErrors, transport } from './helpers';

test('two decks run independently and drift apart at different tempos', async ({ page }) => {
  const errors = trackErrors(page);
  await openBooth(page);
  await startDeck(page, 'A');
  const beforeB = await transport(page, 'B');
  expect(beforeB.position).toBeLessThan(0.01);
  await startDeck(page, 'B');

  await probe(page, (v) => v.setPitch('B', 3));
  await page.waitForTimeout(400);
  await expect(page.getByTestId('bpm-B')).toHaveText('127.72');
  await expect(page.getByTestId('bpm-A')).toHaveText('124.00');

  const a0 = await transport(page, 'A');
  const b0 = await transport(page, 'B');
  await page.waitForTimeout(3000);
  const a1 = await transport(page, 'A');
  const b1 = await transport(page, 'B');
  const ratio = (b1.position - b0.position) / (a1.position - a0.position);
  expect(ratio).toBeGreaterThan(1.02);
  expect(ratio).toBeLessThan(1.04);

  // Bring them into agreement with the pitch fader alone.
  await probe(page, (v) => v.setPitch('B', 0));
  await expect.poll(() => probe(page, (v) => v.tempoDiff())).toBeCloseTo(0, 2);
  expect(errors).toEqual([]);
});

test('pitch fader responds to mouse, keyboard and wheel, in 0.01 steps', async ({ page }) => {
  await openBooth(page);
  const fader = page.getByRole('slider', { name: 'Deck A pitch' });
  await fader.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('pitch-A')).toHaveText('+0.01%');
  await page.keyboard.press('z');
  await page.keyboard.press('z');
  await expect(page.getByTestId('pitch-A')).toHaveText('-0.01%');
  await fader.hover();
  await page.mouse.wheel(0, 100);
  await expect(page.getByTestId('pitch-A')).toHaveText('0.00%');
  const box = (await fader.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.75);
  expect((await probe(page, (v) => v.deck('A'))).pitch).toBeCloseTo(4, 0);
  await page.getByRole('button', { name: 'Reset' }).first().click();
  await expect(page.getByTestId('pitch-A')).toHaveText('0.00%');
});

test('holding the vinyl stops the audio, not the platter, and release resumes', async ({ page }) => {
  await openBooth(page);
  await startDeck(page, 'A');
  await page.waitForTimeout(1000);
  const box = (await page.getByTestId('platter-A').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.waitForTimeout(350);
  const held = await transport(page, 'A');
  await page.waitForTimeout(800);
  const later = await transport(page, 'A');
  expect(held.held).toBe(true);
  expect(Math.abs(later.position - held.position)).toBeLessThan(0.01);
  expect(later.platterRevolutions - held.platterRevolutions).toBeGreaterThan(0.3);
  // The held record is silent even though the motor runs.
  expect(await level(page, (v) => v.channelLevel('A'))).toBeLessThan(0.005);
  await page.mouse.up();
  await page.waitForTimeout(600);
  const after = await transport(page, 'A');
  expect(after.held).toBe(false);
  expect(after.position).toBeGreaterThan(later.position + 0.4);
  expect(after.position).toBeLessThan(later.position + 1.2);
  expect(after.recordSpeed).toBeCloseTo(1, 1);
  expect(await level(page, (v) => v.channelLevel('A'))).toBeGreaterThan(0.01);
});

test('dragging the record moves audio forward and backward', async ({ page }) => {
  await openBooth(page);
  await startDeck(page, 'A');
  await page.waitForTimeout(1500);
  const box = (await page.getByTestId('platter-A').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const r = box.width * 0.36;
  const at = (deg: number) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)] as const;
  await page.mouse.move(...at(0));
  await page.mouse.down();
  await page.waitForTimeout(200);
  const start = (await transport(page, 'A')).position;
  for (let d = 6; d <= 60; d += 6) await page.mouse.move(...at(d));
  await page.waitForTimeout(300);
  const forward = (await transport(page, 'A')).position;
  // A sixth of a revolution at 33 RPM is 0.3 seconds of groove.
  expect(forward - start).toBeGreaterThan(0.25);
  expect(forward - start).toBeLessThan(0.35);
  for (let d = 54; d >= -60; d -= 6) await page.mouse.move(...at(d));
  await page.waitForTimeout(400);
  const backward = (await transport(page, 'A')).position;
  expect(backward - start).toBeLessThan(-0.25);
  await page.mouse.up();
});

test('nudging on the platter rim, button and keys shifts phase but not pitch', async ({ page }) => {
  await openBooth(page);
  await startDeck(page, 'A');
  await startDeck(page, 'B');
  await page.waitForTimeout(300);
  const before = (await probe(page, (v) => v.phaseMs()))!;

  // Rim drag.
  const box = (await page.getByTestId('platter-B').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const r = box.width * 0.48;
  const at = (deg: number) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)] as const;
  await page.mouse.move(...at(0));
  await page.mouse.down();
  for (let d = 5; d <= 40; d += 5) await page.mouse.move(...at(d));
  await page.mouse.up();
  await page.waitForTimeout(600);
  const afterRim = (await probe(page, (v) => v.phaseMs()))!;
  expect(afterRim - before).toBeGreaterThan(20);

  // Keyboard: P pushes Deck B forward while held.
  await page.keyboard.down('p');
  await page.waitForTimeout(200);
  expect((await transport(page, 'B')).recordSpeed).toBeGreaterThan(1.02);
  await page.keyboard.up('p');
  await page.waitForTimeout(250);
  const t = await transport(page, 'B');
  expect(t.recordSpeed).toBeCloseTo(1, 2);
  expect(t.platterSpeed).toBeCloseTo(1, 4);
  expect((await probe(page, (v) => v.phaseMs()))!).toBeGreaterThan(afterRim + 2);
  expect((await probe(page, (v) => v.deck('B'))).pitch).toBe(0);

  // On-screen button pulls it back.
  const mid = (await probe(page, (v) => v.phaseMs()))!;
  const back = (await page.getByTestId('nudge-backward-B').boundingBox())!;
  await page.mouse.move(back.x + 5, back.y + 5);
  await page.mouse.down();
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.waitForTimeout(250);
  expect((await probe(page, (v) => v.phaseMs()))!).toBeLessThan(mid - 3);
});

test('motor spins up gradually and the platter keeps its own state', async ({ page }) => {
  await openBooth(page);
  await page.getByTestId('start-A').click();
  await page.waitForTimeout(150);
  const early = (await transport(page, 'A')).platterSpeed;
  expect(early).toBeGreaterThan(0);
  expect(early).toBeLessThan(0.9);
  await expect.poll(() => transport(page, 'A').then((t) => t.platterSpeed)).toBeGreaterThan(0.999);
  await page.getByTestId('start-A').click();
  await page.waitForTimeout(150);
  const braking = (await transport(page, 'A')).platterSpeed;
  expect(braking).toBeGreaterThan(0.2);
  expect(braking).toBeLessThan(0.99);
  await expect.poll(() => transport(page, 'A').then((t) => t.platterSpeed)).toBe(0);
});

test('both decks reach the output at the same level, with no mixer on the page', async ({ page }) => {
  const errors = trackErrors(page);
  await openBooth(page);
  await startDeck(page, 'A');
  await startDeck(page, 'B');
  expect(await level(page, (v) => v.masterLevel())).toBeGreaterThan(0.02);
  const a = await level(page, (v) => v.channelLevel('A'));
  const b = await level(page, (v) => v.channelLevel('B'));
  expect(a).toBeGreaterThan(0.01);
  expect(b).toBeGreaterThan(0.01);
  await expect(page.getByTestId('mixer')).toHaveCount(0);
  await expect(page.getByRole('slider', { name: /volume|crossfader/i })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('solo hears one record, and pressing it again brings both back', async ({ page }) => {
  await openBooth(page);
  await startDeck(page, 'A');
  await startDeck(page, 'B');
  await page.getByTestId('solo-A').click();
  await expect(page.getByTestId('solo-A')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(200);
  expect(await level(page, (v) => v.channelLevel('B'))).toBeLessThan(0.002);
  expect(await level(page, (v) => v.channelLevel('A'))).toBeGreaterThan(0.01);
  await page.getByTestId('solo-B').click();
  await page.waitForTimeout(200);
  expect(await level(page, (v) => v.channelLevel('A'))).toBeLessThan(0.002);
  expect(await level(page, (v) => v.channelLevel('B'))).toBeGreaterThan(0.01);
  await page.getByTestId('solo-B').click();
  await page.waitForTimeout(200);
  expect(await level(page, (v) => v.channelLevel('A'))).toBeGreaterThan(0.01);
});

test('the deck controls never touch the progress bar', async ({ page }) => {
  await openBooth(page);
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1000, height: 800 }]) {
    await page.setViewportSize(size);
    const start = (await page.getByTestId('start-A').boundingBox())!;
    const strip = (await page.locator('.needle-strip').first().boundingBox())!;
    expect(start.y).toBeGreaterThan(strip.y + strip.height);
  }
});

test('the crate expands over the decks and searches Bandcamp in a new tab', async ({ page }) => {
  await openBooth(page);
  const releases = JSON.parse(readFileSync('src/library/discovery.json', 'utf8')) as unknown[];
  await expect(page.getByTestId('crate-sheet')).toBeHidden();
  await page.getByTestId('crate-expand').click();
  await expect(page.getByTestId('crate-sheet')).toBeVisible();
  await expect(page.getByTestId('crate-sheet').locator('tbody tr')).toHaveCount(releases.length);
  await expect(page.getByTestId('title-A')).toBeAttached();
  await page.getByTestId('crate-search').fill('deep house');
  await expect(page.getByTestId('bandcamp-search')).toHaveAttribute('href', 'https://bandcamp.com/search?q=deep%20house');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('crate-sheet')).toBeHidden();
});

test('assistance toggles hide and show the aids', async ({ page }) => {
  await openBooth(page);
  await expect(page.getByTestId('phase-meter')).toHaveCount(0);
  await page.getByTestId('open-settings').click();
  await page.getByTestId('assist-phaseMeter').check();
  await page.getByTestId('assist-bpm').uncheck();
  await page.getByTestId('assist-pitch').uncheck();
  await page.getByTestId('assist-waveform').check();
  await page.getByTestId('settings').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('phase-meter')).toBeVisible();
  await expect(page.getByTestId('bpm-A')).toHaveCount(0);
  await expect(page.getByTestId('pitch-A')).toHaveCount(0);
  await expect(page.locator('.needle-wave').first()).toBeVisible();
});

test('needle drop, cue point, RPM selector and picture disc work', async ({ page }) => {
  await openBooth(page);
  const strip = (await page.getByTestId('needle-A').boundingBox())!;
  await page.mouse.click(strip.x + strip.width / 2, strip.y + strip.height / 2);
  await page.waitForTimeout(150);
  const duration = await page.evaluate(() => (window as unknown as { __vinyl: { transport(i: string): { duration: number } } }).__vinyl.transport('A').duration);
  expect((await transport(page, 'A')).position).toBeCloseTo(duration / 2, -1);
  await page.getByRole('button', { name: 'Set cue' }).first().click();
  await page.mouse.click(strip.x + 10, strip.y + 3);
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  await page.waitForTimeout(150);
  expect((await transport(page, 'A')).position).toBeCloseTo(duration / 2, -1);

  await startDeck(page, 'A');
  await page.getByTestId('deck-A').getByRole('button', { name: '45' }).click();
  await expect.poll(() => transport(page, 'A').then((t) => t.platterSpeed)).toBeCloseTo(1.35, 1);
  await expect(page.getByTestId('bpm-A')).toHaveText('167.40');

  await expect(page.locator('.record-standard').first()).toBeVisible();
  await page.getByRole('button', { name: 'Picture' }).first().click();
  await expect(page.locator('.record-picture').first()).toBeVisible();
});

test('record and platter rotate on screen, and held vinyl stops while the platter turns', async ({ page }) => {
  await openBooth(page);
  await startDeck(page, 'A');
  const angle = (testId: string) => page.getByTestId(testId).evaluate((el) => (el as HTMLElement).style.transform);
  const r0 = await angle('record-A');
  await page.waitForTimeout(200);
  expect(await angle('record-A')).not.toBe(r0);

  const box = (await page.getByTestId('platter-A').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.waitForTimeout(300);
  const held = await angle('record-A');
  const platter = await angle('platter-disc-A');
  await page.waitForTimeout(300);
  expect(parseFloat((await angle('record-A')).slice(7))).toBeCloseTo(parseFloat(held.slice(7)), 0);
  expect(await angle('platter-disc-A')).not.toBe(platter);
  await page.mouse.up();
});

test('timing stays locked over time, and through repeated handling', async ({ page }) => {
  test.setTimeout(120000);
  const errors = trackErrors(page);
  await openBooth(page);
  await startDeck(page, 'A');
  await startDeck(page, 'B');
  await page.waitForTimeout(500);
  const p0 = (await probe(page, (v) => v.phaseMs()))!;
  await page.waitForTimeout(30000);
  const p1 = (await probe(page, (v) => v.phaseMs()))!;
  expect(Math.abs(p1 - p0)).toBeLessThan(1);

  // Frame rate with both decks and all meters running.
  const fps = await page.evaluate(() => new Promise<number>((resolve) => {
    let frames = 0;
    const start = performance.now();
    const tick = () => {
      frames++;
      if (performance.now() - start < 2000) requestAnimationFrame(tick);
      else resolve(frames / 2);
    };
    requestAnimationFrame(tick);
  }));
  console.log('fps', fps);
  expect(fps).toBeGreaterThan(40);

  for (let i = 0; i < 40; i++) {
    await page.keyboard.down('p');
    await page.waitForTimeout(25);
    await page.keyboard.up('p');
    await page.keyboard.down('o');
    await page.waitForTimeout(25);
    await page.keyboard.up('o');
    await page.keyboard.press('k');
  }
  // An odd number of presses leaves the motor off.
  for (let i = 0; i < 11; i++) {
    await page.getByTestId('start-A').click();
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1200);
  await expect.poll(() => transport(page, 'A').then((t) => t.platterSpeed)).toBeCloseTo(0, 3);
  await page.getByTestId('start-A').click();
  await expect.poll(() => transport(page, 'A').then((t) => t.platterSpeed)).toBeCloseTo(1, 3);
  expect(Number.isFinite((await transport(page, 'A')).position)).toBe(true);
  expect(await level(page, (v) => v.masterLevel())).toBeGreaterThan(0.01);
  expect(errors).toEqual([]);
});

test('dragging across the hardware never selects the page', async ({ page }) => {
  await openBooth(page);
  const selected = () => page.evaluate(() => String(window.getSelection()).length);
  const pitch = (await page.getByRole('slider', { name: 'Deck A pitch' }).boundingBox())!;
  // Start on the fader and sweep out past the deck, as a fast hand does.
  await page.mouse.move(pitch.x + pitch.width / 2, pitch.y + pitch.height / 2);
  await page.mouse.down();
  await page.mouse.move(pitch.x - 300, pitch.y - 150, { steps: 12 });
  await page.mouse.move(pitch.x + 300, pitch.y + pitch.height + 200, { steps: 12 });
  await page.mouse.up();
  expect(await selected()).toBe(0);
  // Start on a label beside the fader, where a slip of the mouse lands.
  const label = (await page.getByTestId('deck-A').getByText('Pitch', { exact: true }).boundingBox())!;
  await page.mouse.move(label.x + 2, label.y + 3);
  await page.mouse.down();
  await page.mouse.move(label.x - 350, label.y + 300, { steps: 12 });
  await page.mouse.up();
  expect(await selected()).toBe(0);
  // Text in the deck header is also not selectable by a stray drag.
  const title = (await page.getByTestId('title-A').boundingBox())!;
  await page.mouse.move(title.x + 2, title.y + 5);
  await page.mouse.down();
  await page.mouse.move(title.x + 500, title.y + 400, { steps: 12 });
  await page.mouse.up();
  expect(await selected()).toBe(0);
});

test('one button hides every BPM figure, and the choice is remembered', async ({ page }) => {
  await openBooth(page);
  await expect(page.getByTestId('bpm-A')).toBeVisible();
  await page.getByTestId('toggle-bpm').click();
  await expect(page.getByTestId('toggle-bpm')).toHaveText('Show BPM');
  await expect(page.getByTestId('bpm-A')).toHaveCount(0);
  await expect(page.getByTestId('bpm-B')).toHaveCount(0);
  await page.getByTestId('crate-filters').click();
  await expect(page.getByLabel('Lowest BPM')).toHaveCount(0);
  for (const nav of ['nav-shop', 'nav-crate']) {
    await page.getByTestId(nav).click();
    expect(await page.locator('body').innerText()).not.toMatch(/\d+(\.\d+)? ?BPM/);
    await expect(page.getByLabel('Lowest BPM')).toHaveCount(0);
  }
  await page.goto('/?e2e');
  await expect(page.getByTestId('toggle-bpm')).toHaveText('Show BPM');
  await page.getByTestId('toggle-bpm').click();
  await loadDeck(page, 'A', 'pp-first-pulse');
  await expect(page.getByTestId('bpm-A')).toBeVisible({ timeout: 20000 });
});

test('a blind lesson cannot be overridden from the top bar', async ({ page }) => {
  await openBooth(page);
  await page.getByTestId('nav-academy').click();
  await page.getByTestId('lesson-independent').click();
  await expect(page.getByTestId('toggle-bpm')).toBeDisabled();
  await expect(page.getByTestId('toggle-bpm')).toHaveText('Show BPM');
  await expect(page.getByTestId('bpm-A')).toHaveCount(0);
});

for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768]]) {
  test(`the stylus plays from the outer groove to the label at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openBooth(page);
    const stylusRadius = async () => {
      await page.waitForTimeout(700);
      const tip = (await page.getByTestId('stylus-A').boundingBox())!;
      const platter = (await page.getByTestId('platter-A').boundingBox())!;
      const cx = platter.x + platter.width / 2;
      const cy = platter.y + platter.height / 2;
      const dx = tip.x + tip.width / 2 - cx;
      const dy = tip.y + tip.height / 2 - cy;
      return Math.hypot(dx, dy) / (platter.width * 0.45);
    };
    // Record radius is 45% of the platter box width.
    const start = await stylusRadius();
    expect(start).toBeGreaterThan(0.9);
    expect(start).toBeLessThan(1);
    const strip = (await page.getByTestId('needle-A').boundingBox())!;
    await page.mouse.click(strip.x + strip.width - 2, strip.y + strip.height / 2);
    const end = await stylusRadius();
    expect(end).toBeGreaterThan(0.38);
    expect(end).toBeLessThan(0.46);
  });
}

test('the crate holds Bandcamp releases, flips by wheel and filters by genre', async ({ page }) => {
  await openBooth(page);
  const releases = JSON.parse(readFileSync('src/library/discovery.json', 'utf8')) as Array<{ genre: string }>;
  const row = page.locator('.crate-row');
  const sleeves = page.getByTestId('crate').locator('.crate-sleeve');
  await expect(sleeves).toHaveCount(releases.length);
  await expect(page.getByTestId('crate').locator('[data-testid="card-pp-first-pulse"]')).toHaveCount(0);
  await row.hover();
  await page.mouse.wheel(0, 600);
  await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(300);
  await page.getByTestId('divider-House').click();
  await expect(sleeves).toHaveCount(releases.filter((r) => r.genre === 'House').length);
  // Link-only records offer a preview and a purchase, never a deck.
  const first = sleeves.first();
  await expect(first.getByRole('button', { name: /to Deck/ })).toHaveCount(0);
  await expect(first.locator('.sleeve-art')).toHaveAttribute('draggable', 'false');
  await first.hover();
  await first.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByTestId('crate-preview').locator('iframe')).toHaveAttribute('src', /^https:\/\/bandcamp\.com\/EmbeddedPlayer\/album=\d+\//);
  await page.getByTestId('divider-House').click();
  await expect(sleeves).toHaveCount(releases.length);
});
