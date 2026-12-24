import type Hls from "hls.js";
import { useEffect, useRef } from "react";

const HLS_TYPE = "application/vnd.apple.mpegurl";

/** The gesture, looping and without sound. */
export function GestureVideo(props: { name: string; playbackId: string }) {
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
    <video
      ref={ref}
      aria-label={`Video van het gebaar ${props.name}`}
      width={320}
      height={180}
      controls
      loop
      muted
      playsInline
    />
  );
}
