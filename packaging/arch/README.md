# Arch Linux packaging

Two layouts live here:

| Path                               | Purpose                                                                                   |
| ---------------------------------- | ----------------------------------------------------------------------------------------- |
| [`PKGBUILD`](./PKGBUILD)           | **Local only** — builds from your git checkout (`makepkg -si`). Not for AUR.              |
| [`grognard-bin/`](./grognard-bin/) | **AUR-ready** — installs the official `Grognard-linux-*-x64.tar.gz` from GitHub Releases. |

There is no published AUR package until you push `grognard-bin` to
[aur.archlinux.org](https://aur.archlinux.org/). The recommended channel is
the signed [pacman repository](#pacman-repository-automatic-like-the-apt-repo),
which is built automatically on every release.

## Local build (developers / CachyOS scratch installs)

```bash
cd packaging/arch
makepkg -si
```

Needs Node/npm on the host, network access for `npm ci`, and the usual
desktop build prerequisites (including R2 credentials if game assets are
not already cached under `apps/desktop/resources/game-assets/`).

## AUR package (`grognard-bin`)

### What users will run (once published)

```bash
yay -S grognard-bin
# or: paru -S grognard-bin
```

### Maintainer release checklist

1. Tag and publish a GitHub release as usual. The Linux jobs now attach
   `Grognard-linux-<version>-x64.tar.gz` and
   `Grognard-linux-<version>-arm64.tar.gz` (unused by Arch) alongside the `.deb` files.
2. Bump the in-repo PKGBUILD version (clears checksums to `SKIP`; with no
   argument it uses `apps/desktop/package.json`). Only `X.Y.Z` and
   `X.Y.Z-(alpha|beta|rc).N` are accepted. This step is only for AUR/local
   builds; the pacman repo does not need it:

   ```bash
   node packaging/arch/bump_version.mjs 0.1.1-beta.11
   ```

3. After the release assets are live, fill checksums:

   ```bash
   node packaging/arch/bump_version.mjs 0.1.1-beta.11 --checksums
   ```

4. On an Arch machine (or chroot), regenerate `.SRCINFO` and smoke-test:

   ```bash
   cd packaging/arch/grognard-bin
   makepkg --printsrcinfo > .SRCINFO
   makepkg -si   # optional local install test
   ```

5. Push `PKGBUILD` and `.SRCINFO` to the AUR git repo for `grognard-bin`
   (SSH: `ssh://aur@aur.archlinux.org/grognard-bin.git`). First-time setup
   needs an AUR account and your SSH public key on the AUR profile.

`pkgver` cannot contain `-`, so `v0.1.1-beta.11` becomes `0.1.1beta.11` in
the PKGBUILD; `_upver` restores the hyphen for download URLs.

## Pacman repository (automatic, like the apt repo)

Every release publishes a signed pacman repository, built alongside the apt one.
`.github/workflows/publish-apt.yml` (job `arch-repo`) builds it in an
`archlinux` container with `scripts/build-arch-repo.mjs`:

1. downloads the release's `Grognard-linux-*.tar.gz` and verifies them
   against the release `SHA256SUMS`;
2. runs `makepkg` on `grognard-bin/PKGBUILD`, stamped with the version of the
   release tag (so the in-repo `pkgver` never has to be current);
3. `repo-add`s the package, then signs the package, `grognard.db` and
   `grognard.files` with the same CI key as the apt repo (`APT_GPG_*`
   secrets);
4. uploads everything to the rolling **`arch-repo` GitHub release**
   (prerelease, never "Latest"): packages first, then the database, then
   deletes files from older versions. That release is pacman's `Server`.

Like the apt repo (a flat repository on the rolling `apt-repo` release), it
is hosted on GitHub Releases, not Pages: the ~400 MB packages cannot fit
Pages' 1 GB limit. The `arch-repo` release also carries `setup.sh` and the
archive key. x86_64 only (Arch Linux ARM is not supported). Only the latest
release is published.

### What users run

```bash
curl -fsSL https://github.com/grognard-xml/grognard/releases/download/arch-repo/setup.sh | sudo sh
sudo pacman -Syu grognard-bin
```

[`setup-repo.sh`](./setup-repo.sh) (served as `setup.sh`) imports the archive
key into pacman's keyring, locally signs it, and appends a `[grognard]`
section (`SigLevel = Required DatabaseRequired`) to `/etc/pacman.conf`. It is
idempotent. Manual equivalent:

```ini
[grognard]
SigLevel = Required DatabaseRequired
Server = https://github.com/grognard-xml/grognard/releases/download/arch-repo
```

after `pacman-key --add grognard-archive-key.asc` and `pacman-key --lsign-key <fingerprint>`.
Unlike the `.deb`, the package does not touch `/etc/pacman.conf` itself:
Arch packages must not edit system configuration.

### Re-running a release

Run the "Publish package repositories" workflow manually with the release tag
(`workflow_dispatch`); it rebuilds both repositories.

### Local test

`scripts/build-arch-repo.mjs` needs `makepkg`/`repo-add` and a non-root user,
so on a non-Arch host run it inside `archlinux:base-devel`. Omit `--gpg-key`
to skip signing.
