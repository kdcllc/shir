/** English strings. Backticks mark tokens that render as LTR code. */
export const en = {
  "meta.landing.title": "Shir - offline chord sheets for Hebrew and English",
  "meta.landing.description":
    "Shir is an offline-first guitar chord manager with right-to-left Hebrew chord sheets, transpose and capo, chord diagrams, setlists and print.",
  "meta.verify.title": "Verify and privacy - Shir",
  "meta.verify.description":
    "How to verify a Shir download, how updates are signed, and what Shir does with your data.",
  "a11y.skip": "Skip to content",
  "a11y.langNav": "Language",
  "nav.name": "Shir",
  "nav.langEn": "English",
  "nav.langHe": "עברית",
  "hero.eyebrow": "Offline-first chord manager",
  "hero.title": "Chord sheets that read the way you sing",
  "hero.tagline":
    "Hebrew and English songs, chords placed exactly over the syllable, transposing and capo in one tap. Your library stays on your computer.",
  "hero.allDownloads": "All downloads",
  "demo.title": "Try it right here",
  "demo.intro":
    "This is the real chord renderer. Transpose, set a capo, and hover or focus a chord to see its fingering.",
  "demo.transposeLabel": "Transpose",
  "demo.down": "Down one semitone",
  "demo.up": "Up one semitone",
  "demo.capo": "Capo",
  "demo.capoFret": "Fret",
  "demo.key": "Key",
  "demo.shapes": "Shapes in",
  "demo.diagrams": "Chord diagrams",
  "demo.noDiagram": "No diagram",
  "demo.prevVoicing": "Previous fingering",
  "demo.nextVoicing": "Next fingering",
  "demo.voicingOf": "Fingering {n} of {total}",
  "features.title": "What is inside",
  "features.library.title": "Offline library and search",
  "features.library.body":
    "Every song lives in a local database. Search finds Hebrew with or without niqqud, and nothing needs an account.",
  "features.rtl.title": "Hebrew and English chord sheets",
  "features.rtl.body":
    "Right-to-left lyrics keep chords aligned over the right syllable, and Latin chord names stay left-to-right.",
  "features.transpose.title": "Transpose and capo",
  "features.transpose.body":
    "Shift the key up or down and see capo shapes, without changing the saved song.",
  "features.diagrams.title": "Chord diagrams",
  "features.diagrams.body":
    "A strip of fingerings under every song, plus a popover on each chord, all bundled offline.",
  "features.editor.title": "Visual editor",
  "features.editor.body":
    "Edit chords and lyrics side by side with a live preview, stored as plain `ChordPro` text.",
  "features.setlist.title": "Setlists, print, PDF and Word",
  "features.setlist.body":
    "Order songs into a setlist and print it, save a PDF, or export a Word document.",
  "features.import.title": "Document import and Import with AI",
  "features.import.body":
    "Bring songs in from documents, run a local AI model (Ollama) on your own computer, or copy a prompt to your own AI assistant and paste its reply back.",
  "features.updates.title": "In-app updates",
  "features.updates.body":
    "Shir checks GitHub for a new version, asks before installing, and verifies the update signature.",
  "features.alt.library": "The Shir song library with search",
  "features.alt.rtl": "A Hebrew chord sheet with chords above the lyrics",
  "features.alt.transpose": "Transpose and capo controls on a chord sheet",
  "features.alt.diagrams": "A chord diagram strip under a song",
  "features.alt.editor": "The visual chord editor with a live preview",
  "features.alt.setlist": "A setlist ready to print",
  "features.alt.import": "Importing a song from a document",
  "features.alt.updates": "The About dialog with the update control",
  "downloads.title": "Download Shir",
  "downloads.loading": "Looking up the latest release...",
  "downloads.primary": "Download for {platform}",
  "downloads.version": "Version {version}",
  "downloads.size": "{size}",
  "downloads.fallback":
    "Could not load the release list. Open the releases page to pick a file.",
  "downloads.fallbackLink": "Open the latest release on GitHub",
  "downloads.noAsset":
    "No installer for your system in this release yet. See the full list.",
  "downloads.all": "Every file",
  "downloads.platform.windows": "Windows",
  "downloads.platform.linux": "Linux",
  "downloads.platform.macos": "macOS",
  "downloads.arch.x64": "x64",
  "downloads.arch.arm64": "arm64",
  "downloads.arch.universal": "Apple silicon and Intel",
  "downloads.reinstall":
    "Using a 0.1.x version? Reinstall once from this page. Later updates arrive inside the app.",
  "downloads.hint.windows":
    "Windows: SmartScreen may warn about an unsigned installer. Choose More info, then Run anyway.",
  "downloads.hint.macos":
    "macOS: if the app is blocked, right-click it and choose Open.",
  "downloads.hint.linux":
    "Linux: make the file executable with `chmod +x Shir_<version>_linux_<arch>.AppImage`, then run it.",
  "privacy.title": "Private by design",
  "privacy.body":
    "Shir works offline. Its only network request is the update check to GitHub, and you can turn that off in About. This site uses no cookies and no analytics.",
  "privacy.more": "Verification and privacy details",
  "footer.github": "GitHub",
  "footer.releases": "Releases",
  "footer.verify": "Verify a download",
  "footer.license": "License",
  "verify.title": "Verify your download",
  "verify.intro":
    "Each release publishes `SHA256SUMS.txt`. Download it next to your installer and compare.",
  "verify.linux": "Linux",
  "verify.windows": "Windows (PowerShell)",
  "verify.macos": "macOS",
  "verify.gpgTitle": "Optional: verify the signature",
  "verify.gpgBody":
    "Once release signing is enabled, the public key is published at the link below and the checksums file has a detached signature.",
  "verify.gpgKey": "Public key in the repository",
  "verify.updatesTitle": "Updates",
  "verify.updatesBody":
    "In-app updates are verified by Shir itself with a `minisign` signature before anything is installed.",
  "verify.privacyTitle": "Privacy",
  "verify.privacyBody":
    "Shir is offline-first. Its only network request is the update check to GitHub, which you can turn off in About. This site uses no cookies and no analytics.",
  "verify.back": "Back to the home page",
} as const;

export type StringKey = keyof typeof en;
export type Dict = Record<StringKey, string>;
