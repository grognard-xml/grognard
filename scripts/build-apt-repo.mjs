#!/usr/bin/env node

// Builds a signed FLAT apt repository (no dists/ or pool/ trees):
//
//   Release, InRelease, Release.gpg, Packages, Packages.gz, <every>.deb
//
// all directly in --output. That layout is what lets CI host it as assets of
// a rolling GitHub release (release assets cannot be nested in directories,
// and Pages' 1 GB limit cannot hold the .debs). Clients use:
//
//   deb [arch=<arch> signed-by=<key>] <base-url> ./

import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import zlib from 'node:zlib';

function parseArgs(argv) {
  const options = {
    suite: 'stable',
    origin: 'Grognard',
    label: 'Grognard',
    codename: 'stable',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`Missing value for ${arg}`);
      }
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
      case '--suite':
        options.suite = next();
        break;
      case '--origin':
        options.origin = next();
        break;
      case '--label':
        options.label = next();
        break;
      case '--codename':
        options.codename = next();
        break;
      case '--description':
        options.description = next();
        break;
      case '--gpg-key':
        options.gpgKey = next();
        break;
      case '--gpg-home':
        options.gpgHome = next();
        break;
      case '--export-public-key':
        options.exportPublicKey = next();
        break;
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!options.input) throw new Error('Missing required --input directory');
  if (!options.output) throw new Error('Missing required --output directory');

  return options;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    const stderr = result.stderr?.trim();
    const stdout = result.stdout?.trim();
    throw new Error(
      [command, ...args].join(' ') +
        ` failed${stderr ? `:\n${stderr}` : ''}${stdout ? `\n${stdout}` : ''}`,
    );
  }

  return result.stdout ?? '';
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const inputDir = path.resolve(options.input);
  const outputDir = path.resolve(options.output);

  await fs.access(inputDir);
  await fs.rm(outputDir, { recursive: true, force: true });
  await fs.mkdir(outputDir, { recursive: true });

  const debFiles = (await fs.readdir(inputDir)).filter((file) => file.endsWith('.deb')).sort();
  if (debFiles.length === 0) {
    throw new Error(`No .deb files found in ${inputDir}`);
  }

  const debsByArchitecture = new Map();
  const packageNamesByArchitecture = new Map();
  for (const debFile of debFiles) {
    const sourcePath = path.join(inputDir, debFile);
    const architecture = run('dpkg-deb', ['-f', sourcePath, 'Architecture']).trim();
    const packageName = run('dpkg-deb', ['-f', sourcePath, 'Package']).trim();
    if (!debsByArchitecture.has(architecture)) {
      debsByArchitecture.set(architecture, []);
      packageNamesByArchitecture.set(architecture, new Set());
    }
    debsByArchitecture.get(architecture).push(debFile);
    packageNamesByArchitecture.get(architecture).add(packageName);
    await fs.copyFile(sourcePath, path.join(outputDir, debFile));
  }
  const architectures = Array.from(debsByArchitecture.keys()).sort();

  // Scan each architecture in isolation and concatenate. Our amd64 and arm64
  // builds share the same Package name and Version (only Architecture
  // differs), and dpkg-scanpackages' same-name+version collision guard does
  // not reliably key on architecture: scanning both together (or with
  // `-a <arch>`) silently produced EMPTY indexes on some dpkg versions.
  // Physically separate scan directories make the collision impossible.
  const scanRoot = path.join(outputDir, '.scan');
  const chunks = [];
  for (const architecture of architectures) {
    const scanDir = path.join(scanRoot, architecture);
    await fs.mkdir(scanDir, { recursive: true });
    for (const debFile of debsByArchitecture.get(architecture)) {
      await fs.link(path.join(outputDir, debFile), path.join(scanDir, debFile));
    }
    const scanPathRelative = path.relative(outputDir, scanDir);
    // Filename must be relative to the repository root, i.e. the bare name.
    const packages = run('dpkg-scanpackages', [scanPathRelative, '/dev/null'], { cwd: outputDir })
      .split(`Filename: ${scanPathRelative}/`)
      .join('Filename: ./');
    for (const packageName of packageNamesByArchitecture.get(architecture)) {
      if (!packages.split(/\r?\n/).includes(`Package: ${packageName}`)) {
        throw new Error(`APT index for ${architecture} is missing ${packageName}`);
      }
    }
    chunks.push(packages.trimEnd());
  }
  await fs.rm(scanRoot, { recursive: true, force: true });

  const packages = `${chunks.join('\n\n')}\n`;
  const packagesPath = path.join(outputDir, 'Packages');
  await fs.writeFile(packagesPath, packages);
  await fs.writeFile(`${packagesPath}.gz`, zlib.gzipSync(Buffer.from(packages), { mtime: 0 }));

  // Hash only the index files: running apt-ftparchive over the output dir
  // would also hash (and list) every ~400 MB .deb.
  const indexDir = path.join(outputDir, '.index');
  await fs.mkdir(indexDir);
  await fs.copyFile(packagesPath, path.join(indexDir, 'Packages'));
  await fs.copyFile(`${packagesPath}.gz`, path.join(indexDir, 'Packages.gz'));
  const configPath = path.join(outputDir, 'apt-ftparchive.conf');
  await fs.writeFile(
    configPath,
    [
      'APT::FTPArchive::Release {',
      `  Origin "${options.origin}";`,
      `  Label "${options.label}";`,
      `  Suite "${options.suite}";`,
      `  Codename "${options.codename}";`,
      `  Architectures "${architectures.join(' ')}";`,
      options.description ? `  Description "${options.description}";` : '',
      '};',
      '',
    ]
      .filter(Boolean)
      .join('\n'),
  );
  const releasePath = path.join(outputDir, 'Release');
  await fs.writeFile(
    releasePath,
    run('apt-ftparchive', ['-c', configPath, 'release', indexDir], { cwd: outputDir }),
  );
  await fs.rm(indexDir, { recursive: true, force: true });
  await fs.unlink(configPath);

  if (options.gpgKey) {
    const gpgBaseArgs = ['--batch', '--yes', '--pinentry-mode', 'loopback'];
    if (options.gpgHome) {
      gpgBaseArgs.push('--homedir', options.gpgHome);
    }
    if (process.env.APT_GPG_PASSPHRASE) {
      gpgBaseArgs.push('--passphrase', process.env.APT_GPG_PASSPHRASE);
    }
    const sign = (extra, output) =>
      fs.writeFile(
        path.join(outputDir, output),
        run(
          'gpg',
          [...gpgBaseArgs, '--local-user', options.gpgKey, ...extra, '--output', '-', releasePath],
          {
            cwd: outputDir,
          },
        ),
      );
    await sign(['--clearsign'], 'InRelease');
    await sign(['--armor', '--detach-sign'], 'Release.gpg');

    if (options.exportPublicKey) {
      const publicKey = run(
        'gpg',
        [
          '--batch',
          '--yes',
          ...(options.gpgHome ? ['--homedir', options.gpgHome] : []),
          '--armor',
          '--export',
          options.gpgKey,
        ],
        { cwd: outputDir },
      );
      await fs.writeFile(options.exportPublicKey, publicKey);
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
