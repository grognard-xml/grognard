#!/usr/bin/env node
/**
 * Build the signed pacman repository (the Arch analogue of build-apt-repo.mjs).
 *
 * Must run on Arch Linux (makepkg, repo-add), NOT as root - CI runs it in an
 * archlinux container as an unprivileged user. It repackages the official
 * Grognard-linux-<version>-x64.tar.gz release assets using
 * packaging/arch/grognard-bin/PKGBUILD, stamped with the release version, so
 * the repository package is byte-for-byte the same recipe as the AUR one.
 *
 *   node scripts/build-arch-repo.mjs \
 *     --input release-assets/tarballs --version v0.1.1-beta.11 \
 *     --output release-publish/arch --gpg-key <id> [--gpg-home <dir>]
 *
 * Output (flat; CI uploads it to the rolling `arch-repo` GitHub release, which
 * pacman uses as `Server`; Pages is too small to host the packages):
 *   grognard.db[.sig]  grognard.files[.sig]  (+ the .tar.zst originals)
 *   grognard-bin-<ver>-1-x86_64.pkg.tar.zst[.sig]
 * (db/files are real copies of the .tar.zst, not symlinks: Pages rejects
 * symlinks.) Like the apt repo, only the packages of the given release are
 * published - there is no accumulated history.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { parseVersion } from '../packaging/arch/version.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const archDir = path.join(root, 'packaging/arch');
const REPO_NAME = 'grognard';

// Arch Linux is x86_64 only (aarch64 is the separate Arch Linux ARM project).
const ARCHES = [{ carch: 'x86_64', suffix: 'x64' }];

function parseArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`);
      i += 1;
      return value;
    };
    switch (arg) {
      case '--input':
        options.input = next();
        break;
      case '--output':
        options.output = next();
        break;
      case '--version':
        options.version = next();
        break;
      case '--gpg-key':
        options.gpgKey = next();
        break;
      case '--gpg-home':
        options.gpgHome = next();
        break;
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }
  for (const key of ['input', 'output', 'version']) {
    if (!options[key]) throw new Error(`Missing required --${key}`);
  }
  return options;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `${[command, ...args].join(' ')} failed:\n${result.stderr?.trim() ?? ''}\n${result.stdout?.trim() ?? ''}`,
    );
  }
  return result.stdout ?? '';
}

const exists = (p) =>
  fs.access(p).then(
    () => true,
    () => false,
  );

function signFile(options, file) {
  const args = ['--batch', '--yes', '--pinentry-mode', 'loopback'];
  if (options.gpgHome) args.push('--homedir', options.gpgHome);
  if (process.env.APT_GPG_PASSPHRASE) args.push('--passphrase', process.env.APT_GPG_PASSPHRASE);
  // pacman wants a BINARY detached signature named <file>.sig (no --armor).
  run('gpg', [
    ...args,
    '--local-user',
    options.gpgKey,
    '--detach-sign',
    '--output',
    `${file}.sig`,
    file,
  ]);
}

async function main() {
  if (process.getuid?.() === 0) {
    throw new Error('makepkg refuses to run as root; run this as an unprivileged user.');
  }
  const options = parseArgs(process.argv.slice(2));
  const { upver, pkgver } = parseVersion(options.version);
  const inputDir = path.resolve(options.input);
  const outputDir = path.resolve(options.output);
  await fs.rm(outputDir, { recursive: true, force: true });

  const work = await fs.mkdtemp(path.join(process.env.RUNNER_TEMP ?? '/tmp', 'arch-repo-'));
  let built = 0;

  for (const { carch, suffix } of ARCHES) {
    const tarball = `Grognard-linux-${upver}-${suffix}.tar.gz`;
    if (!(await exists(path.join(inputDir, tarball)))) {
      console.warn(`skip ${carch}: ${tarball} not found in ${inputDir}`);
      continue;
    }

    const stage = path.join(work, carch);
    const pkgdest = outputDir;
    await fs.mkdir(stage, { recursive: true });
    await fs.mkdir(pkgdest, { recursive: true });

    // Stage a PKGBUILD stamped from the release tag (never trust the
    // checked-in pkgver to be current) with every source pre-placed so
    // makepkg downloads nothing; checksums are verified against the
    // release's SHA256SUMS by the workflow before this script runs.
    let pkgbuild = await fs.readFile(path.join(archDir, 'grognard-bin/PKGBUILD'), 'utf8');
    pkgbuild = pkgbuild
      .replace(/^pkgver=.*$/m, `pkgver=${pkgver}`)
      .replace(/^pkgrel=.*$/m, 'pkgrel=1');
    await fs.writeFile(path.join(stage, 'PKGBUILD'), pkgbuild);
    await fs.copyFile(path.join(inputDir, tarball), path.join(stage, tarball));
    await fs.copyFile(path.join(root, 'LICENSE'), path.join(stage, `LICENSE-${pkgver}`));
    await fs.copyFile(path.join(archDir, 'grognard.desktop'), path.join(stage, 'grognard.desktop'));

    console.log(`makepkg ${carch}`);
    run('makepkg', ['--nodeps', '--skipchecksums', '--force', '--noconfirm'], {
      cwd: stage,
      env: {
        ...process.env,
        SRCDEST: stage,
        PKGDEST: pkgdest,
        BUILDDIR: path.join(stage, 'build'),
      },
    });

    const packages = (await fs.readdir(pkgdest)).filter((f) => f.endsWith('.pkg.tar.zst'));
    if (packages.length !== 1) {
      throw new Error(`expected one package for ${carch}, found: ${packages.join(', ') || 'none'}`);
    }
    const arches = run('bsdtar', ['-xOf', path.join(pkgdest, packages[0]), '.PKGINFO'])
      .split('\n')
      .find((l) => l.startsWith('arch = '));
    if (arches !== `arch = ${carch}`) {
      throw new Error(`${packages[0]}: wrong architecture (${arches})`);
    }

    run('repo-add', [
      path.join(pkgdest, `${REPO_NAME}.db.tar.zst`),
      path.join(pkgdest, packages[0]),
    ]);

    // repo-add leaves grognard.db -> grognard.db.tar.zst symlinks; pacman
    // fetches "grognard.db", so publish real copies.
    for (const kind of ['db', 'files']) {
      const link = path.join(pkgdest, `${REPO_NAME}.${kind}`);
      await fs.rm(link, { force: true });
      await fs.copyFile(path.join(pkgdest, `${REPO_NAME}.${kind}.tar.zst`), link);
    }
    for (const f of await fs.readdir(pkgdest)) {
      if (f.endsWith('.old') || f.endsWith('.old.sig')) await fs.rm(path.join(pkgdest, f));
    }

    const listing = run('bsdtar', ['-tf', path.join(pkgdest, `${REPO_NAME}.db`)]);
    if (!listing.includes(`grognard-bin-${pkgver}-1/`)) {
      throw new Error(`${carch} database is missing grognard-bin ${pkgver}:\n${listing}`);
    }

    if (options.gpgKey) {
      for (const f of [
        packages[0],
        `${REPO_NAME}.db`,
        `${REPO_NAME}.db.tar.zst`,
        `${REPO_NAME}.files`,
        `${REPO_NAME}.files.tar.zst`,
      ]) {
        signFile(options, path.join(pkgdest, f));
      }
    }
    built += 1;
  }

  await fs.rm(work, { recursive: true, force: true });
  if (built === 0) throw new Error(`No Linux tarballs for ${upver} found in ${inputDir}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
