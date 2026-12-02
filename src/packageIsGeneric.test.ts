/**
 * This package will be published on its own. It must not know which app it
 * runs in, what that app stores, or how that app checks a secret.
 *
 * Fails the build if any source file names the app, its domain, or imports a
 * workspace package — comments included, for the same reason
 * recordDatesIsGeneric.test.ts includes them: a library documented in one
 * app's terms teaches the next reader it belongs to that app.
 */
import * as fs from 'fs';
import * as path from 'path';

const SRC = __dirname;
const BANNED = [
  /swakosh/i,
  /myvault(?!\/lock-gate)/i,
  /@myvault\/(?!lock-gate)/,
  /insurance|insurer|policy data|premium|sqlcipher|watermelon/i,
  /\bPIN\b/,
];

const sourceFiles = fs
  .readdirSync(SRC)
  .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f));

describe('lock-gate is app-agnostic', () => {
  it('has source files to check', () => {
    expect(sourceFiles.length).toBeGreaterThan(0);
  });

  it.each(sourceFiles)('%s names no app, domain or workspace package', (file) => {
    const text = fs.readFileSync(path.join(SRC, file), 'utf8');
    const hits = BANNED.filter((re) => re.test(text)).map(String);
    expect(hits).toEqual([]);
  });
});
