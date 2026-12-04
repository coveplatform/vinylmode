import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { onNextKick, openBooth, probe, startDeck, trackErrors } from './helpers';

async function openLesson(page: Page, id: string) {
  await page.goto('/?e2e');
  await page.evaluate(() => localStorage.setItem('vinyl-settings', JSON.stringify({ state: { welcomed: true }, version: 0 })));
  await page.goto('/?e2e');
  await page.getByTestId('nav-academy').click();
  await page.getByTestId(`lesson-${id}`).click();
  await page.getByTestId('lesson-start').click();
  await expect.poll(() => probe(page, (v) => v.phase()), { timeout: 20000 }).toBe('running');
}

/** Closed-loop stand-in for a learner: nudges Deck B by key until the kicks meet. */
async function correctPhase(page: Page, targetMs = 12) {
  const ms = (await probe(page, (v) => v.phaseMs())) ?? 0;
  if (Math.abs(ms) <= targetMs) return false;
  const key = ms > 0 ? 'o' : 'p';
  const hold = Math.min(500, Math.max(35, Math.abs(ms) / 0.035 / 1.1));
  await page.keyboard.down(key);
  await page.waitForTimeout(hold);
  await page.keyboard.up(key);
  await page.waitForTimeout(220);
  return true;
}

test('lesson 1: tapping the beat passes with honest timing', async ({ page }) => {
  const errors = trackErrors(page);
  await openLesson(page, 'beat');
  await page.waitForTimeout(600);
  await expect(page.getByTestId('tap-pad')).toBeVisible();
  // Off-beat taps are counted as misses.
  for (let i = 0; i < 16; i++) {
    await onNextKick(page, 0, async () => {
      await page.keyboard.press(' ');
    });
    await page.waitForTimeout(120);
  }
  await expect(page.getByTestId('lesson-result')).toContainText(/Passed|Not yet/, { timeout: 8000 });
  await expect(page.getByTestId('lesson-result')).toContainText('Timing');
  await expect(page.getByTestId('lesson-score')).toHaveText(/\d+/);
  await expect(page.getByTestId('lesson-result')).toContainText('Passed');
  await expect(page.getByTestId('lesson-next')).toContainText('Counting bars');
  expect(errors).toEqual([]);
});

test('lesson 3: identifying faster, slower and phase with feedback', async ({ page }) => {
  await openLesson(page, 'two-records');
  await expect(page.getByTestId('phase-meter')).toBeVisible();
  for (let round = 0; round < 4; round++) {
    await expect(page.getByTestId('answer-faster')).toBeVisible();
    await page.waitForTimeout(400);
    const diff = (await probe(page, (v) => v.tempoDiff()))!;
    const answer = diff > 0.3 ? 'faster' : diff < -0.3 ? 'slower' : 'phase';
    await page.getByTestId(`answer-${answer}`).click();
    await expect(page.getByTestId('lesson-instruction')).toContainText('Correct');
    await page.getByTestId('answer-next').click();
    await page.waitForTimeout(300);
  }
  await expect(page.getByTestId('lesson-result')).toContainText('Passed');
  await expect(page.getByTestId('lesson-result')).toContainText('4 of 4');
});

test('lesson 4: the held record releases on a real kick, with no snapping', async ({ page }) => {
  await openLesson(page, 'cue');
  await page.waitForTimeout(300);
  const held = await probe(page, (v) => v.transport('B'));
  expect(held.held).toBe(true);
  expect(held.platterSpeed).toBeCloseTo(1, 2);
  for (let round = 0; round < 4; round++) {
    await expect(page.getByTestId('release-pad')).toBeVisible({ timeout: 8000 });
    await onNextKick(page, 45, async () => {
      await page.keyboard.press(' ');
    });
    await page.waitForTimeout(3100);
  }
  await expect(page.getByTestId('lesson-result')).toContainText('Release timing', { timeout: 8000 });
});

