import type Hls from "hls.js";
import { useEffect, useRef, useState } from "react";
import { SponsorCredit } from "../sponsoring/credit";
import type { Sponsor } from "../sponsoring/shown";

const HLS_TYPE = "application/vnd.apple.mpegurl";

/** The last 4 seconds, or the last half of a short video. */
const isAtEnd = ({ currentTime, duration }: HTMLVideoElement) =>
  currentTime >= duration - Math.min(4, duration / 2);

/** The gesture, looping and without sound. At the end it shows the sponsor. */
export function GestureVideo(props: {
  label: string;
  playbackId: string;
  sponsor?: Sponsor;
}) {
  const [showsSponsor, setShowsSponsor] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const src = `https://stream.mux.com/${props.playbackId}.m3u8`;

  useEffect(() => {
    const video = ref.current;
    if (!video) return;

    let hls: Hls | undefined;
    let gone = false;
    const loadPlayer = async () => {
      try {
        const { default: HlsLight } = await import("hls.js/light");
        if (gone || !HlsLight.isSupported()) return;
        hls = new HlsLight();
        hls.loadSource(src);
        hls.attachMedia(video);
      } catch (error) {
        console.error("[video] Failed to load the player:", error);
      }
    };

    // Some browsers say "maybe" and then fail, so try first and load the
    // player when that goes wrong.
    if (video.canPlayType(HLS_TYPE)) {
      video.addEventListener("error", loadPlayer, { once: true });
      video.src = src;
    } else {
      loadPlayer();
    }
    return () => {
      gone = true;
      video.removeEventListener("error", loadPlayer);
      hls?.destroy();
    };
  }, [src]);

  return (
    <div style={{ position: "relative", width: 270 }}>
      <video
        ref={ref}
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
