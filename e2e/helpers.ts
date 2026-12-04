import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

type Transport = {
  position: number;
  recordSpeed: number;
  platterSpeed: number;
  platterRevolutions: number;
  recordRevolutions: number;
  held: boolean;
};

export type Probe = {
  state(): string;
  transport(id: string): Transport;
  deck(id: string): { title: string | null; pitch: number; motorOn: boolean };
  masterLevel(): number;
  channelLevel(id: string): number;
  bandLevel(id: string, range: string): number;
  phaseMs(): number | null;
  tempoDiff(): number | null;
  referenceBpm(): number | null;
  msToNextBeat(): number | null;
  phase(): string;
  setPitch(id: string, pitch: number): void;
  load(id: string, trackId: string): Promise<boolean>;
};

export const probe = <T>(page: Page, fn: (v: Probe, arg: string) => T, arg = ''): Promise<T> =>
  page.evaluate(
    ([source, a]) => new Function('v', 'a', `return (${source})(v, a)`)((window as unknown as { __vinyl: unknown }).__vinyl, a) as T,
    [fn.toString(), arg],
  ) as Promise<T>;

export const transport = (page: Page, id: string) => probe(page, (v, a) => v.transport(a), id);

export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('bandcamp')) errors.push(m.text());
  });
  return errors;
}

/** Puts any record on a deck. The crate only offers imports, so lessons' records go through here. */
export const loadDeck = (page: Page, id: string, trackId: string) =>
  page.evaluate(([d, t]) => (window as unknown as { __vinyl: Probe }).__vinyl.load(d, t), [id, trackId]);

/** Fresh app with first-run skipped and two known records on the decks. */
export async function openBooth(page: Page, a = 'pp-first-pulse', b = 'pp-second-pulse') {
  await page.goto('/?e2e');
  await page.evaluate(() => localStorage.setItem('vinyl-settings', JSON.stringify({ state: { welcomed: true }, version: 0 })));
  await page.goto('/?e2e');
  // A real press lets the browser start audio.
  await page.locator('.brand').click();
  await loadDeck(page, 'A', a);
  await loadDeck(page, 'B', b);
  await expect(page.getByTestId('title-A')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('title-B')).toBeVisible({ timeout: 20000 });
}

export async function startDeck(page: Page, id: string) {
  await page.getByTestId(`start-${id}`).click();
  await expect.poll(() => transport(page, id).then((t) => t.platterSpeed), { timeout: 5000 }).toBeGreaterThan(0.99);
}

/** Peak-held RMS over a short window, so that gaps between kicks do not fool it. */
export async function level(page: Page, read: (v: Probe, arg: string) => number, arg = ''): Promise<number> {
  let peak = 0;
  for (let i = 0; i < 14; i++) {
    peak = Math.max(peak, await probe(page, read, arg));
    await page.waitForTimeout(40);
  }
  return peak;
}

/** Waits for a Deck A kick and runs the action just ahead of it. */
export async function onNextKick(page: Page, leadMs: number, action: () => Promise<void>) {
  for (;;) {
    const ms = (await probe(page, (v) => v.msToNextBeat())) ?? 0;
    if (ms > leadMs + 25) {
      await page.waitForTimeout(ms - leadMs - 20);
      await action();
      return;
    }
    await page.waitForTimeout(ms + 10);
  }
}
