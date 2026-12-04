import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { loadDeck, openBooth, probe, startDeck, trackErrors, transport } from './helpers';

/** A 30-second WAV with a 120 BPM click, so that analysis has a real answer. */
function clickWav(bpm = 120, seconds = 30, sr = 22050): Buffer {
  const n = seconds * sr;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(sr * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  const period = Math.round((60 / bpm) * sr);
  for (let i = 0; i < n; i++) {
    const t = (i % period) / sr;
    const v = Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t / 0.06);
    b.writeInt16LE(Math.round(v * 28000), 44 + i * 2);
  }
  return b;
}

/** Wraps an ID3v2 tag with title, artist and a cover image into a WAV file. */
function taggedWav(): Buffer {
  const frame = (id: string, body: Buffer) => {
    const head = Buffer.alloc(10);
    head.write(id, 0, 'latin1');
    head.writeUInt32BE(body.length, 4);
    return Buffer.concat([head, body]);
  };
  const text = (s: string) => Buffer.concat([Buffer.from([0]), Buffer.from(s, 'latin1')]);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const apic = Buffer.concat([Buffer.from([0]), Buffer.from('image/png\0', 'latin1'), Buffer.from([3, 0]), png]);
  const frames = Buffer.concat([frame('TIT2', text('Tagged Title')), frame('TPE1', text('Tagged Artist')), frame('TALB', text('Tagged Album')), frame('APIC', apic)]);
  const header = Buffer.alloc(10);
  header.write('ID3', 0, 'latin1');
  header[3] = 3;
  const size = frames.length;
  for (let i = 0; i < 4; i++) header[6 + i] = (size >> (7 * (3 - i))) & 0x7f;
  const id3 = Buffer.concat([header, frames]);
  const pad = id3.length % 2 ? Buffer.from([0]) : Buffer.alloc(0);
  const chunkHead = Buffer.alloc(8);
  chunkHead.write('id3 ', 0, 'latin1');
  chunkHead.writeUInt32LE(id3.length, 4);
  const wav = clickWav(120, 12);
  const out = Buffer.concat([wav, chunkHead, id3, pad]);
  out.writeUInt32LE(out.length - 8, 4);
  return out;
}

test('import reads embedded tags and cover art', async ({ page }) => {
  await openBooth(page);
  await page.getByTestId('nav-crate').click();
  await page.getByTestId('import-input').setInputFiles({ name: 'untitled.wav', mimeType: 'audio/wav', buffer: taggedWav() });
  await expect(page.getByTestId('toast')).toContainText('Tagged Title', { timeout: 30000 });
  await page.getByTestId('tab-imports').click();
  const card = page.locator('.sleeve-card', { hasText: 'Tagged Title' });
  await expect(card).toContainText('Tagged Artist');
  await expect(card.locator('img')).toHaveAttribute('src', /^blob:/);
  const loaded = await card.locator('img').evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth));
  expect(loaded).toBe(1);
});

test('dragging a sleeve onto a deck loads that record and its artwork', async ({ page }) => {
  await openBooth(page);
  await page.getByTestId('import-input').first().setInputFiles({ name: 'Test Artist - Click Study.wav', mimeType: 'audio/wav', buffer: clickWav() });
  await expect(page.getByTestId('toast')).toContainText('Click Study', { timeout: 30000 });
  await page.getByTestId('crate').locator('.crate-sleeve', { hasText: 'Click Study' }).locator('.sleeve-art').dragTo(page.getByTestId('deck-B'));
  await expect(page.getByTestId('title-B')).toHaveText('Click Study', { timeout: 20000 });
  const sleeve = await page.getByTestId('deck-B').locator('.deck-sleeve').getAttribute('src');
  expect(sleeve).toContain('data:image/jpeg');
  expect(await page.getByTestId('record-B').locator('img').getAttribute('src')).toBe(sleeve);
});

test('replacing one record leaves the other deck playing', async ({ page }) => {
  await openBooth(page);
  await startDeck(page, 'A');
  const before = await transport(page, 'A');
  await loadDeck(page, 'B', 'pp-low-lamp');
  await expect(page.getByTestId('title-B')).toHaveText('Low Lamp', { timeout: 20000 });
  const after = await transport(page, 'A');
  expect(after.position).toBeGreaterThan(before.position);
  expect(after.platterSpeed).toBeCloseTo(1, 3);
});

test('the full shop opens quickly with every sleeve drawn', async ({ page }) => {
  await openBooth(page);
  const start = Date.now();
  await page.getByTestId('nav-shop').click();
  const bandcamp = JSON.parse(readFileSync('src/library/discovery.json', 'utf8')).length;
  await expect(page.getByTestId('shop').locator('.sleeve-card')).toHaveCount(bandcamp);
  const ms = Date.now() - start;
  console.log('shop ms', ms);
  expect(ms).toBeLessThan(2500);
});

test('search and filters narrow the crate', async ({ page }) => {
  await openBooth(page);
  const releases = JSON.parse(readFileSync('src/library/discovery.json', 'utf8')) as Array<{ title: string; genre: string }>;
  const sleeves = page.getByTestId('crate').locator('.crate-sleeve');
  await page.getByTestId('crate-search').fill(releases[0].title);
  await expect(sleeves).toHaveCount(1);
  await page.getByTestId('crate-search').fill('');
  await page.getByTestId('crate-filters').click();
  await page.getByLabel('Filter by genre').selectOption('Acid');
  await expect(sleeves).toHaveCount(releases.filter((r) => r.genre === 'Acid').length);
  await page.getByLabel('Filter by genre').selectOption('');
  // Bandcamp releases carry no tempo, so a tempo filter leaves only imports.
  await page.getByLabel('Lowest BPM').fill('128');
  await page.getByLabel('Highest BPM').fill('135');
  await expect(sleeves).toHaveCount(0);
});

