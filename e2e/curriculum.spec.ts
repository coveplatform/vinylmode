import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { onNextKick, probe } from './helpers';

async function openLesson(page: Page, id: string) {
  await page.goto('/?e2e');
  await page.evaluate(() => localStorage.setItem('vinyl-settings', JSON.stringify({ state: { welcomed: true }, version: 0 })));
  await page.goto('/?e2e');
  await page.getByTestId('nav-academy').click();
  await page.getByTestId(`lesson-${id}`).click();
  await page.getByTestId('lesson-start').click();
  await expect.poll(() => probe(page, (v) => v.phase()), { timeout: 20000 }).toBe('running');
}

async function correctPhase(page: Page, targetMs = 14) {
  const ms = (await probe(page, (v) => v.phaseMs())) ?? 0;
  if (Math.abs(ms) <= targetMs) {
    await page.waitForTimeout(100);
    return;
  }
  const key = ms > 0 ? 'o' : 'p';
  await page.keyboard.down(key);
  await page.waitForTimeout(Math.min(500, Math.max(35, Math.abs(ms) / 0.035 / 1.1)));
  await page.keyboard.up(key);
  await page.waitForTimeout(200);
}

async function matchTempo(page: Page) {
  const diff = (await probe(page, (v) => v.tempoDiff()))!;
  const pitch = (await probe(page, (v) => v.deck('B'))).pitch;
  await probe(page, (v, a) => v.setPitch('B', Number(a)), String(pitch - (diff / 124) * 100));
}

async function until(done: () => Promise<boolean>, step: () => Promise<void>, ms: number) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline && !(await done())) await step();
}

const resultShown = (page: Page) => page.getByTestId('lesson-result').count().then((n) => n > 0);

/** Milliseconds until the next boundary of this many beats on Deck A at 124 BPM. */
const toBoundary = (page: Page, beats: number) =>
  probe(page, (v, a) => {
    const size = Number(a);
    const beat = (v.transport('A').position - 0.4) / (60 / 124);
    return (Math.ceil(beat / size + 1e-6) * size - beat) * (60000 / 124);
  }, String(beats));

test('lesson 2: bars, then phrases', async ({ page }) => {
  test.setTimeout(120000);
  await openLesson(page, 'bars');
  await expect(page.getByTestId('lesson-instruction')).toContainText('Part 1 of 2');
  await page.waitForTimeout(300);
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(Math.max(0, (await toBoundary(page, 4)) - 15));
    await page.keyboard.press(' ');
    await page.waitForTimeout(600);
  }
  await expect(page.getByTestId('lesson-instruction')).toContainText('Part 2 of 2', { timeout: 6000 });
  await page.waitForTimeout(400);
  for (let i = 0; i < 2; i++) {
    await page.waitForTimeout(Math.max(0, (await toBoundary(page, 32)) - 15));
    await page.keyboard.press(' ');
    await page.waitForTimeout(600);
  }
  await expect(page.getByTestId('lesson-result')).toContainText('Passed', { timeout: 6000 });
});

test('lesson 6: faster or slower, by ear', async ({ page }) => {
  await openLesson(page, 'faster-slower');
  await expect(page.getByTestId('phase-meter')).toHaveCount(0);
  await expect(page.getByTestId('bpm-A')).toHaveCount(0);
  for (let i = 0; i < 5; i++) {
    await expect(page.getByTestId('answer-faster')).toBeVisible();
    await page.waitForTimeout(350);
    const diff = (await probe(page, (v) => v.tempoDiff()))!;
    await page.getByTestId(diff > 0 ? 'answer-faster' : 'answer-slower').click();
    await page.getByTestId('answer-next').click();
    await page.waitForTimeout(250);
  }
  await expect(page.getByTestId('lesson-result')).toContainText('Passed');
});

test('lesson 8: bracketing needs real overshoots', async ({ page }) => {
  await openLesson(page, 'bracket');
  await page.waitForTimeout(300);
  await expect(page.getByTestId('lesson-instruction')).toContainText('Push its pitch fader up');
  const setTempo = (delta: number) => probe(page, (v, a) => v.setPitch('B', Number(a)), String(delta));
  // Pitch that lands exactly on the reference, whichever pair was dealt.
  const pitch = (await probe(page, (v) => v.deck('B'))).pitch;
  const diff = (await probe(page, (v) => v.tempoDiff()))!;
  const reference = (await probe(page, (v) => v.referenceBpm()))!;
  const base = ((1 + pitch / 100) * (reference / (reference + diff)) - 1) * 100;
  expect(await probe(page, (v) => v.deck('A').title)).not.toBeNull();
  for (const offset of [2, -1, 0.5]) {
    await setTempo(base + offset);
    await page.waitForTimeout(500);
  }
  await expect(page.getByTestId('lesson-status')).toContainText('3 of 3');
  await setTempo(base);
  await until(() => resultShown(page), () => correctPhase(page), 25000);
  await expect(page.getByTestId('lesson-result')).toContainText('Passed');
  await expect(page.getByTestId('lesson-result')).toContainText('smaller than the last');
});

