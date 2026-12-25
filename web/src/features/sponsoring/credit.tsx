import { useTexts } from "../../texts";
import type { Sponsor } from "./shown";

export function SponsorCredit({ sponsor }: { sponsor: Sponsor }) {
  return (
    <p>
      {useTexts().sponsoredBy} <strong>{sponsor.name}</strong>
      {/* No alt: the name is right before it. */}
      {sponsor.logoUrl && (
        <>
          {" "}
          <img src={sponsor.logoUrl} alt="" height={48} />
        </>
      )}
    </p>
  );
}