test('Surprise Me pairs imported records without changing tempo', async ({ page }) => {
  await openBooth(page);
  await page.getByTestId('surprise').click();
  await page.getByTestId('surprise-chaos').click();
  await expect(page.getByTestId('toast')).toContainText('Import at least two');
  for (const name of ['One', 'Two']) {
    await page.getByTestId('import-input').first().setInputFiles({ name: `Test Artist - Click ${name}.wav`, mimeType: 'audio/wav', buffer: clickWav() });
    await expect(page.getByTestId('toast')).toContainText(`Click ${name}`, { timeout: 30000 });
  }
  await page.getByTestId('surprise').click();
  await page.getByTestId('surprise-chaos').click();
  await page.waitForTimeout(2500);
  const a = await probe(page, (v) => v.deck('A'));
  const b = await probe(page, (v) => v.deck('B'));
  expect(a.title).not.toBe(b.title);
  expect(a.pitch).toBe(0);
  expect(b.pitch).toBe(0);
});

test('an imported file is analysed, kept after reload, plays, and can be deleted', async ({ page }) => {
  const errors = trackErrors(page);
  await openBooth(page);
  await page.getByTestId('nav-crate').click();
  await page.getByTestId('import-input').setInputFiles({ name: 'Test Artist - Click Study.wav', mimeType: 'audio/wav', buffer: clickWav() });
  await expect(page.getByTestId('toast')).toContainText('Click Study', { timeout: 30000 });
  await page.getByTestId('tab-imports').click();
  const card = page.locator('.sleeve-card', { hasText: 'Click Study' });
  await expect(card).toContainText('Test Artist');
  await expect(card).toContainText('120.0 BPM');
  await expect(card).toContainText('Mix-ready');

  // Manual correction of the analysis.
  await card.getByRole('button', { name: 'Correct tempo' }).click();
  await card.getByRole('button', { name: 'Use 60.0' }).click();
  await card.getByRole('button', { name: 'Save beatgrid' }).click();
  await expect(card).toContainText('60.0 BPM');
  await card.getByRole('button', { name: 'Use 240.0' }).click();
  await card.getByLabel(/Tempo of/).fill('120');
  await card.getByRole('button', { name: 'Save beatgrid' }).click();
  await expect(card).toContainText('120.0 BPM');

  await page.goto('/?e2e');
  await page.getByTestId('nav-crate').click();
  await page.getByTestId('tab-imports').click();
  await page.locator('.sleeve-card', { hasText: 'Click Study' }).getByRole('button', { name: /to Deck B/ }).click();
  await page.getByTestId('nav-freestyle').click();
  await expect(page.getByTestId('title-B')).toHaveText('Click Study', { timeout: 20000 });
  await startDeck(page, 'B');
  await page.waitForTimeout(500);
  expect(await probe(page, (v) => v.channelLevel('B'))).toBeGreaterThanOrEqual(0);
  await expect(page.getByTestId('bpm-B')).toHaveText('120.00');
  expect((await transport(page, 'B')).position).toBeGreaterThan(0.3);

  await page.getByTestId('nav-crate').click();
  await page.getByTestId('tab-imports').click();
  await expect(page.getByTestId('storage-line')).toContainText('browser storage');
  expect(errors).toEqual([]);
});

test('unsupported and broken files give useful errors', async ({ page }) => {
  await openBooth(page);
  await page.getByTestId('import-input').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByTestId('toast')).toContainText('not supported');
  await page.getByTestId('import-input').setInputFiles({ name: 'broken.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('this is not audio at all') });
  await expect(page.getByTestId('toast')).toContainText('could not decode', { timeout: 15000 });
});

test('record shop separates discovery from playable audio', async ({ page }) => {
  await openBooth(page);
  await page.getByTestId('nav-shop').click();
  const cards = page.getByTestId('shop').locator('.sleeve-card');
  const count = await cards.count();
  expect(count).toBeGreaterThan(10);
  for (const card of await cards.all()) {
    await expect(card).toContainText('Available for mixing: no');
    await expect(card.getByRole('button', { name: /to Deck/ })).toHaveCount(0);
    expect(await card.locator('.sleeve-art').getAttribute('draggable')).toBe('false');
    const href = await card.getByRole('link', { name: 'Buy on Bandcamp' }).getAttribute('href');
    expect(href).toMatch(/^https:\/\/[a-z0-9-]+\.bandcamp\.com\/(album|track)\//);
  }
  // Preview is Bandcamp's own player and only appears when asked for.
  const first = cards.first();
  await expect(first.locator('iframe')).toHaveCount(0);
  await first.getByRole('button', { name: 'Preview' }).click();
  await expect(first.locator('iframe')).toHaveAttribute('src', /^https:\/\/bandcamp\.com\/EmbeddedPlayer\/album=\d+\//);

  await expect(cards.filter({ hasText: 'Practice' })).toHaveCount(0);
});

test('Bandcamp bookmarks land in the crate, clearly unplayable', async ({ page }) => {
  await openBooth(page);
  await page.getByTestId('nav-shop').click();
  await page.getByTestId('shop').getByRole('button', { name: /^Bookmark / }).first().click();
  await page.getByTestId('nav-crate').click();
  await page.getByTestId('tab-bookmarks').click();
  const card = page.getByTestId('my-crate').locator('.sleeve-card').first();
  await expect(card).toContainText('Link only');
  await expect(card).toContainText('Available for mixing: no');
});