test('lesson 8: each attempt deals a different pair of records', async ({ page }) => {
  test.setTimeout(150000);
  await openLesson(page, 'bracket');
  const seen = new Set<string>();
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(300);
    const a = (await probe(page, (v) => v.deck('A').title))!;
    const b = (await probe(page, (v) => v.deck('B').title))!;
    expect(a).not.toBe(b);
    expect(seen.has(a)).toBe(false);
    expect(seen.has(b)).toBe(false);
    seen.add(a);
    seen.add(b);
    await page.getByTestId('lesson-leave').click();
    await page.getByTestId('lesson-bracket').click();
    await page.getByTestId('lesson-start').click();
    await expect.poll(() => probe(page, (v) => v.phase()), { timeout: 20000 }).toBe('running');
  }
  expect(seen.size).toBe(8);
});

test('lesson 9: holds 16 then 32 bars', async ({ page }) => {
  test.setTimeout(170000);
  await openLesson(page, 'hold');
  await page.waitForTimeout(300);
  await matchTempo(page);
  const part2 = async () => (await page.getByTestId('lesson-instruction').innerText()).includes('Part 2');
  await until(part2, () => correctPhase(page), 50000);
  await expect(page.getByTestId('lesson-instruction')).toContainText('Part 2 of 2');
  await page.waitForTimeout(400);
  await matchTempo(page);
  await until(() => resultShown(page), () => correctPhase(page, 10), 90000);
  await expect(page.getByTestId('lesson-result')).toContainText('Passed');
});

test('lesson 10: phrase release rejects a wrong bar', async ({ page }) => {
  test.setTimeout(120000);
  await openLesson(page, 'phrasing');
  await page.waitForTimeout(300);
  // A kick-accurate release, but a whole bar before the phrase starts.
  await page.waitForTimeout((await toBoundary(page, 32)) - (60000 / 124) * 4 - 40);
  await page.keyboard.press(' ');
  await expect(page.getByTestId('lesson-instruction')).toContainText('too early', { timeout: 2000 });
  await page.waitForTimeout(2800);

  for (const bars of [16, 32]) {
    await expect(page.getByTestId('release-pad')).toBeVisible({ timeout: 5000 });
    await page.waitForTimeout(300);
    await page.waitForTimeout((await toBoundary(page, bars * 4)) - 40);
    await page.keyboard.press(' ');
    await page.waitForTimeout(3100);
  }
  await expect(page.getByTestId('lesson-result')).toContainText('2 of 3', { timeout: 6000 });
  await expect(page.getByTestId('lesson-result')).toContainText('Passed');
});

test('challenge caps hints and advanced exercises open', async ({ page }) => {
  await page.goto('/?e2e');
  await page.evaluate(() => localStorage.setItem('vinyl-settings', JSON.stringify({ state: { welcomed: true }, version: 0 })));
  await page.goto('/?e2e');
  await page.getByTestId('nav-academy').click();
  await page.getByTestId('challenge-intermediate').click();
  await page.getByTestId('lesson-start').click();
  await expect.poll(() => probe(page, (v) => v.phase()), { timeout: 20000 }).toBe('running');
  await onNextKick(page, 40, async () => {
    await page.keyboard.press(' ');
  });
  await page.waitForTimeout(300);
  await page.getByTestId('hint-button').click();
  await page.getByTestId('hint-button').click();
  await expect(page.getByTestId('hint-button')).toBeDisabled();
  await expect(page.getByTestId('hint-text').locator('dl')).toHaveCount(0);
  await page.getByTestId('lesson-leave').click();
  for (const id of ['adv-wide', 'adv-syncopated', 'adv-breaks', 'adv-ambiguous', 'adv-sparse']) {
    await page.getByTestId(`lesson-${id}`).click();
    await page.getByTestId('lesson-start').click();
    await expect.poll(() => probe(page, (v) => v.phase()), { timeout: 20000 }).toBe('running');
    await page.getByTestId('lesson-leave').click();
  }
});
