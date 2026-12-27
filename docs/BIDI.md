# Bidi and RTL chord rendering

This page describes how Shir renders chords over Hebrew (RTL), English (LTR) and mixed lyrics, as
implemented in `packages/chord-core` and `packages/chord-render`. The normative rules B1–B10 live in
`.claude/skills/hebrew-rtl-chords/SKILL.md`; if the two disagree, raise it.

## Rules as implemented

- **B1** Chord symbols are always LTR. Each chord box holds an inner `<bdi dir="ltr">` with the
  chord text; that `<bdi>` is never positioned.
- **B2** Chord positions are grapheme indices into the logical lyric string, never visual columns.
- **B3** (amended in G1) A lyric line is one inline bidi run. Each chord anchor is a plain
  `display: inline; position: relative` element that wraps exactly the anchored grapheme (base letter
  plus marks); a chord at end of line uses an empty anchor after the last grapheme. The chord box is
  absolutely positioned with `inset-block-end: 100%; inset-inline-start: 0`, and its `dir` is the
  anchored grapheme's direction (neutral grapheme or end of line: the line's resolved direction), so
  it aligns on that grapheme's inline-start edge even at bidi run boundaries. No flex or inline-block
  chunk layout on mixed lines. Source: `ChordLine.module.css`.
- **B4** See "Overlap pass" below.
- **B5** Line base direction is `line.direction`, else the song direction, else `dir="auto"`
  (`ChordLine.tsx`). The song container uses `unicode-bidi: isolate` (`SongView.module.css`).
- **Editing mode** (B2, B3, B5 for the visual editor). `ChordLine` takes an optional `editing` prop
  (`ChordLineEditing`: `caret`, `onPosition(index)`, `onChord(anchor)`), used for lyric lines only;
  without it the read-only DOM above is unchanged. With it the line element also carries
  `data-editing` and keeps the same `dir` (source: `ChordLine.tsx`, `ChordLine.module.css`):
  - Every grapheme is its own inline element with `data-pos` set to its grapheme index, in logical
    order. After the last one an end slot is always rendered: an element with no lyric text, with
    `data-pos` set to the grapheme count and `data-end-slot`.
  - A position that carries chords also has `data-anchor` and `data-index` and holds the
    `[data-chord-box]`, positioned and given its `dir` as in B3. Each chord in the box is a
    `<button type="button" data-chord-button>` around the chord symbol; its `data-anchor-index` is the
    chord's index in `line.chords`.
  - The caret is the `data-caret` attribute on the position at `editing.caret`, drawn as an outline
    with a background tint. When a chord is anchored at the end of the line, the end slot holds the
    chord box.
  - Position elements are `display: inline` with no inline margin, padding or border; only the end
    slot has `padding-inline-end: 0.75em`.
    Under `@media print` the hover background, the caret outline and tint, and the end slot padding
    are removed (`ChordLine.module.css`).
  - One click handler on the line: a click inside a chord button calls `onChord` with its
    `data-anchor-index`, any other click inside a position calls `onPosition` with its `data-pos`.
  - `lineDirection(line, songDirection)` (`lineDirection.ts`, exported from `chord-render`) returns
    `line.direction ?? songDirection ?? firstStrongDirection(line.lyric) ?? "ltr"`. `ChordLine` uses it
    as the `dir` of the chord box on a neutral grapheme and on the end slot.
- **B6** Chord-only lines order bars in the song direction; each chord stays LTR.
- **B10** Niqqud stays with its base letter (the anchor wraps the whole grapheme cluster); the font
  stack is Noto Sans Hebrew, Heebo, sans-serif.

Non-lyric lines: `SongView` renders `comment` as `<p data-line="comment" data-style dir="auto">`, a
section start as `<p data-line="section" data-section dir={songDirection(song)}><bdi>label</bdi></p>`
showing the label or else the section name (`SectionLabel.tsx`), `tab` as
`<p data-line="tab" dir="ltr">`, and `raw` as `<p data-line="raw" dir="auto">`, all as plain text.
The section block takes `song.direction`, else the first-strong direction of the song's lyrics, else
`ltr` (`songDirection` in `lineDirection.ts`); the label text is an isolate. `meta`, `remark`,
`directive` and section ends render nothing. Chord symbols (`<bdi dir="ltr">`) appear only in lyric
and chord-only lines.