test('lesson 5: phase lesson refuses until the kicks align, then passes', async ({ page }) => {
  await openLesson(page, 'phase');
  await expect.poll(async () => Math.abs((await probe(page, (v) => v.phaseMs())) ?? 0)).toBeGreaterThan(50);
  // Tempo is already right, and hint text must say phase, never pitch.
  await page.getByTestId('hint-button').click();
  await expect(page.getByTestId('hint-text')).toContainText('not landing together');
  await page.getByTestId('hint-button').click();
  await page.getByTestId('hint-button').click();
  await expect(page.getByTestId('hint-text')).toContainText('leave the pitch fader alone');
  expect((await probe(page, (v) => v.deck('B'))).pitch).toBe(0);
  await expect(page.getByTestId('lesson-result')).toHaveCount(0);

  for (let i = 0; i < 12 && (await correctPhase(page)); i++);
  await expect(page.getByTestId('lesson-result')).toContainText('Passed', { timeout: 20000 });
  await expect(page.getByTestId('lesson-result')).toContainText('Assisted');
  await expect(page.getByTestId('lesson-result')).toContainText('Phase alignment');
  expect((await probe(page, (v) => v.deck('B'))).pitch).toBe(0);
});

test('lesson 7: the pitch fader lesson reports direction, then passes', async ({ page }) => {
  await openLesson(page, 'pitch');
  await page.waitForTimeout(400);
  const fader = page.getByRole('slider', { name: 'Deck B pitch' });
  await expect(fader).toHaveClass(/tour-lit/);
  await expect(page.getByTestId('proximity')).toBeVisible();
  const diff = (await probe(page, (v) => v.tempoDiff()))!;
  expect(Math.abs(diff)).toBeGreaterThan(2);
  const pitch = (await probe(page, (v) => v.deck('B'))).pitch;
  await fader.focus();
  await page.keyboard.press(diff > 0 ? 'ArrowLeft' : 'ArrowRight');
  await page.keyboard.press(diff > 0 ? 'ArrowLeft' : 'ArrowRight');
  await expect(page.getByTestId('lesson-status')).toContainText('Getting closer');
  const correction = -((diff / 124) * 100);
  await probe(page, (v, a) => v.setPitch('B', Number(a)), String(pitch + correction));
  await expect(page.getByTestId('lesson-result')).toContainText('Passed', { timeout: 12000 });
});

test('blind lesson hides numbers and aids, and can still be completed by ear', async ({ page }) => {
  const errors = trackErrors(page);
  await openLesson(page, 'independent');
  await expect(page.getByTestId('bpm-A')).toHaveCount(0);
  await expect(page.getByTestId('bpm-B')).toHaveCount(0);
  await expect(page.getByTestId('pitch-B')).toHaveCount(0);
  await expect(page.getByTestId('phase-meter')).toHaveCount(0);
  await expect(page.getByTestId('hint-panel')).toHaveCount(0);
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(/\d+(\.\d+)? ?BPM/);
  // Walking to the shop mid-lesson must not leak tempos either.
  await page.getByTestId('nav-shop').click();
  expect(await page.locator('body').innerText()).not.toMatch(/\d+(\.\d+)? ?BPM/);
  await page.getByTestId('nav-freestyle').click();
  expect(await page.getByRole('slider', { name: 'Deck B pitch' }).getAttribute('aria-valuetext')).toBe('hidden');

  await onNextKick(page, 40, async () => {
    await page.keyboard.press(' ');
  });
  await expect(page.getByTestId('lesson-instruction')).toContainText('Set the speed by ear', { timeout: 3000 });

  // Learner stand-in: correct speed, then phase, and hold.
  const diff = (await probe(page, (v) => v.tempoDiff()))!;
  const pitch = (await probe(page, (v) => v.deck('B'))).pitch;
  await probe(page, (v, a) => v.setPitch('B', Number(a)), String(pitch - (diff / 125) * 100));
  await expect.poll(() => probe(page, (v) => Math.abs(v.tempoDiff() ?? 9)), { timeout: 4000 }).toBeLessThan(0.15);
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline && !(await page.getByTestId('lesson-result').isVisible())) {
    await correctPhase(page);
    await page.waitForTimeout(150);
  }
  await expect(page.getByTestId('lesson-result')).toBeVisible({ timeout: 8000 });
  await expect(page.getByTestId('lesson-result')).toContainText('Tempo accuracy');
  await expect(page.getByTestId('lesson-result')).toContainText('Passed');
  expect(errors).toEqual([]);
});

