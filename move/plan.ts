import { createHash } from "node:crypto";
import { AccountChanges, Email } from "../web/src/features/account/rules";
import {
  CategoryInput,
  GestureInput,
  ownVideos,
} from "../web/src/features/admin/rules";
import {
  normalizeText,
  slugify,
  withFreeSlug,
} from "../web/src/features/admin/slugs";
import {
  maxGestures,
  maxLists,
  NewList,
} from "../web/src/features/lists/rules";
import { SponsorInput } from "../web/src/features/sponsoring/rules";
import {
  type Mask,
  maskList,
  maskPayment,
  maskPerson,
  maskSponsor,
} from "./mask";
import { mollieIdOf, paymentOf, stateOf } from "./payment";
import { type Backup, type Person, Tally } from "./read";
import type { Row } from "./sql";
import { ownVideo } from "./video";

// Turns the backup into the rows of the new database. Changes nothing itself.

/** What the new database has already. */
export type Existing = {
  user: { id: string; email: string }[];
  gesture: {
    id: string;
    slug: string;
    legacyId: string | null;
    video: string | null;
    published: number;
    updatedAt: number;
    hasText: number;
  }[];
  category: { id: string; slug: string }[];
  list: { id: string; ownerId: string; isFavorites: number }[];
  favorite: { listId: string; gestureId: string; position: number }[];
  payment: { id: string; mollieId: string | null }[];
  sponsorship: { id: string; gestureId: string; isRunning: number }[];
};

/** We import these once. Deleted in this order, with what hangs on them. */
export const once = ["sponsorship", "payment", "list", "user"] as const;

export const tables = [
  "user",
  "category",
  "gesture",
  "gesture_text",
  "gesture_category",
  "list",
  "list_item",
  "payment",
  "sponsorship",
] as const; // a row comes after the rows it points to
export type Rows = Record<(typeof tables)[number], Row[]>;

type OldList = Backup["gesture_lists"][number];
type GuestList = { name: string; notes?: string; items: string[] };
export type Guest = { id: string; favorites: string[]; lists: GuestList[] };

const sha256 = (text: string) => createHash("sha256").update(text).digest();

