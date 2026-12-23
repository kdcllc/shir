# Signing and release secrets

The release workflow (`.github/workflows/release.yml`) reads its signing material only from
repository secrets, always through a step-level `env:` map. Add them under
**Settings → Secrets and variables → Actions → New repository secret**. Names are exact and
case-sensitive. No key material is ever committed to the repository.

| Secret                               | Needed                          | If absent                                                  |
| ------------------------------------ | ------------------------------- | ---------------------------------------------------------- |
| `TAURI_SIGNING_PRIVATE_KEY`          | Required                        | Every build job fails with `::error::`                     |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Required if key is protected    | The updater signature step fails                           |
| `WINDOWS_CERTIFICATE`                | Optional                        | Windows installers ship unsigned, with a `::warning::`     |
| `WINDOWS_CERTIFICATE_PASSWORD`       | Optional (pairs with the above) | Same as above                                              |
| `APPLE_CERTIFICATE`                  | Optional                        | macOS app gets an ad-hoc signature and a `::warning::`     |
| `APPLE_CERTIFICATE_PASSWORD`         | Optional                        | Same as above                                              |
| `APPLE_SIGNING_IDENTITY`             | Optional                        | Same as above                                              |
| `APPLE_ID`                           | Optional (notarization)         | Notarization is skipped                                    |
| `APPLE_PASSWORD`                     | Optional (notarization)         | Notarization is skipped                                    |
| `APPLE_TEAM_ID`                      | Optional (notarization)         | Notarization is skipped                                    |
| `GPG_PRIVATE_KEY`                    | Optional                        | `SHA256SUMS.txt.asc` is not produced, with a `::warning::` |
| `GPG_PASSPHRASE`                     | Optional                        | Treated as an empty passphrase                             |

## Updater key: `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`

**What it is.** A minisign key pair used by the Tauri updater. The build signs every updater
artifact (the Windows `setup.exe`, the Linux AppImage and the macOS `.app.tar.gz`) with the private
key and writes a `.sig` file. The app embeds the matching public key and refuses any update whose
signature does not verify.

**Create it.**

```sh
pnpm tauri signer generate -w ~/.tauri/shir-updater.key
```

Enter a password when asked. Put the full contents of the private key file in
`TAURI_SIGNING_PRIVATE_KEY` and the password in `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Put the
public key (the `.pub` file) in `plugins.updater.pubkey` of the Tauri config.

**If absent.** The build job stops with `::error::` before it builds anything, so no unsigned
updater artifact can be published.

**Back it up.** Store the private key and its password in a password manager or offline vault.
Losing the key breaks updates for every existing install: the app trusts only the embedded public
key. Rotating the key needs the same disruption, because installs holding the old public key cannot
verify the new signatures, so users must download and reinstall once.

## Windows: `WINDOWS_CERTIFICATE` and `WINDOWS_CERTIFICATE_PASSWORD`

**What it is.** A code-signing certificate exported as a PFX, base64 encoded, and its password.
The workflow imports it into `Cert:\CurrentUser\My` on the Windows runners, passes its thumbprint to
the Tauri bundler (SHA-256, timestamped through `http://timestamp.digicert.com`) and deletes the
temporary PFX file.

**Create it.** Buy or obtain an OV/EV code-signing certificate and export it with its private key
as `signing.pfx`. Then encode it:

```sh
base64 -w0 signing.pfx   # on macOS: base64 -i signing.pfx
```

Store the output in `WINDOWS_CERTIFICATE` and the export password in
`WINDOWS_CERTIFICATE_PASSWORD`.

**If absent.** Both secrets must be non-empty. Otherwise the step prints
`::warning::Windows installer is not code-signed (WINDOWS_CERTIFICATE not set)` and the installer
is unsigned, so SmartScreen shows a warning. The updater signature does not depend on it.

## macOS: the `APPLE_*` secrets

**What they are.** A Developer ID Application certificate and, for notarization, an Apple account.

- `APPLE_CERTIFICATE`: the `.p12` certificate, base64 encoded (`base64 -i cert.p12`).
- `APPLE_CERTIFICATE_PASSWORD`: the password chosen when exporting the `.p12`.
- `APPLE_SIGNING_IDENTITY`: the identity name, for example `Developer ID Application: Example Name (ABCDE12345)`.
- `APPLE_ID`: the Apple account email used for notarization.
- `APPLE_PASSWORD`: an app-specific password for that account.
- `APPLE_TEAM_ID`: the ten character team identifier.

**If absent.** When `APPLE_CERTIFICATE` is empty the workflow prints a `::warning::` and builds
with an ad-hoc signature (`--macos-adhoc`). The dmg then needs right-click, then **Open**, or
`xattr -dr com.apple.quarantine /Applications/Shir.app` on first launch. The build is a universal
app and dmg for Intel and Apple silicon.

## Checksums: `GPG_PRIVATE_KEY` and `GPG_PASSPHRASE`

**What they are.** An optional GPG key that signs `SHA256SUMS.txt`, producing the armored detached
`SHA256SUMS.txt.asc`.

**Create it.**

```sh
gpg --quick-generate-key "Example Releases <releases@example.invalid>" ed25519 sign 2y
gpg --armor --export-secret-keys <KEY_ID>   # value for GPG_PRIVATE_KEY
gpg --armor --export <KEY_ID> > docs/release-signing-key.asc
```

Store the exported secret key in `GPG_PRIVATE_KEY` and its passphrase in `GPG_PASSPHRASE`. When
signing is enabled, commit the public key at `docs/release-signing-key.asc` so users can verify
(`gpg --import docs/release-signing-key.asc`, then
`gpg --verify SHA256SUMS.txt.asc SHA256SUMS.txt`).

**If absent.** The step prints `::warning::SHA256SUMS.txt is not GPG-signed (GPG_PRIVATE_KEY not set)`
and the release has no `.asc` file. The checksums are still published.

## GitHub Pages

The promo site deploys with its own workflow. Enable it once: **Settings → Pages → Source: GitHub
Actions**. Until then the Pages workflow cannot publish.

## Release labels

A merged `feat/` or `fix/` pull request cuts a release. Its version bump comes from the highest
label on the PRs since the last tag:

- `release:major`: breaking change, for example `1.4.2` to `2.0.0`.
- `release:minor`: new feature, for example `1.4.2` to `1.5.0`.
- `release:patch`: fix, the default when no label is present.

## Updater-facing files

Every release publishes the installers, the macOS `.app.tar.gz`, one `.sig` per updater artifact,
`latest.json` (the updater manifest), `SHA256SUMS.txt` and, when GPG is configured,
`SHA256SUMS.txt.asc`. Installs older than 0.2.0 must download the release once; after that, updates
install from the app.
