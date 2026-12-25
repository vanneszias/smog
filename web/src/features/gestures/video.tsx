import { useState } from "react";
import { SponsorCredit } from "../sponsoring/credit";
import type { Sponsor } from "../sponsoring/shown";

/** The last 4 seconds, or the last half of a short video. */
const isAtEnd = ({ currentTime, duration }: HTMLVideoElement) =>
  currentTime >= duration - Math.min(4, duration / 2);

/** The gesture, looping and without sound. At the end it shows the sponsor. */
export function GestureVideo(props: {
  label: string;
  videoUrl: string;
  sponsor?: Sponsor;
}) {
  const [showsSponsor, setShowsSponsor] = useState(false);

  return (
    <div style={{ position: "relative", width: 270 }}>
      <video
        src={props.videoUrl}
        aria-label={props.label}
        width={270}
        height={360}
        controls
        loop
        muted
        playsInline
        onTimeUpdate={(event) => setShowsSponsor(isAtEnd(event.currentTarget))}
      />
      {props.sponsor && showsSponsor && (
        // Only to look at: the page also says it in text. Clicks go to the video.
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            insetInline: 0,
            top: 0,
            background: "Canvas",
            overflowWrap: "anywhere",
            pointerEvents: "none",
          }}
        >
          <SponsorCredit sponsor={props.sponsor} />
        </div>
      )}
    </div>
  );
}