B7 (editor input direction), B8 (UI chrome) and B9 (importer) are implemented as described below.

**B8** `<html lang dir>` follows the UI language (`applyDocumentLocale` in
`apps/desktop/src/i18n/locale.ts`, called from `main.tsx` at startup and from `setLocale` in
`apps/desktop/src/i18n/index.ts` when the language switch `components/LocaleToggle.tsx` (in the
navigation rail footer) or the Language choice in Settings > General changes it): `he` gives `dir="rtl"`, `en` gives `ltr`. The
chrome mirrors through logical CSS, and the Hebrew chrome font is set by `html[lang="he"]`
(`apps/desktop/src/styles/global.css`). Desktop source stylesheets contain no `:lang(` selector
(`scripts/g8-contract.test.ts` (b)); the built-CSS guard is the `cssTarget` statement under
"Verifying" (`apps/desktop/vite.config.ts`). Songs keep their own direction. The ChordPicker
move-left and move-right buttons keep their visual meaning and are not mirrored: they sit in a
`dir="ltr"` span (`components/ChordPicker.tsx`).

## Editor input (B7)

The editor (`apps/desktop/src/components/Editor.tsx`) has two tabs, Visual (the default) and Source.

Source tab: the ChordPro text is a plain `<textarea dir="auto">`, next to a `SongView` preview.

Metadata form (`Editor.tsx` renders `components/MetaForm.tsx`): the title and artist inputs are
`dir="auto"`, the key and tempo inputs are `dir="ltr"`; the capo is a `<select>` with no `dir`.

Visual tab (`apps/desktop/src/components/VisualEditor.tsx`):

- The root has `dir={song.direction ?? "auto"}` and `unicode-bidi: isolate`
  (`VisualEditor.module.css`). Lyric rows are rendered by `ChordLine` in editing mode with the song
  direction.
- The lyric text input and the comment input are `dir="auto"`. The input of a chords-only line is
  `dir="ltr"`. Lines shown as source text are `dir="ltr"` for `tab` lines, else `dir="auto"`.
- The chord picker input (`ChordPicker.tsx`) is `dir="ltr"`. The section label input
  (`SectionControls.tsx`) is `dir="auto"`.
- Positions are logical grapheme indices (B2): the caret, a clicked position and the index of an added
  or moved chord are all indices `0..n` into the lyric, `n` being the end of the line. Splitting a line
  at the text caret converts its code-unit offset to a grapheme index (`graphemeIndexAt`).
- Moves are visual (`apps/desktop/src/visualKeys.ts`). ArrowLeft and ArrowRight on a focused row move
  the caret one step to the visual left or right (`caretMove`), and moving a chord left or right from
  the chord picker moves its index the same way (`visualStep`); at the visual end of the line the
  position stays. Home sets the caret to index 0 and End to index `n`. The line direction for these
  steps is `lineDirection(line, song.direction)`.
- `visualOrder` gives every position `0..n` once, from visual left to visual right, with a simplified
  bidi model. A grapheme with a strong character has its own direction; a neutral one takes the
  direction of its nearest strong neighbours when they agree, otherwise the line's (the line start and
  end count as the line's). Runs of equal direction are laid out in line order (reversed on an `rtl`
  line), an `rtl` run reads right to left, and the end position sits at the line's inline end.

Documented limits of the simplified visual order (`visualKeys.ts`): number runs and nested embeddings
are not modelled.

## Importer column mapping (B9)

`importText` (`packages/chord-core/src/import.ts`, rules in `docs/CHORDPRO.md` `## Import`) merges a chord
line into the lyric line below it by column. LTR lyric lines always use logical columns: the chord at
code-point column `s` anchors at grapheme `s`. For RTL lyric lines (first-strong direction `rtl`) the
`rtlColumns` option picks the model:

