import { describe, expect, it } from "vitest";
import { dbKeyForNote, dbSuffixFor } from "./names";

describe("dbKeyForNote", () => {
  it.each([
    ["Db", "C#"],
    ["D#", "Eb"],
    ["Gb", "F#"],
    ["G#", "Ab"],
    ["A#", "Bb"],
    ["Cb", "B"],
    ["Fb", "E"],
    ["E#", "F"],
    ["B#", "C"],
    ["C", "C"],
    ["F#", "F#"],
    ["Bb", "Bb"],
  ])("%s -> %s", (note, key) => {
    expect(dbKeyForNote(note)).toBe(key);
  });

  it("returns null for non-notes", () => {
    expect(dbKeyForNote("H")).toBeNull();
    expect(dbKeyForNote("")).toBeNull();
  });
});

describe("dbSuffixFor", () => {
  it.each([
    ["", "major"],
    ["m", "minor"],
    ["min", "minor"],
    ["-", "minor"],
    ["7", "7"],
    ["m7", "m7"],
    ["maj7", "maj7"],
    ["M7", "maj7"],
    ["Δ7", "maj7"],
    ["6", "6"],
    ["m6", "m6"],
    ["69", "69"],
    ["6/9", "69"],
    ["9", "9"],
    ["m9", "m9"],
    ["maj9", "maj9"],
    ["add9", "add9"],
    ["madd9", "madd9"],
    ["11", "11"],
    ["m11", "m11"],
    ["13", "13"],
    ["sus2", "sus2"],
    ["sus4", "sus4"],
    ["sus", "sus4"],
    ["7sus4", "7sus4"],
    ["dim", "dim"],
    ["°", "dim"],
    ["dim7", "dim7"],
    ["°7", "dim7"],
    ["aug", "aug"],
    ["+", "aug"],
    ["7#5", "aug7"],
    ["aug7", "aug7"],
    ["+7", "aug7"],
    ["m7b5", "m7b5"],
    ["ø", "m7b5"],
    ["7b5", "7b5"],
    ["7b9", "7b9"],
    ["7#9", "7#9"],
    ["mmaj7", "mmaj7"],
    ["mM7", "mmaj7"],
  ])("%j -> %s", (suffix, db) => {
    expect(dbSuffixFor(suffix)).toBe(db);
  });

  it("returns null for unknown suffixes, including prototype names", () => {
    expect(dbSuffixFor("maj13#11")).toBeNull();
    expect(dbSuffixFor("constructor")).toBeNull();
  });
});
