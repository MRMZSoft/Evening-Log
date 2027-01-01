#!/usr/bin/env node
/**
 * Deterministic release-readiness checker for MRMZSoft/Evening-Log.
 * Usage:
 *   node .agents/skills/evening-log-release/scripts/check_release_ready.mjs
 *   node .agents/skills/evening-log-release/scripts/check_release_ready.mjs --quick
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../..');
const quickMode = process.argv.includes('--quick');

const failures = [];
const warnings = [];

function pass(msg) {
  console.log(`[PASS] ${msg}`);
}

function fail(msg) {
  failures.push(msg);
  console.error(`[FAIL] ${msg}`);
}

function warn(msg) {
  warnings.push(msg);
  console.warn(`[WARN] ${msg}`);
}

function readText(relPath) {
  return fs.readFileSync(path.join(repoRoot, relPath), 'utf8');
}

function runCmd(cmd, label) {
  try {
    execSync(cmd, { cwd: repoRoot, stdio: 'pipe', encoding: 'utf8' });
    pass(label);
    return true;
  } catch (err) {
    const out = [err.stdout, err.stderr].filter(Boolean).join('\n').trim();
    fail(`${label}\n${out.slice(-1200)}`);
    return false;
  }
}

// 1. Version alignment: package.json <-> android/app/build.gradle <-> CHANGELOG.md
const pkg = JSON.parse(readText('package.json'));
const pkgVersion = String(pkg.version || '').trim();
if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(pkgVersion)) {
  fail(`Invalid package.json version: "${pkgVersion}"`);
} else {
  pass(`package.json version = ${pkgVersion}`);
}

const buildGradle = readText('android/app/build.gradle');
const versionNameMatch = buildGradle.match(/versionName\s+["']([^"']+)["']/);
const versionCodeMatch = buildGradle.match(/versionCode\s+(\d+)/);

if (!versionNameMatch) {
  fail('Could not find versionName in android/app/build.gradle');
} else if (versionNameMatch[1] !== pkgVersion) {
  fail(`Version mismatch: package.json (${pkgVersion}) != build.gradle versionName (${versionNameMatch[1]})`);
} else {
  pass(`android/app/build.gradle versionName = ${versionNameMatch[1]}`);
}

if (!versionCodeMatch || Number(versionCodeMatch[1]) < 1) {
  fail('Could not find a positive integer versionCode in android/app/build.gradle');
} else {
  pass(`android/app/build.gradle versionCode = ${versionCodeMatch[1]}`);
}

const changelog = readText('CHANGELOG.md');
const escapedVersion = pkgVersion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
if (!new RegExp(`^##\\s+\\[${escapedVersion}\\]`, 'm').test(changelog)) {
  fail(`CHANGELOG.md is missing heading "## [${pkgVersion}]"`);
} else {
  pass(`CHANGELOG.md contains section "## [${pkgVersion}]"`);
}

// 2. Android privacy & R8 guardrails
const manifest = readText('android/app/src/main/AndroidManifest.xml');
if (!manifest.includes('android:allowBackup="false"')) {
  fail('AndroidManifest.xml must keep android:allowBackup="false"');
} else {
  pass('AndroidManifest.xml keeps android:allowBackup="false"');
}
if (!manifest.includes('android:dataExtractionRules="@xml/data_extraction_rules"')) {
  fail('AndroidManifest.xml is missing dataExtractionRules');
} else {
  pass('AndroidManifest.xml configures dataExtractionRules');
}

// 3. Stale retired domain check (sslip.io / 56-69-19-212) in tracked project docs & src
const scanTargets = ['README.md', 'CHANGELOG.md', 'docs', 'src'];
const staleHits = [];
function scanForStaleUrl(relPath) {
  const full = path.join(repoRoot, relPath);
  if (!fs.existsSync(full)) return;
  const stat = fs.statSync(full);
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(full)) {
      scanForStaleUrl(path.join(relPath, entry));
    }
    return;
  }
  if (!/\.(md|js|jsx|json|html|css|yml|yaml)$/i.test(relPath)) return;
  const content = fs.readFileSync(full, 'utf8');
  if (/sslip\.io|56-69-19-212/i.test(content)) {
    staleHits.push(relPath);
  }
}
scanTargets.forEach(scanForStaleUrl);
if (staleHits.length > 0) {
  fail(`Retired sslip.io URL still referenced in: ${staleHits.join(', ')}`);
} else {
  pass('No retired sslip.io URLs found in docs/src');
}

// 4. Secret leak check: ensure no keystore/properties files are tracked by git
try {
  const tracked = execSync('git ls-files', { cwd: repoRoot, encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);
  const leaked = tracked.filter((f) =>
    /(^|\/)(.*\.keystore|.*\.jks|keystore\.properties|\.env(\..+)?)$/i.test(f)
  );
  if (leaked.length > 0) {
    fail(`Sensitive signing/env files tracked in git: ${leaked.join(', ')}`);
  } else {
    pass('No signing keystores or secret properties tracked in git');
  }
} catch {
  warn('Skipped git ls-files secret check (git unavailable)');
}

// 5. Full lint (0 warnings), unit tests, and production build unless --quick
if (!quickMode) {
  runCmd('npx eslint src --max-warnings=0', 'ESLint (0 errors, 0 warnings)');
  runCmd('npm test', 'Vitest unit tests');
  runCmd('npm run build', 'Vite production & PWA build');
} else {
  console.log('[SKIP] --quick enabled: skipped eslint / vitest / build');
}

console.log('');
if (failures.length > 0) {
  console.error(`Release readiness check FAILED (${failures.length} error(s), ${warnings.length} warning(s)).`);
  process.exit(1);
}
console.log(`Release readiness check PASSED (${warnings.length} warning(s)).`);
