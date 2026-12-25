import type { OldSponsorship } from "./read";

type Sponsorship = Pick<
  OldSponsorship,
  | "_creationTime"
  | "status"
  | "originalVideoPlaybackId"
  | "previewVideoPlaybackId"
  | "sponsoredVideoPlaybackId"
>;

/**
 * The old app put the video with the sponsor in it on the gesture itself. This finds the
 * gesture's own video again. The original of one sponsorship can be the video of an
 * earlier one, so we follow them until there is no sponsor left. The active one goes
 * first, then the newest. Gives nothing when it only finds videos of sponsors.
 */
export function ownVideo(
  playbackId: string,
  sponsorships: Sponsorship[],
): string | undefined {
  const left = sponsorships.toSorted(
    (a, b) =>
      Number(b.status === "active") - Number(a.status === "active") ||
      b._creationTime - a._creationTime,
  );
  const shows = (video: string) => (row: Sponsorship) =>
    row.sponsoredVideoPlaybackId === video ||
    row.previewVideoPlaybackId === video;
  let video = playbackId;
  for (;;) {
    const index = video ? left.findIndex(shows(video)) : -1;
    const [found] = index < 0 ? [] : left.splice(index, 1);
    if (!found) break;
    video = found.originalVideoPlaybackId;
  }
  const isOwn = video ? !sponsorships.some(shows(video)) : !playbackId;
  return isOwn ? video : undefined;
}