- `logical`: the same as LTR, anchor grapheme index = start column.
- `mirror` (default): columns are read against the order an LTR-paragraph plain-text editor shows, so
  the chord goes over the grapheme visibly under it (a visual bidi map, Q&A row 13, rather than a plain
  right-edge measurement). The visual map is a simplified UAX #9: W7 (digits
  after Latin or with no strong before become L), N1/N2 (a neutral run takes the surrounding direction
  when both sides agree, else L), I1 levels, and L2 reordering. RTL runs are reversed, while embedded
  Latin and digit runs keep their LTR order.
  1. If the chord's start column shows an LTR-level grapheme, anchor on it.
  2. Otherwise anchor on the grapheme shown at the chord's last column. A chord straddling an RTL to
     LTR boundary therefore anchors on the LTR end (`[Dm7]blues` in the `mixed_over_lyrics` fixture).
  3. When neither rule applies because the chord's last column lies beyond the line (its start
     column not showing an LTR-level grapheme), it clamps: to the grapheme shown at the line's last
     column when that grapheme is RTL-level, else to the end of the line (index 0 for an empty
     lyric), with a `chord-past-end` warning.
- In both models an anchor on whitespace snaps forward to the next non-whitespace grapheme (or to the
  end of the line when only whitespace follows) (not to the nearest, unlike B9's wording), and in
  `logical` a column past the end clamps to the end of line with `chord-past-end`.

Documented gaps of the simplified map (`import.ts`):

- W4/W5 number separators and terminators (`1,000`, `5%` inside RTL text) are plain neutrals, resolved
  by N1/N2 rather than joining the digit run.
- Arabic-Indic digits are classed R like all Hebrew and Arabic script graphemes, not AN.

The editor shows a Flip control when the last import has `hasRtlChords` (`Editor.tsx`). Opened text files
whose import has `hasRtlChords` are queued for review; opened documents (`.docx`, `.odt`, `.rtf`, `.pdf`)
that yield text are always queued, whatever `hasRtlChords` says (`apps/desktop/src/importFiles.ts`). A document is first
converted by `documentToText` (`packages/chord-core/src/documentText.ts`), which returns the text and
`rtlColumns: "mirror"` for every format, and that pair is passed to `importText`. For docx, odt and rtf,
`documentToText` first rewrites each chord line directly above a line whose first strong character is
right-to-left (Hebrew) to its displayed form, left-padded to the lyric's grapheme count, so `mirror` anchors each chord
on the syllable it sat over. PDF lines are not rewritten. See `docs/CHORDPRO.md` `### Documents and AI
replies`.

## Overlap pass (B4)

`packages/chord-render/src/overlap.ts`:

- `runOverlapPass` measures each `[data-line="lyric"]`, grouping `[data-chord-box]` elements into
  visual rows by their physical `getBoundingClientRect()` top (1px tolerance). Collisions are detected
  on physical left/right rects with a 4px gap, so mixed-direction rows and dense WebKit rows work.
- A collision is fixed by setting `padding-inline-end` on the element preceding the later chord's
  anchor (text segment or previous anchor). Shifts cascade along the row.
- Wrong-side fallback: when that previous sibling lies on the far side of the anchor from the line
  start (the anchor sits in an embedded opposite-direction run, `prevOnWrongSide`), its padding cannot
  move the later chord away from the earlier one, so `padPair` tries earlier elements back toward the
  earlier chord's anchor and keeps the first that measurably widens the gap. The padding is still
  `padding-inline-end`.
- `setPadding` is the pass's only writer of that padding. WebKit does not re-lay out an absolutely
  positioned child of an inline when the inline's padding changes, so a padded anchor's own chord box
  would keep its old place; after each change `setPadding` sets the box's `inset-inline-start` to
  `1px`, flushes layout and removes it again, which unlike `display: none` keeps focus on a chord
  button inside the box.
- The measure/pad loop repeats at most 8 iterations per line and stops early when nothing changes.
- `useChordOverlap` re-runs the pass when the root's inline size changes (ResizeObserver), on
  `loadingdone` and on `document.fonts.ready`. The song root exposes the completed-pass count as
  `data-overlap-pass`.
- `useChordOverlap(rootRef, dep)` is exported from `chord-render` and returns the completed-pass count.
  A change of its `dep` argument also re-runs the pass. The visual editor
  (`apps/desktop/src/components/VisualEditor.tsx`) runs it on its own root with a `dep` that changes
  with the song and with entering or leaving lyric-edit mode, and exposes the count as
  `data-overlap-pass` too.
- The hook also re-runs the pass on `beforeprint`, `afterprint` and a change of
  `matchMedia("print")`. While printing it sets the root's `inline-size` to
  `--chord-print-inline-size` (`180mm` when unset; `SongView.module.css` sets `180mm` on the song
  root) and measures there, synchronously, so the printed width equals the measured one; after
  printing the root's previous inline style is restored.
- `computeOverlapPadding` is the pure logical-axis form of the same math.

## Chord diagrams

Diagrams and their captions are LTR in every song, including RTL ones.

- `ChordDiagram` (`packages/chord-render/src/ChordDiagram.tsx`) draws one diagram in a `<figure
dir="ltr">`; the chord name in its caption sits in `<bdi dir="ltr">`.
- `ChordPopover` (`ChordPopover.tsx`) is a `role="tooltip"` element with `dir="ltr"`. Its "no diagram"
  caption keeps the chord name in `<bdi dir="ltr">`. It is chrome (`data-ui-chrome`), so print CSS
  hides it.
- `SongView` places the popover by the direction of the chord's line: an LTR line aligns the popover's
  left edge with the chord's left edge, an RTL line aligns its right edge with the chord's right edge.
  The result is then clamped to `0 .. song width - popover width`, so a line-initial chord never pushes
  the popover outside the song box. Only `left` and `top` change, so no chord box moves (the B4 overlap
  pass is unaffected). The popover position has a single writer: the layout effect only computes it
  into state, and React's `style` applies it. `left` is physical by design, because it is computed
  from physical client rects and a logical inset would mirror it on right-to-left songs.
- `DiagramStrip` (`DiagramStrip.tsx`) renders a `<section>` with no `dir`, so it follows the
  surrounding direction; `unicode-bidi: isolate` (`DiagramStrip.module.css`) isolates its bidi
  context. The cards inherit that direction, so in RTL the first card is on the right and the
  Previous (‹) and Next (›) voicing buttons mirror. Inside a card only `figure[data-chord-diagram]`
  and the chord-name `<bdi dir="ltr">` are forced LTR.
- The screen strip (`variant="screen"`) is chrome, and `DiagramStrip.module.css` also hides it in
  print on its own, without `SongView` CSS. In the app it follows the interface direction.
- The print strip (`variant="print"`, mounted by `PrintDocument` per song) follows the song
  direction: for a song whose resolved direction (`ExportSong.direction`) is `rtl`, `PrintDocument`
  wraps it in `dir="rtl"`, even under an English interface; otherwise it follows the print root's
  document direction.
- Checks: `packages/chord-render/bidi/diagrams.bidi.ts` (figure `dir`, popover clamping for RTL and LTR
  lines and its computed `left`, print media hiding the screen strip and popover and showing the print
  strip, a screen strip alone not printing, and card order and Previous/Next order in RTL and LTR;
  `harness/strip.html` loads the strip without `SongView` CSS).

## Direction detection

- `firstStrongDirection` (`packages/chord-core/src/direction.ts`) returns the first strong direction
  of a text: Hebrew/Arabic letters give `rtl`, other letters `ltr`; digits, punctuation, spaces and
  marks are skipped; `null` if there is no strong character. Explicit marks count like `dir="auto"`:
  RLM (U+200F) and ALM (U+061C) give `rtl`, LRM (U+200E) gives `ltr`.
- `parseSong` (`packages/chord-core/src/song.ts`) returns a `ParseResult`. The song direction is on
  `song.direction`, read from every `direction` meta line in either form (`{meta: direction v}` or
  `{direction: v}`), trimmed and lower-cased. Only `rtl` and `ltr` count; any invalid or conflicting
  value leaves it absent. See `docs/CHORDPRO.md` `## Song fields`.

## Fonts

`packages/chord-render/src/fonts.css` (exported as `chord-render/fonts.css`) imports self-hosted
woff2 files from `@fontsource` packages: Noto Sans Hebrew (400, 700), Noto Serif Hebrew (400), Heebo
(400, 700) and JetBrains Mono (400, 700). Nothing is fetched from the network; the CSP allows
`font-src 'self' data:` (`apps/desktop/src-tauri/tauri.conf.json`).

## Print CSS

Under `@media print` in `SongView.module.css`: black text on no background, `break-inside: avoid`
on lines, chord boxes stay absolutely positioned above their lyric (`inset-block-end: 100%`), and
`[data-ui-chrome]` is hidden with `display: none !important`. Checklist item 6 covers it.
Print is forced black on white in every theme (`apps/desktop/src/styles/global.css`).

Viewer print layout (`apps/desktop/src/App.module.css`): under `@media print` the song pane spans
the whole page. The rail and library grid tracks are `0` wide, the rail, sidebar, skip link and Back
button are `display: none`, and the pane has no inline padding. The chord padding need not match the
screen, because the overlap pass re-measures at the print width (see "Overlap pass").

Export print root (`apps/desktop/src/export/PrintDocument.module.css`, `printExport.ts`). The setlist
and song exports (Print, Export PDF) mount a `PrintDocument` (`data-print-root`) appended to `body`.
On screen it is laid out off-screen at `inline-size: 180mm` (A4 minus the 15 mm margins), never
`display: none` or `visibility: hidden`, so the B4 overlap pass measures real boxes before printing.
`printExport` sets `:root[data-printing="export"]`, then waits for the fonts and for every song body's `data-overlap-pass` to reach 1 (2 s cap) and two animation frames, and calls `window.print()`. Under
`@media print` with `data-printing="export"`, `#root` is `display: none !important`, the print root
becomes static, keeping `inline-size: 180mm`, and each song after the first starts on a new page
(`break-before: page`). `@page { size: a4; margin: 15mm }` is global.

## Word export

`buildDocx` (`apps/desktop/src/export/docx.ts`) maps the rules onto Word output. The export model
comes from chord-core (`directionalCells`, `packages/chord-core/src/export.ts`). Cell and run
direction come from its `classify`: any Hebrew-script or Arabic-script character is RTL (letters,
and also script punctuation such as maqaf, geresh and gershayim, and Arabic-Indic digits), other
letters (and ASCII digits) are LTR, and other punctuation, spaces and other characters are neutral.
The letter classes are those of `firstStrongDirection` (which skips the non-letters); a neutral run
takes the direction around it when both neighbors agree, otherwise the line direction.

- **B1** A chord paragraph is never `w:bidi` (a trailing neutral such as `#` would take the
  paragraph's RTL direction and read "#F"). In an RTL cell it is right-aligned and the cell's end
  margin sits on its visual end.
- **B3** A lyric line with at least one chord is a borderless two-row table (chords above lyric) whose cells are each a single
  direction. An RTL line's table is `w:bidiVisual` with table alignment right. Characters are never
  reordered: each maximal group of consecutive cells opposite to the line direction is emitted in
  reverse logical order as whole cells. Inside lyric-line tables, `w:bidi` and `w:rtl` are set only on
  RTL cells. Outside them a paragraph is `w:bidi`/`w:rtl` when its own direction is RTL:
  - a section label takes the song direction;
  - a comment takes the first strong direction of its text;
  - a chordless lyric line takes its line direction;
  - a song heading takes the first strong direction of the title;
  - a facts line takes the song direction, with each part (artist, key, capo) a run in its own
    first strong direction;
  - a raw line takes its first strong direction;
  - a tab line is never right-to-left (monospace, LTR);
  - on the setlist cover, the title takes the first strong direction of the title, falling back to
    `ExportMeta.dir` when it has no strong character; the date line, the Songs heading and the
    numbered song list take `ExportMeta.dir`, with each list part keeping its own run direction.
- **B6** A chord-only line is a one-row table in the song direction, each chord LTR.
- Column widths (`columnWidths.ts`, `estimateColumnWidths`) are estimated from Liberation Sans
  advance widths (`fontMetrics.ts`): `max(ceil(lyric × 1.1) + 60, ceil(chord × 1.1) + 60 + 100, 60)`
  twips. The 100 twips are the chord cell's end margin and 60 twips is the minimum. Widths are
  scaled down proportionally only when the sum exceeds the printable width of 9638 twips.
- Each song after the cover, and each song after the first when there is no cover, starts on a new
  page (`pageBreakBefore = opts.cover || i > 0`).

Verified scope: the layout was checked against LibreOffice, which reads `w:tcMar` left and right as
physical sides and is what the chord-cell margins target. Word's reading of `w:tcMar` inside a
`w:bidiVisual` table is unverified, and so is the RTL table's right alignment (`w:jc="right"`
together with `w:bidiVisual`) in Microsoft Word. A very long lyric line stays one table row
instead of wrapping (`docx.ts`).

## Verifying

```sh
pnpm --filter chord-render exec playwright install --with-deps chromium webkit   # one time
pnpm --filter chord-render test:bidi
```

- `test:bidi` runs Playwright (`packages/chord-render/playwright.config.ts`) against a Vite harness
  (`vite.harness.config.ts`, `127.0.0.1:1421`, local files only) in `chromium` and `webkit`. Specs
  are `packages/chord-render/bidi/*.bidi.ts`. `SHIR_BIDI_PORT` overrides the port, and Playwright
  never reuses a server that is already running (`reuseExistingServer: false`).
- Checklist items 1–6 (textContent equality, anchor edge within 2px, no overlap including resize
  re-runs, mixed word order, wrap, print CSS), plus B1, B6 and B10 checks and harness self-tests.
  Checklist 2's end-of-line rule: a chord at the end of the line aligns with the visual inline-end of
  the last row (`expectedEdge` in `packages/chord-render/bidi/helpers.ts`), so an LTR tail inside an
  RTL line ends at the row's left edge. The edge fixtures (`EDGE_FIXTURES` in `checklist.bidi.ts`) and
  the chorded fixtures (`CHORDED_FIXTURES` in `helpers.ts`) include `dense_chords` and `rtl_ltr_tail`.
- Two further real-engine specs: `bidi/print.bidi.ts` (under print media every `[data-ui-chrome]` is
  hidden and the song lines stay visible) and `bidi/wrap.bidi.ts` (editing and read-only rows wrap
  the same). `ChordLine.module.css` sets `font-kerning: none` on `.lyric` in both modes so they
  measure alike. Recorded residual: the editing end slot's `0.75em` padding can still make WebKit
  editing wrap one extra row at exact boundary widths.
- Editing mode has its own spec, `packages/chord-render/bidi/editing.bidi.ts`. It opens the harness
  with `/?fixture=<name>&editing=1`, which renders `harness/EditingSong.tsx` (the song with interactive lyric lines)
  instead of `SongView` and records the last editing callback on `window.__lastEdit`. On the
  `he_plain`, `he_niqqud`, `mixed_he_en` and `en_plain` fixtures it checks chord text equality and
  chord buttons, anchor edge within 2px, no overlap at widths 360 and 720, the position order of
  Hebrew, English and mixed lines, that clicks report logical positions and chord anchors, the end
  slot, niqqud integrity (one whole grapheme per position) and print. A `dense_chords` check at width
  360 requires the overlap pass to have padded editing-mode positions and then finds no overlapping
  chord boxes.
- Screenshot snapshots are named per platform; baselines are Linux-only. CI runs this step on
  `ubuntu-22.04` only and uploads `playwright-report/` on failure.
- Unit and render tests (jsdom) run with `pnpm --filter chord-render test`.
- `SongView` is also rendered by the desktop app (`apps/desktop/src/App.tsx`), not only by the harness.
- The Vite dev server does not minify CSS, so `test:bidi` and `tauri dev` never exercise the production
  CSS. The production desktop build keeps logical properties because `apps/desktop/vite.config.ts`
  sets `build.cssTarget` (`safari15` on Linux, `chrome105` on Windows). Without it, Vite's CSS
  minifier lowered logical properties to `:lang()`-guarded `left`/`right` rules and misplaced RTL
  chord boxes. Guard: after `pnpm --filter desktop build`, `apps/desktop/dist/assets/*.css` must
  contain no `:lang(`.
