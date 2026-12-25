/**
 * The SET of an UPDATE for a payment that is paid. We only write down facts: what must
 * go back in total, what went back, and what the bank took. The database computes
 * `refund_cents`, what is left for an admin. The status here follows the same sum.
 */
export const setOwed = ({
  owed = "owed_cents",
  refunded = "refunded_cents",
  chargedBack = "charged_back_cents",
}) => `owed_cents = ${owed}, refunded_cents = ${refunded},
  charged_back_cents = ${chargedBack},
  status = CASE WHEN ${owed} > ${refunded} + ${chargedBack} THEN 'refund_needed'
    WHEN ${owed} > 0 THEN 'refunded' ELSE 'paid' END`;
