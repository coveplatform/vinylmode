// Opens the app in its own Edge or Chrome window with the Bandcamp add-on loaded,
// so nothing has to be installed by hand. The dev server must already be running.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';

const url = process.argv[2] ?? 'http://localhost:5173';
const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
const browsers = ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe'];
const browser = browsers.flatMap((b) => roots.map((r) => resolve(r, b))).find((p) => existsSync(p));

if (!browser) {
  process.stderr.write('Could not find Edge or Chrome. Use the install steps in the app instead.\n');
  process.exit(1);
}

const extension = resolve('extension');
spawn(browser, [
  `--user-data-dir=${resolve('.vinyl-browser')}`,
  `--disable-extensions-except=${extension}`,
  `--load-extension=${extension}`,
  '--no-first-run',
  url,
], { detached: true, stdio: 'ignore' }).unref();
