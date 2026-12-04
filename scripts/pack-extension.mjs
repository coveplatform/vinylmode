// Zips extension/ for the Chrome Web Store: extension-build/vinyl-mode-<version>.zip
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const { version } = JSON.parse(readFileSync(resolve(root, 'extension/manifest.json'), 'utf8'));
const outDir = resolve(root, 'extension-build');
const zip = resolve(outDir, `vinyl-mode-${version}.zip`);
mkdirSync(outDir, { recursive: true });
rmSync(zip, { force: true });

if (process.platform === 'win32') {
  // Windows' own tar writes forward-slash paths; PowerShell's Compress-Archive writes backslashes the Web Store can reject.
  // Named in full: Git for Windows puts a GNU tar earlier on PATH that cannot write zips.
  const tar = resolve(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  // Entries named one by one, so manifest.json sits at the top of the zip with no ./ prefix.
  execFileSync(tar, ['-a', '-c', '-f', zip, '-C', resolve(root, 'extension'), ...readdirSync(resolve(root, 'extension'))], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-r', '-q', zip, '.'], { cwd: resolve(root, 'extension'), stdio: 'inherit' });
}
console.log(`Packed ${zip}`);
