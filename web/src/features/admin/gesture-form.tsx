import { type ReactNode, useRef, useState } from "react";
import type { z } from "zod";
import { type Locale, locales } from "../../locales";
import { texts, useTexts } from "../../texts";
import { useAction } from "../../use-action";
import type { EditedCategory } from "./categories";
import type { EditedGesture } from "./gestures";
import { type GestureInput, maxDescription, maxName } from "./rules";
import { useAdminTexts } from "./texts";
import { sendVideo, waitForVideo } from "./upload";

type Input = z.input<typeof GestureInput>;

export function GestureForm({
  gesture,
  categories,
  canUpload,
  save,
  children,
}: {
  gesture?: EditedGesture;
  categories: EditedCategory[];
  canUpload: boolean;
  save: (input: Input) => Promise<unknown>;
  children?: ReactNode;
}) {
  const t = useTexts();
  const a = useAdminTexts();
  const { run, message } = useAction();
  const [progress, setProgress] = useState("");
  const isSaving = useRef(false);
  const sent = useRef<{ file: File; id: string }>(null);

  // Did something fail after sending? Then the next try uses the same upload.
  const upload = async (file: File) => {
    if (sent.current?.file !== file) {
      setProgress(a.sending);
      sent.current = { file, id: await sendVideo(file) };
    }
    setProgress(a.processing);
    await waitForVideo(sent.current.id);
    return sent.current.id;
  };

  const submit = async (form: HTMLFormElement) => {
    if (isSaving.current) return;
    isSaving.current = true;
    const { texts, categories, published } = readForm(form);
    const file = form.querySelector<HTMLInputElement>("#video")?.files?.[0];
    await run(async () => {
      const uploadId = file && (await upload(file));
      await save({ texts, categories, published, uploadId });
    }, t.saved);
    setProgress("");
    isSaving.current = false;
  };

  return (
    <form
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        submit(event.currentTarget);
      }}
    >
      <p id="keywords-help">{a.keywordsHelp}</p>
      {locales.map((locale) => (
        <TextFields
          key={locale}
          locale={locale}
          text={gesture?.texts[locale]}
        />
      ))}

      <fieldset>
        <legend>{t.categories}</legend>
        <p>{a.categoriesHelp}</p>
        <ul>
          {categories.map(({ id, nl }) => (
            <li key={id}>
              <label>
                <input
                  type="checkbox"
                  name="category"
                  value={id}
                  defaultChecked={gesture?.categories.includes(id)}
                />{" "}
                {nl}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      {children}
      {canUpload ? (
        <p>
          <label htmlFor="video">{a.newVideo}</label>{" "}
          <input id="video" type="file" accept="video/*" />
        </p>
      ) : (
        <p>{a.noMux}</p>
      )}
      <p>
        <label>
          <input
            type="checkbox"
            name="published"
            defaultChecked={gesture?.published === 1}
          />{" "}
          {a.published}
        </label>
      </p>
      <button type="submit">{t.save}</button>
      <p role="status">{message || progress}</p>
    </form>
  );
}

function TextFields({
  locale,
  text,
}: {
  locale: Locale;
  text: EditedGesture["texts"][Locale];
}) {
  const t = useTexts();
  const a = useAdminTexts();
  const isDutch = locale === "nl";
  return (
    <fieldset>
      <legend>{texts[locale].language}</legend>
      {!isDutch && <p id={`help-${locale}`}>{a.translationHelp}</p>}
      <p>
        <label htmlFor={`name-${locale}`}>{t.name}</label>{" "}
        <input
          id={`name-${locale}`}
          name={`name-${locale}`}
          lang={locale}
          maxLength={maxName}
          defaultValue={text?.name}
          required={isDutch}
          aria-describedby={isDutch ? undefined : `help-${locale}`}
        />
      </p>
      <p>
        <label htmlFor={`description-${locale}`}>{a.description}</label>{" "}
        <textarea
          id={`description-${locale}`}
          name={`description-${locale}`}
          lang={locale}
          maxLength={maxDescription}
          defaultValue={text?.description}
        />
      </p>
      <p>
        <label htmlFor={`keywords-${locale}`}>{t.keywords}</label>{" "}
        <textarea
          id={`keywords-${locale}`}
          name={`keywords-${locale}`}
          lang={locale}
          defaultValue={text?.keywords}
          aria-describedby="keywords-help"
        />
      </p>
    </fieldset>
  );
}

function readForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const textIn = (locale: Locale) => ({
    name: String(data.get(`name-${locale}`)),
    description: String(data.get(`description-${locale}`)),
    keywords: String(data.get(`keywords-${locale}`)),
  });
  return {
    texts: { nl: textIn("nl"), en: textIn("en"), fr: textIn("fr") },
    categories: data.getAll("category").map(String),
    published: data.has("published"),
  };
}
