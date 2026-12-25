// Reads the few things of Markdown that our texts use.

export type Block =
  { type: "h1" | "h2" | "p"; text: string } | { type: "ul"; items: string[] };

/** A blank line starts a new block. */
export function readBlocks(source: string): Block[] {
  return source
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      if (block.startsWith("# ")) return { type: "h1", text: block.slice(2) };
      if (block.startsWith("## ")) return { type: "h2", text: block.slice(3) };
      if (block.startsWith("- ")) {
        return { type: "ul", items: block.slice(2).split("\n- ") };
      }
      return { type: "p", text: block };
    });
}

export type Piece = { text: string; href?: string; isCode?: boolean };

/** Splits a line in plain text, [links](address) and `code`. */
export function readPieces(line: string): Piece[] {
  return line
    .split(/(\[[^\]]+\]\([^)]+\)|`[^`]+`)/)
    .filter(Boolean)
    .map((part) => {
      const [, text, href] = part.match(/^\[(.+)\]\((.+)\)$/) ?? [];
      if (text) return { text, href };
      if (part.startsWith("`"))
        return { text: part.slice(1, -1), isCode: true };
      return { text: part };
    });
}
