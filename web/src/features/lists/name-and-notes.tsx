import { useTexts } from "../../texts";
import { maxName, maxNotes } from "./rules";

export function NameAndNotes({
  name,
  notes,
}: {
  name?: string;
  notes?: string;
}) {
  const t = useTexts();
  return (
    <>
      <p>
        <label htmlFor="name">{t.name}</label>{" "}
        <input
          id="name"
          name="name"
          maxLength={maxName}
          defaultValue={name}
          required
        />
      </p>
      <p>
        <label htmlFor="notes">{t.notes}</label>{" "}
        <textarea
          id="notes"
          name="notes"
          maxLength={maxNotes}
          defaultValue={notes}
        />
      </p>
    </>
  );
}
