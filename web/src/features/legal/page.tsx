import { useLoaderData } from "@tanstack/react-router";
import { formatDate } from "../sponsoring/format";
import { type Block, readPieces } from "./read";
import { legalLinks } from "./texts";

const useLegalLinks = () =>
  legalLinks[useLoaderData({ from: "__root__" }).locale];

function Line({ text }: { text: string }) {
  return readPieces(text).map(({ text, href, isCode }) => {
    if (href) {
      return (
        <a key={text} href={href}>
          {text}
        </a>
      );
    }
    return isCode ? <code key={text}>{text}</code> : text;
  });
}

function LegalBlock({ block }: { block: Block }) {
  if (block.type === "ul") {
    return (
      <ul>
        {block.items.map((item) => (
          <li key={item}>
            <Line text={item} />
          </li>
        ))}
      </ul>
    );
  }
  const Tag = block.type;
  return (
    <Tag>
      <Line text={block.text} />
    </Tag>
  );
}

/** A whole text. The first block is the title. */
export function LegalText({
  blocks: [title, ...blocks],
  lastChanged,
}: {
  blocks: Block[];
  lastChanged: string;
}) {
  const { locale } = useLoaderData({ from: "__root__" });
  const t = useLegalLinks();
  return (
    <main>
      {title && <LegalBlock block={title} />}
      <p>
        {t.lastChanged}{" "}
        <time dateTime={lastChanged}>
          {formatDate(Date.parse(lastChanged), locale)}
        </time>
      </p>
      {blocks.map((block) => (
        <LegalBlock
          key={block.type === "ul" ? block.items[0] : block.text}
          block={block}
        />
      ))}
    </main>
  );
}

/** One line near a button, with links to both texts. */
export function LegalLine({ at }: { at: "signIn" | "pay" }) {
  return (
    <p>
      <Line text={useLegalLinks()[at]} />
    </p>
  );
}

/** The law wants everyone to find this, also without an account. */
export function WithdrawLink() {
  return <a href="/sponsor/withdraw">{useLegalLinks().withdraw}</a>;
}

/** For the footer of every page. */
export function LegalLinks() {
  const t = useLegalLinks();
  return (
    <p>
      <a href="/privacy">{t.privacy}</a> <a href="/terms">{t.terms}</a>{" "}
      <WithdrawLink />
    </p>
  );
}
