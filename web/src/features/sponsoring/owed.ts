/**
 * What must go back to the payer. `owed_cents` is all of it that we did not pay back
 * yet. The bank can take money back too, and the database subtracts that:
 * `refund_cents` is what is left for an admin to do. This is the SET of an UPDATE, so
 * that the status always fits. Only for a payment that is paid.
 */
export const setOwed = (
  owed: string,
  chargedBack = "charged_back_cents",
  isOver = "status = 'refunded'",
) => `owed_cents = ${owed}, charged_back_cents = ${chargedBack},
  status = CASE WHEN ${owed} > ${chargedBack} THEN 'refund_needed'
    WHEN ${owed} > 0 OR ${isOver} THEN 'refunded' ELSE 'paid' END`;