/** The same id every time, so the import can run again. */
export function newId(table: string, oldId: string): string {
  const bytes = sha256(`smog-convex:${table}:${oldId}`).subarray(0, 16);
  bytes.writeUInt8((bytes.readUInt8(6) & 0x0f) | 0x80, 6);
  bytes.writeUInt8((bytes.readUInt8(8) & 0x3f) | 0x80, 8);
  return bytes
    .toString("hex")
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/** Owns the lists that guests shared, so their links keep working. Gets no email, so nobody signs in. */
const linkOwner = {
  id: newId("user", "shared lists of guests"),
  email: "oude-gedeelde-lijsten@example.invalid",
  name: "Oude gedeelde lijsten",
  email_verified: 1,
  role: "user",
  locale: "nl",
  created_at: Date.UTC(2026, 11, 25),
  updated_at: Date.UTC(2026, 11, 25),
};

const groupBy = <T>(rows: T[], key: (row: T) => string) =>
  rows.reduce((groups, row) => {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
    return groups;
  }, new Map<string, T[]>());

const isDouble = <T>(values: T[]) => new Set(values).size < values.length;

export async function makePlan(
  backup: Backup,
  people: Map<string, Person>,
  found: Existing,
  mask: Mask,
  again = false,
) {
  const problems = new Tally(); // one is enough to stop
  const notes = new Tally(); // what the owner should know
  const rows = Object.fromEntries(
    tables.map((table) => [table, []]),
  ) as unknown as Rows;

  // What an import made before. The ids are always the same, with every mask.

  const made = new Set([
    linkOwner.id,
    ...backup.users.flatMap(({ _id }) => [
      newId("user", _id),
      newId("list", `favorites:${_id}`),
    ]),
    ...backup.gesture_lists.map(({ _id }) => newId("list", _id)),
    ...backup.sponsorships.flatMap((row) => [
      newId("sponsorship", row._id),
      newId("payment", mollieIdOf(row) ?? ""),
    ]),
  ]);
  const remove = Object.fromEntries(
    once.map((table) => [
      table,
      found[table].map(({ id }) => id).filter((id) => made.has(id)),
    ]),
  ) as Record<(typeof once)[number], string[]>;
  if (!again && once.some((table) => remove[table].length)) {
    problems.add(
      "the import ran before: its people, lists or payments are there",
    );
  }
  /** What stays. */
  const existing = {
    ...found,
    user: found.user.filter(({ id }) => !made.has(id)),
    list: found.list.filter(
      ({ id, ownerId }) => !made.has(id) && !made.has(ownerId),
    ),
    payment: found.payment.filter(({ id }) => !made.has(id)),
    sponsorship: found.sponsorship.filter(({ id }) => !made.has(id)),
  };

  // Gestures and categories

  const sponsorshipsOf = groupBy(backup.sponsorships, (row) => row.gestureId);
  const slugs = new Set(existing.gesture.map(({ slug }) => slug));
  async function freeSlug(name: string) {
    let free = "";
    await withFreeSlug("gesture", name, async (slug) => {
      if (slugs.has(slug)) {
        throw new Error("UNIQUE constraint failed: gesture.slug");
      }
      slugs.add(slug);
      free = slug;
    });
    return free;
  }

  const categories = new Map<string, string>(); // old id, new id
  const categorySlugs = new Set<string>();
  const shownCategories = backup.categories
    .filter(({ isActive }) => isActive)
    .sort((a, b) => (normalizeText(a.name) < normalizeText(b.name) ? -1 : 1));
  for (const [position, { _id, name }] of shownCategories.entries()) {
    const { data } = CategoryInput.safeParse({ nl: name, en: "", fr: "" });
    if (!data) {
      problems.add("categories: name does not fit");
      continue;
    }
    // The old id is not kept in the new table, so the name must match.
    const slug = slugify(data.nl) || "category";
    if (categorySlugs.has(slug)) {
      problems.add("categories: two with the same slug");
    }
    categorySlugs.add(slug);
    const known = existing.category.find((row) => row.slug === slug);
    const id = known?.id ?? newId("category", _id);
    categories.set(_id, id);
    if (!known) rows.category.push({ id, slug, name_nl: data.nl, position });
  }
  notes.add(
    "categories skipped, never shown",
    backup.categories.length - shownCategories.length,
  );

  const gestures = new Map<string, { id: string; slug: string }>(); // by old id
  const knownGestures = new Map(
    existing.gesture.map((row) => [row.legacyId, row]),
  );
  const oldCategories = new Set(backup.categories.map(({ _id }) => _id));
  const playbackIds: string[] = [];
  const NlText = GestureInput.shape.texts.shape.nl;
  for (const old of backup.gestures) {
    const { data: text } = NlText.safeParse({
      name: old.name,
      description: old.info,
      // One long text in the old app: "gorilla/alle apen".
      keywords: old.concept.join("/").replaceAll("/", ","),
    });
    if (!text) {
      problems.add("gestures: name, info or concept does not fit");
      continue;
    }
    const mine = sponsorshipsOf.get(old._id) ?? [];
    const video = ownVideo(old.playbackId, mine);
    if (video === undefined) problems.add("gestures: own video is lost");
    if (video && !/^[A-Za-z0-9]{10,100}$/.test(video)) {
      problems.add("gestures: strange playbackId");
    }
    if (video !== old.playbackId) notes.add("gestures: own video is back");
    if (old.isActive && !video) {
      notes.add("gestures: was shown without a video, comes in unpublished");
    }

    const known = knownGestures.get(old._id);
    const id = known?.id ?? newId("gesture", old._id);
    const slug = known?.slug ?? (await freeSlug(text.name));
    gestures.set(old._id, { id, slug });
    const ours = {
      video: video ? `videos/${video}.mp4` : null,
      published: Number(old.isActive && Boolean(video)),
      updated_at: Math.round(old.lastUpdated),
    };
    // An admin can have changed it since. Only the video can still be of a sponsor.
    const keepsVideo = known?.video?.startsWith(ownVideos) || !video;
    if (video && !(known && keepsVideo)) playbackIds.push(video);
    if (!known || (!keepsVideo && known.video !== ours.video)) {
      rows.gesture.push({
        id,
        slug,
        legacy_id: old._id,
        video: ours.video,
        published: known?.video ? known.published : ours.published,
        updated_at: Math.max(ours.updated_at, (known?.updatedAt ?? 0) + 1),
      });
    }
    if (!known?.hasText) {
      rows.gesture_text.push({
        gesture_id: id,
        locale: "nl",
        name: text.name,
        sort_name: normalizeText(text.name),
        description: text.description,
        keywords: text.keywords,
      });
    }
    if (known) {
      notes.add("gestures: there already, its text and categories stay");
      continue;
    }
    for (const oldCategory of new Set(old.categoryIds)) {
      const category_id = categories.get(oldCategory);
      if (category_id) {
        rows.gesture_category.push({ gesture_id: id, category_id });
      } else if (oldCategories.has(oldCategory)) {
        notes.add("gestures: link skipped, category was never shown");
      } else notes.add("gestures: link skipped, category was deleted");
    }
  }

  // People

  const users = new Map<string, { id: string; email: string }>(); // by old id
  const guestIds = new Map<string, string>(); // by old id
  const usersByEmail = new Map(existing.user.map((row) => [row.email, row]));
  const skipped = new Set<string>();
  for (const old of backup.users) {
    if (old.guestId && !old.workosId) {
      guestIds.set(old._id, old.guestId);
      continue;
    }
    if (!old.workosId || old.guestId) {
      problems.add("users: not clear if it is a guest or an account");
      continue;
    }
    if (old.role !== undefined && !["user", "admin"].includes(old.role)) {
      problems.add("users: unknown role");
    }
    const person = people.get(old.workosId);
    if (!person) {
      skipped.add(old._id);
      continue;
    }
    if (
      !Email.safeParse(person.email).success ||
      !AccountChanges.safeParse({ name: person.name }).success
    ) {
      problems.add("CSV: email or name does not fit");
    }
    const ownId = newId("user", old._id);
    const role = old.role ?? "user";
    const shown = maskPerson(mask, { ...person, role }, ownId, users.size + 1);
    const known = usersByEmail.get(shown.email);
    users.set(old._id, { id: known?.id ?? ownId, email: person.email });
    if (known) {
      notes.add("accounts: there already, only their lists are added");
      continue;
    }
    rows.user.push({
      id: ownId,
      ...shown,
      email_verified: 1,
      locale: "nl",
      created_at: Math.round(old.createdAt),
      updated_at: Math.round(old.lastActiveAt),
    });
  }
  if (isDouble([...users.values()].map(({ email }) => email))) {
    problems.add("CSV: two accounts with the same email");
  }
  for (const email of mask?.keep ?? []) {
    if (![...users.values()].some((user) => user.email === email)) {
      problems.add("--keep: nobody has this email");
    }
  }
  notes.add("accounts skipped, not in the CSV", skipped.size);

  // Favorites and lists

  const oldUsers = new Set(backup.users.map(({ _id }) => _id));
  const itemsOf = groupBy(backup.gesture_list_items, (row) => row.listId);
  const oldLists = new Set(backup.gesture_lists.map(({ _id }) => _id));
  for (const { listId, gestureId } of backup.gesture_list_items) {
    if (!oldLists.has(listId)) problems.add("gesture_list_items: no list");
    if (!gestures.has(gestureId))
      problems.add("gesture_list_items: no gesture");
  }
  /** Oldest first, each gesture once. */
  const itemsIn = (list: OldList | undefined) =>
    (itemsOf.get(list?._id ?? "") ?? [])
      .toSorted((a, b) => a.position - b.position || a.createdAt - b.createdAt)
      .map(({ gestureId }) => gestureId);

  const favoritesOf = groupBy(backup.user_favorites, (row) => row.userId);
  for (const { userId, gestureId } of backup.user_favorites) {
    if (!oldUsers.has(userId)) notes.add("favorites skipped, of nobody");
    if (!gestures.has(gestureId)) problems.add("user_favorites: no gesture");
  }
  const listsOf = groupBy(backup.gesture_lists, (row) => row.ownerId);
  const tokenOf = (list: OldList) => {
    if (list.visibility === "shared") return list.viewShareToken ?? null;
    if (list.viewShareToken)
      notes.add("lists: old link of a private list dropped");
    return null;
  };
  for (const list of backup.gesture_lists) {
    if (!oldUsers.has(list.ownerId)) problems.add("gesture_lists: no owner");
    if (!["private", "shared"].includes(list.visibility)) {
      problems.add("gesture_lists: unknown visibility");
    }
    if (list.visibility === "shared" && !list.viewShareToken) {
      problems.add("gesture_lists: shared without a link");
    }
  }

  /** What one person has. The old app moved a person's `user_favorites` to the list with
   * favorites when they changed something, and showed both until then. So do we. */
  function belongings(oldUserId: string) {
    const all = listsOf.get(oldUserId) ?? [];
    const [favoriteList, ...more] = all.filter((row) => row.isDefaultFavorites);
    if (more.length) problems.add("gesture_lists: two lists with favorites");
    const older = (favoritesOf.get(oldUserId) ?? [])
      .toSorted((a, b) => a.createdAt - b.createdAt)
      .map(({ gestureId }) => gestureId);
    const favorites = [...new Set([...itemsIn(favoriteList), ...older])];

    const own = all
      .filter((row) => !row.isDefaultFavorites)
      .flatMap((old) => {
        const items = [...new Set(itemsIn(old))];
        const { data } = NewList.safeParse({
          name: old.name,
          notes: old.description,
        });
        if (!data) problems.add("gesture_lists: name or notes do not fit");
        if (items.length > maxGestures) {
          problems.add("gesture_lists: too many gestures");
        }
        return data ? [{ old, items, ...data, notes: data.notes ?? "" }] : [];
      });
    if (own.length > maxLists) problems.add("gesture_lists: too many lists");
    return { favoriteList, favorites, own };
  }

  function addList(id: string, list: Row, items: string[]) {
    rows.list.push({ id, ...list });
    for (const [position, gestureId] of items.entries()) {
      const gesture_id = gestures.get(gestureId)?.id ?? "";
      rows.list_item.push({ list_id: id, gesture_id, position: position + 1 });
    }
  }

  function addOwnList(
    owner_id: string,
    old: OldList,
    {
      name,
      notes,
      token,
    }: { name: string; notes: string; token: string | null },
    items: string[],
  ) {
    const row = {
      owner_id,
      name,
      notes,
      is_favorites: 0,
      share_token: token,
      updated_at: Math.round(old.updatedAt),
    };
    addList(newId("list", old._id), row, items);
  }

  /** Makes a normal list of favorites that have a link. Says if they had one. */
  function shareFavorites(
    owner_id: string,
    email: string,
    name: string,
    old: OldList | undefined,
    favorites: string[],
  ) {
    const token = old ? tokenOf(old) : null;
    if (!old || !token) return false;
    if (favorites.length > maxGestures) {
      problems.add("gesture_lists: too many shared favorites for one list");
    }
    const list = maskList(mask, email, { name, notes: "", token }, 0);
    addOwnList(owner_id, old, { ...list, name }, favorites);
    return true;
  }

  /** These people get no list here, or not all. The links they shared must work. */
  function keepLinks(
    who: string,
    { own, favoriteList, favorites }: ReturnType<typeof belongings>,
  ) {
    for (const { old, items, name, notes: typed } of own) {
      const list = { name, notes: typed, token: tokenOf(old) };
      if (!list.token) continue;
      addOwnList(
        linkOwner.id,
        old,
        maskList(mask, "", list, ++listNumber),
        items,
      );
      notes.add(`${who}: shared lists, in the database`);
    }
    if (
      shareFavorites(linkOwner.id, "", "Favorieten", favoriteList, favorites)
    ) {
      notes.add(`${who}: shared lists, in the database`);
    }
  }

  const knownFavorites = new Map(
    existing.list.flatMap((row) =>
      row.isFavorites ? [[row.ownerId, row.id]] : [],
    ),
  );
  const favoritesIn = groupBy(existing.favorite, (row) => row.listId);
  /** The old favorites come before the ones of the new app. */
  function addToFavorites(list_id: string, favorites: string[]) {
    const there = favoritesIn.get(list_id) ?? [];
    const has = new Set(there.map((row) => row.gestureId));
    const added = favorites
      .map((oldId) => gestures.get(oldId)?.id ?? "")
      .filter((id) => !has.has(id));
    const first = Math.min(1, ...there.map((row) => row.position));
    for (const [index, gesture_id] of added.entries()) {
      const position = first - added.length + index;
      rows.list_item.push({ list_id, gesture_id, position });
    }
  }

  let listNumber = 0;
  for (const [oldUserId, { id: owner_id, email }] of users) {
    const { favoriteList, favorites, own } = belongings(oldUserId);
    // Without favorites the site makes the list later.
    const known = knownFavorites.get(owner_id);
    if (known) addToFavorites(known, favorites);
    else if (favorites.length) {
      const list = {
        owner_id,
        name: "Favorites",
        notes: "",
        is_favorites: 1,
        share_token: null,
        updated_at: Math.round(
          Math.max(
            favoriteList?.updatedAt ?? 0,
            ...(favoritesOf.get(oldUserId) ?? []).map((row) => row.createdAt),
          ),
        ),
      };
      addList(newId("list", `favorites:${oldUserId}`), list, favorites);
    }
    for (const { old, items, name, notes: typed } of own) {
      const list = { name, notes: typed, token: tokenOf(old) };
      const shown = maskList(mask, email, list, ++listNumber);
      addOwnList(owner_id, old, shown, items);
    }
    // Nobody can stop sharing favorites in the new app. A normal list, they can.
    const isShared = shareFavorites(
      owner_id,
      email,
      "Favorieten (gedeeld)",
      favoriteList,
      favorites,
    );
    if (isShared) {
      notes.add("favorites: shared with a link, now also a normal list");
      if (own.length >= maxLists) {
        problems.add("gesture_lists: no room for the shared favorites");
      }
    }
  }
  for (const oldUserId of skipped) {
    const all = belongings(oldUserId);
    notes.add(
      "favorites skipped, account not in the CSV",
      all.favorites.length,
    );
    notes.add(
      "lists skipped, account not in the CSV",
      all.own.filter(({ old }) => old.visibility !== "shared").length,
    );
    keepLinks("not in the CSV", all);
  }

  // Guests. One guest can have two rows in the old database.

  const guests: Guest[] = [];
  const slugOf = (oldId: string) => gestures.get(oldId)?.slug ?? "";
  const byGuest = groupBy([...guestIds], ([, guestId]) => guestId);
  for (const [guestId, same] of byGuest) {
    const all = same.map(([oldUserId]) => belongings(oldUserId));
    const favorites = [...new Set(all.flatMap((one) => one.favorites))];
    const lists = all.flatMap(({ own }) => own);
    for (const one of all) keepLinks("guests", one);
    if (lists.length > maxLists) problems.add("gesture_lists: too many lists");
    if (!favorites.length && !lists.length) continue;
    guests.push({
      id: sha256(guestId).toString("hex"),
      favorites: favorites.map(slugOf),
      lists: lists.map(({ items, name, notes: typed }) => {
        const list = { name, notes: typed, token: null };
        const shown = maskList(mask, "", list, ++listNumber);
        return {
          name: shown.name,
          ...(shown.notes && { notes: shown.notes }),
          items: items.map(slugOf),
        };
      }),
    });
  }
  notes.add("guests with two rows, now one", guestIds.size - byGuest.size);
  if (rows.list.some((row) => row.owner_id === linkOwner.id)) {
    rows.user.push(linkOwner);
  }
  if (isDouble(rows.list.flatMap((row) => row.share_token ?? []))) {
    problems.add("gesture_lists: double viewShareToken");
  }

  // Sponsoring

  const logos: string[] = [];
  const checkPayments: string[] = [];
  const knownPayments = new Set(existing.payment.map((row) => row.mollieId));
  const byPayment = groupBy(
    backup.sponsorships,
    (row) => mollieIdOf(row) ?? row._id,
  );
  for (const group of byPayment.values()) {
    const payment = paymentOf(group, backup.paidByHand, problems, notes);
    const mollieId = String(payment?.mollie_id);
    const payment_id = payment ? newId("payment", mollieId) : null;
    if (payment && payment_id) {
      const row = { id: payment_id, ...payment };
      const shown = maskPayment(mask, row, rows.payment.length + 1);
      rows.payment.push(shown);
      if (knownPayments.has(String(shown.mollie_id))) {
        problems.add(
          "payments: the new database has one with the same Mollie id",
        );
      }
      if (
        payment.status === "paid" &&
        group.some(({ status }) => status === "rejected")
      ) {
        checkPayments.push(mollieId);
      }
    }
    for (const old of group) {
      const gesture = gestures.get(old.gestureId);
      if (!gesture) {
        problems.add("sponsorships: no gesture");
        continue;
      }
      // The text in the video. It is what they paid for, so we never cut it.
      const { data: name = "" } = SponsorInput.shape.sponsorName.safeParse(
        old.overlayText,
      );
      if (!name) problems.add("sponsorships: overlayText does not fit");
      const { status, end_reason } = stateOf(old) ?? {};
      if (!status) {
        problems.add("sponsorships: unknown status");
        continue;
      }
      const ran = old.startDate > 0; // 0 means that it never started
      if (status === "approved" && !(ran && old.endDate > old.startDate)) {
        problems.add("sponsorships: active without a year");
      }
      const wasShown =
        ran && !["unpaid", "rejected"].includes(end_reason ?? status);
      const display_name =
        wasShown || !name
          ? name
          : maskSponsor(
              mask,
              old.sponsorEmail.trim().toLowerCase(),
              name,
              rows.sponsorship.length + 1,
            );
      if (old.hasLogo && ["approved", "review"].includes(status)) {
        logos.push(`${gesture.slug}\t${display_name}`);
      }
      rows.sponsorship.push({
        id: newId("sponsorship", old._id),
        payment_id,
        gesture_id: gesture.id,
        display_name,
        status,
        end_reason: end_reason ?? null,
        starts_at: ran ? Math.round(old.startDate) : null,
        ends_at: ran ? Math.round(old.endDate) : null,
        reminded_at: old.renewalReminderSentAt
          ? Math.round(old.renewalReminderSentAt)
          : null,
      });
    }
  }
  const running = rows.sponsorship.filter(({ status }) => status !== "ended");
  if (isDouble(running.map((row) => row.gesture_id))) {
    problems.add("sponsorships: two at once for one gesture");
  }
  const slugById = new Map(
    [...gestures.values()].map((row) => [row.id, row.slug]),
  );
  const taken = new Set(
    existing.sponsorship.flatMap((row) => (row.isRunning ? row.gestureId : [])),
  );
  for (const { gesture_id } of running) {
    if (!taken.has(String(gesture_id))) continue;
    const slug = slugById.get(String(gesture_id));
    problems.add(
      `sponsorships: the new database has another one that did not end for gesture "${slug}". End it there first`,
    );
  }
  notes.add("sponsorships that wait for a logo by hand", logos.length);

  notes.add(
    "payments: paid, then rejected. Look in Mollie if money must go back, the ids are in check-payments.txt",
    checkPayments.length,
  );

  return {
    rows,
    remove,
    guests,
    playbackIds,
    logos,
    checkPayments,
    problems,
    notes,
  };
}
export type Plan = Awaited<ReturnType<typeof makePlan>>;
