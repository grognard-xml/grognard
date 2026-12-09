/**
 * Release-version helpers shared by bump_version.mjs and
 * scripts/build-arch-repo.mjs.
 *
 * Accepted: 1.2.3, 1.2.3-alpha.N, 1.2.3-beta.N, 1.2.3-rc.N (optional leading
 * "v"). Anything else is rejected rather than guessed at: the PKGBUILD has to
 * reconstruct the release tag from pkgver (see `_upver` there), and that
 * mapping is only well defined for these labels.
 *
 *   tag / upstream version  1.2.3-beta.4   (upver)
 *   Arch pkgver             1.2.3beta.4    (pkgver; "-" is illegal in pkgver)
 *
 * pacman's vercmp ranks 1.2.3beta.4 < 1.2.3rc.1 < 1.2.3, matching semver.
 */
const PATTERN = /^v?(\d+\.\d+\.\d+)(?:-(alpha|beta|rc)\.(\d+))?$/;

export const parseVersion = (input) => {
  const match = PATTERN.exec(String(input ?? '').trim());
  if (!match) {
    throw new Error(
      `Unsupported version ${JSON.stringify(input)}.\n` +
        `  Expected X.Y.Z or X.Y.Z-(alpha|beta|rc).N, e.g. 0.1.1-beta.11 or 1.0.0`,
    );
  }
  const [, base, label, n] = match;
  return label
    ? { upver: `${base}-${label}.${n}`, pkgver: `${base}${label}.${n}` }
    : { upver: base, pkgver: base };
};
