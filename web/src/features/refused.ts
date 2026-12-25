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
  | "bad_video"
  | "video_failed"
  | "bad_drawing"
  | "pdf_too_big"
  | "was_sponsored"
  | "not_published"
  | "no_payments"
  | "bad_form"
  | "bad_vat"
  | "bad_logo"
  | "too_many_checkouts"
  | "too_many_withdrawals"
  | "no_links"
  | "look_in_mollie"
  | "ask_mollie_later"
  | "gesture_taken"
  | "payment_failed"
  | "not_ready"
  | "renewal_waits";

/** The rules say no. The code tells the page or the app why. */
export class Refused extends Error {
  constructor(readonly code: RefusedCode) {
    super(code); // a page only gets the message
  }
}
