import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTexts } from "../../texts";
import { useAction } from "../../use-action";
import { dropFavorite, saveFavorites, saveToList } from "./actions";
import { readGuestFavorites, writeGuestFavorites } from "./guest-favorites";

/** What a signed-in person did with this gesture. */
export type Mine = {
  isFavorite: boolean;
  lists: { id: string; name: string }[]; // the ones without this gesture
};

export function FavoriteButton({ slug, mine }: { slug: string; mine?: Mine }) {
  const t = useTexts();
  const { run, message } = useAction();
  const [isGuestFavorite, setIsGuestFavorite] = useState(false);
  useEffect(() => {
    setIsGuestFavorite(readGuestFavorites().includes(slug));
  }, [slug]);

  const isFavorite = mine ? mine.isFavorite : isGuestFavorite;
  const toggle = async () => {
    if (mine) {
      if (isFavorite) await dropFavorite({ data: slug });
      else await saveFavorites({ data: [slug] });
      return;
    }
    const others = readGuestFavorites().filter((other) => other !== slug);
    writeGuestFavorites(isFavorite ? others : [slug, ...others]);
    setIsGuestFavorite(!isFavorite);
  };

  return (
    <p>
      <button type="button" onClick={() => run(toggle)}>
        {isFavorite ? t.removeFavorite : t.addFavorite}
      </button>{" "}
      <span role="status">{message}</span>
    </p>
  );
}

export function AddToList({ slug, mine }: { slug: string; mine: Mine }) {
  const t = useTexts();
  const { run, message } = useAction();
  return (
    <form
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        const id = String(new FormData(event.currentTarget).get("list"));
        const name = mine.lists.find((list) => list.id === id)?.name ?? "";
        run(() => saveToList({ data: { id, slug } }), t.added(name));
      }}
    >
      {mine.lists.length > 0 && (
        <>
          <label htmlFor="list">{t.addToList}</label>{" "}
          <select id="list" name="list">
            {mine.lists.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>{" "}
          <button type="submit">{t.add}</button>{" "}
        </>
      )}
      <span role="status">{message}</span>{" "}
      <Link to="/my-lists">{t.myLists}</Link>
    </form>
  );
}
