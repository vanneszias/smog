export type RefusedCode =
  | "signed_out"
  | "wrong_code"
  | "too_many"
  | "not_found"
  | "too_many_lists"
  | "list_full"
  | "list_changed"
  | "last_admin"
  | "not_allowed"
  | "changed"
  | "no_video"
  | "no_name"
  | "video_failed"
  | "bad_drawing"
  | "pdf_too_big";

/** The rules say no. The code tells the page or the app why. */
export class Refused extends Error {
  constructor(readonly code: RefusedCode) {
    super(code); // a page only gets the message
  }
}