test('learners can leave a lesson and keep the decks', async ({ page }) => {
  await openLesson(page, 'phase');
  await page.getByTestId('lesson-leave').click();
  await expect(page.getByTestId('academy')).toBeVisible();
  await page.getByTestId('nav-freestyle').click();
  await expect(page.getByTestId('crate')).toBeVisible();
  await expect(page.getByTestId('title-A')).toBeVisible();
  await expect(page.getByTestId('title-B')).toBeVisible();
});

test('progress survives a reload and guided practice opens', async ({ page }) => {
  await openLesson(page, 'pitch');
  const diff = (await probe(page, (v) => v.tempoDiff()))!;
  const pitch = (await probe(page, (v) => v.deck('B'))).pitch;
  await probe(page, (v, a) => v.setPitch('B', Number(a)), String(pitch - (diff / 124) * 100));
  await expect(page.getByTestId('lesson-result')).toBeVisible({ timeout: 12000 });
  await page.goto('/?e2e');
  await page.getByTestId('nav-academy').click();
  await expect(page.getByTestId('lesson-pitch')).toContainText('Passed');
  await page.getByTestId('lesson-practice-phase').click();
  await page.getByTestId('lesson-start').click();
  await expect.poll(() => probe(page, (v) => v.phase()), { timeout: 20000 }).toBe('running');
  await expect(page.getByTestId('hint-button')).toBeVisible();
  await page.getByTestId('lesson-leave').click();
  await page.getByTestId('challenge-beginner').click();
  await page.getByTestId('lesson-start').click();
  await expect.poll(() => probe(page, (v) => v.phase()), { timeout: 20000 }).toBe('running');
  await expect(page.getByTestId('bpm-B')).toHaveCount(0);
});

test('first launch offers the two routes and the equipment tour', async ({ page }) => {
  await page.goto('/?e2e');
  await expect(page.getByTestId('welcome')).toBeVisible();
  await page.getByTestId('welcome-tour').click();
  await expect(page.getByTestId('tour')).toContainText('Platter and record');
  for (let i = 0; i < 5; i++) await page.getByTestId('tour-next').click();
  await expect(page.getByTestId('tour')).toHaveCount(0);
  await expect(page.getByTestId('deck-A')).toContainText('Import a Bandcamp download');

  await page.evaluate(() => localStorage.clear());
  await page.goto('/?e2e');
  await page.getByTestId('welcome-learn').click();
  await expect(page.getByTestId('lesson-dock')).toContainText('Understanding the beat');
});

test('keyboard shortcuts ignore text fields, and help opens', async ({ page }) => {
  await openBooth(page);
  await page.getByTestId('crate-search').focus();
  await page.keyboard.type('a');
  expect((await probe(page, (v) => v.deck('A'))).motorOn).toBe(false);
  await page.getByTestId('crate-search').fill('');
  await page.locator('body').click({ position: { x: 5, y: 500 } });
  await page.keyboard.press('a');
  await expect.poll(() => probe(page, (v) => v.deck('A').motorOn)).toBe(true);
  await page.keyboard.press('?');
  await expect(page.getByTestId('help')).toContainText('Nudge Deck B forward');
});

test('contextual tips name the control under the pointer', async ({ page }) => {
  await openBooth(page);
  await startDeck(page, 'A');
  await page.getByRole('slider', { name: 'Deck A pitch' }).hover();
  await expect(page.getByTestId('context-tip')).toContainText('Pitch fader');
  await page.getByTestId('start-A').hover();
  await expect(page.getByTestId('context-tip')).toContainText('Start/stop');
});
