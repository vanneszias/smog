import { expect, test } from "vitest";
import { locales } from "../../locales";
import { pricePerGesture } from "../sponsoring/rules";
import { lastChanged, legalTexts } from "./legal";
import { type Block, readBlocks, readPieces } from "./read";
import { legalLinks } from "./texts";

const routes = Object.keys(import.meta.glob("../../routes/*.tsx"));

const linesOf = (block: Block) =>
  block.type === "ul" ? block.items : [block.text];

const linksIn = (lines: string[]) =>
  lines.flatMap(readPieces).flatMap(({ href }) => (href ? [href] : []));

/** What must be the same in every language: the kind of each block, and the length of each list. */
const shape = (blocks: Block[]) =>
  blocks.map((block) => `${block.type} ${linesOf(block).length}`);

const pages = Object.entries(legalTexts);

test.each(pages)("%s has the same parts in every language", (_, texts) => {
  const dutch = readBlocks(texts.nl);
  expect(dutch[0]?.type).toBe("h1");
  expect(dutch.filter(({ type }) => type === "h1")).toHaveLength(1);
  expect(dutch.filter(({ type }) => type === "h2").length).toBeGreaterThan(9);

  for (const locale of ["en", "fr"] as const) {
    const [title, intro, note, ...rest] = readBlocks(texts[locale]);
    // Only a translation says that the Dutch text counts.
    expect(note).toMatchObject({
      text: expect.stringMatching(/Dutch text|texte néerlandais/),
    });
    expect(shape([title, intro, ...rest] as Block[])).toEqual(shape(dutch));
  }
});

test.each(pages)("%s has links that work, in every language", (_, texts) => {
  for (const locale of locales) {
    const links = linksIn(readBlocks(texts[locale]).flatMap(linesOf));
    const dutch = linksIn(readBlocks(texts.nl).flatMap(linesOf));
    expect(links).toHaveLength(dutch.length);
    for (const link of links) {
      if (link.startsWith("/")) {
        const file = link.slice(1).replaceAll("/", ".");
        expect(routes).toContain(`../../routes/${file}.tsx`);
      } else {
        expect(link).toMatch(/^(https:\/\/|mailto:info@smog\.vlaanderen$)/);
        expect(URL.canParse(link)).toBe(true);
      }
    }
  }
});

test.each(pages)("%s leaves no markup behind, and no em dash", (_, texts) => {
  for (const locale of locales) {
    const lines = readBlocks(texts[locale]).flatMap(linesOf);
    for (const { text } of lines.flatMap(readPieces)) {
      expect(text).not.toMatch(/[[\]`*#\n—]/);
    }
  }
});

test("the lines near a button link to both texts", () => {
  for (const locale of locales) {
    const { signIn, pay } = legalLinks[locale];
    expect(linksIn([signIn])).toEqual(["/terms", "/privacy"]);
    expect(linksIn([pay])).toEqual(["/terms", "/sponsor/withdraw", "/privacy"]);
  }
});

test("the terms have the real price", () => {
  for (const locale of locales) {
    for (const hasLogo of [false, true]) {
      const euro = pricePerGesture(hasLogo) / 100;
      expect(legalTexts.terms[locale]).toMatch(new RegExp(`${euro} euro`));
    }
  }
});

test("the date is a real day", () => {
  expect(new Date(lastChanged).toISOString().slice(0, 10)).toBe(lastChanged);
});
