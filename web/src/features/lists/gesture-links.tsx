import { Link } from "@tanstack/react-router";

export function GestureLinks({
  gestures,
}: {
  gestures: { slug: string; name: string }[];
}) {
  return (
    <ul>
      {gestures.map(({ slug, name }) => (
        <li key={slug}>
          <Link to="/gestures/$slug" params={{ slug }}>
            {name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
