import { slugify } from "./features/admin/slugs";

// Addresses of the old site. Old gesture ids are in `routes/gestures.$slug.tsx`.

const moved: Record<string, string> = {
  "/login": "/sign-in",
  "/callback": "/",
  "/lists": "/my-lists",
  "/success": "/sponsor",
  "/sponsor/success": "/sponsor",
  "/sponsor/edit": "/sponsor",
};

const withSearch = (path: string, name: string, value: string | null) =>
  value ? `${path}?${new URLSearchParams({ [name]: value })}` : path;

/** The new path, for an old address. Always a fixed path of ours, and the old query stays behind. */
export function newAddress({ pathname, searchParams }: URL) {
  const path = pathname.toLowerCase().replace(/\/+$/, "");
  const gestureId = searchParams.get("gestureId");

  if (path === "/gestures") {
    // The old site had names here, with commas. We filter on one slug.
    const [name = ""] = searchParams.get("category")?.split(",") ?? [];
    return name
      ? withSearch("/", "category", slugify(name))
      : withSearch("/", "q", searchParams.get("q"));
  }
  if (path === "/sponsors" || (path === "/sponsor" && gestureId)) {
    return withSearch("/sponsor", "gesture", gestureId);
  }
  if (path.startsWith("/sponsors/")) return "/sponsor";
  return moved[path];
}
