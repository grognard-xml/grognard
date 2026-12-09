#!/usr/bin/env node
/**
 * Bump packaging/arch/grognard-bin (and the local PKGBUILD) for a release.
 *
 * Normal releases need NOTHING from this script: CI (publish-apt.yml's
 * arch-repo job) stamps the version from the release tag when it builds the
 * pacman repository. Use this only to keep the in-repo PKGBUILDs current for
 * AUR / local builds:
 *
 *   node packaging/arch/bump_version.mjs 0.1.1-beta.11
 *
 * After the GitHub release is published (assets live), fill AUR checksums:
 *
 *   node packaging/arch/bump_version.mjs 0.1.1-beta.11 --checksums
 *
 * Then on Arch: `cd packaging/arch/grognard-bin && makepkg --printsrcinfo > .SRCINFO`
 * and push PKGBUILD + .SRCINFO to the AUR repo.
 *
 * With no version argument, the version of apps/desktop/package.json is used.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { parseVersion } from './version.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pkgbuildPath = path.join(root, 'packaging/arch/grognard-bin/PKGBUILD');
const localPkgbuildPath = path.join(root, 'packaging/arch/PKGBUILD');

const args = process.argv.slice(2);
const fillChecksums = args.includes('--checksums');
const versionArg =
  args.find((a) => !a.startsWith('--')) ??
  JSON.parse(await readFile(path.join(root, 'apps/desktop/package.json'), 'utf8')).version;

const { upver, pkgver } = parseVersion(versionArg);

const setLine = (text, pattern, line, label) => {
  let count = 0;
  const next = text.replace(pattern, () => {
    count += 1;
    return line;
  });
  if (count !== 1) {
    throw new Error(`${label}: expected one line matching ${pattern}, got ${count}`);
  }
  return next;
};

const arrayLiteral = (name, values) => {
  const indent = `\n${' '.repeat(name.length + 2)}`;
  return `${name}=(${indent}${values.map((v) => `'${v}'`).join(indent)})`;
};

const bumpPkgbuild = async (filePath, { withSources }) => {
  let text = await readFile(filePath, 'utf8');
  text = setLine(text, /^pkgver=.*$/m, `pkgver=${pkgver}`, filePath);
  text = setLine(text, /^pkgrel=.*$/m, 'pkgrel=1', filePath);
  if (withSources) {
    text = text.replace(/^(sha256sums(?:_\w+)?)=\(([^)]*)\)/gm, (_full, name, body) => {
      const count = body
        .split(/\s+/)
        .map((s) => s.replaceAll("'", '').trim())
        .filter(Boolean).length;
      return arrayLiteral(
        name,
        Array.from({ length: count }, () => 'SKIP'),
      );
    });
  }
  await writeFile(filePath, text);
};

// Expand a source array the way makepkg would after sourcing the PKGBUILD.
// This executes the PKGBUILD in bash - it is our own file, but never point
// this script at one you have not read.
const sourcesFromPkgbuild = (name) => {
  const result = spawnSync(
    'bash',
    ['-c', `source "$1"; printf '%s\\n' "\${${name}[@]}"`, '-', pkgbuildPath],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(result.stderr || `failed to expand ${name}`);
  }
  return result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((entry) => entry.split('::').at(-1));
};

const sha256Url = async (url, cache) => {
  if (cache.has(url)) return cache.get(url);
  process.stdout.write(`  ${url}\n`);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  const digest = createHash('sha256');
  for await (const chunk of response.body) {
    digest.update(chunk);
  }
  const hex = digest.digest('hex');
  cache.set(url, hex);
  return hex;
};

const fillPkgbuildChecksums = async () => {
  let text = await readFile(pkgbuildPath, 'utf8');
  if (!text.includes(`\npkgver=${pkgver}\n`)) {
    throw new Error(`${pkgbuildPath} is not at pkgver=${pkgver}; bump first`);
  }
  const cache = new Map();
  for (const name of ['source', 'source_x86_64']) {
    const sumsName = name.replace(/^source/, 'sha256sums');
    if (!new RegExp(`^${sumsName}=`, 'm').test(text)) continue;
    const sums = [];
    for (const url of sourcesFromPkgbuild(name)) {
      sums.push(await sha256Url(url, cache));
    }
    text = text.replace(new RegExp(`^${sumsName}=\\([^)]*\\)`, 'm'), () =>
      arrayLiteral(sumsName, sums),
    );
  }
  await writeFile(pkgbuildPath, text);
};

if (fillChecksums) {
  process.stdout.write(`Filling checksums for ${pkgver} (tag v${upver})\n`);
  await fillPkgbuildChecksums();
  process.stdout.write(`Updated ${pkgbuildPath}\n`);
} else {
  process.stdout.write(`Setting pkgver=${pkgver} (tag v${upver})\n`);
  await bumpPkgbuild(pkgbuildPath, { withSources: true });
  await bumpPkgbuild(localPkgbuildPath, { withSources: false });
  process.stdout.write(`Updated ${pkgbuildPath}\nUpdated ${localPkgbuildPath}\n`);
  process.stdout.write(
    `\nAfter the release assets are published, run:\n` +
      `  node packaging/arch/bump_version.mjs ${upver} --checksums\n`,
  );
}
