export type Action =
  | "gesture.create"
  | "gesture.update"
  | "gesture.delete"
  | "category.create"
  | "category.update"
  | "category.move"
  | "category.delete"
  | "user.role"
  | "user.delete"
  | "sponsorship.approve"
  | "sponsorship.reject"
  | "sponsorship.stop"
  | "sponsorship.update"
  | "payment.paid"
  | "payment.refunded"
  | "withdrawal.link"
  | "withdrawal.refund"
  | "withdrawal.close";

/** Put this in a batch, right after a change. It only logs when that changed something. */
export const logChange = (
  db: D1Database,
  adminId: string,
  action: Action,
  targetId: string,
  logId: string = crypto.randomUUID(),
) =>
  db
    .prepare(
      `INSERT INTO log (id, user_id, action, target_id, created_at)
      SELECT ?1, ?2, ?3, ?4, ?5 WHERE changes() > 0`,
    )
    .bind(logId, adminId, action, targetId, Date.now());

export type LogEntry = {
  id: string;
  who: string | null; // null when that admin is gone
  action: Action;
  target: string; // its name, or its id when it is gone
  createdAt: number;
};

/** The newest 200. */
export async function getLog(db: D1Database): Promise<LogEntry[]> {
  const { results } = await db
    .prepare(
      `SELECT log.id, coalesce(nullif(admin.name, ''), admin.email) AS who, log.action,
        coalesce(gesture_text.name, category.name_nl, target.email,
          (SELECT display_name FROM sponsorship
            WHERE sponsorship.id = log.target_id OR payment_id = log.target_id LIMIT 1),
          (SELECT name FROM withdrawal WHERE id = log.target_id),
          log.target_id) AS target,
        log.created_at AS createdAt
      FROM log
      LEFT JOIN user AS admin ON admin.id = log.user_id
      LEFT JOIN user AS target ON target.id = log.target_id
      LEFT JOIN category ON category.id = log.target_id
      LEFT JOIN gesture_text
        ON gesture_text.gesture_id = log.target_id AND gesture_text.locale = 'nl'
      ORDER BY log.created_at DESC, log.rowid DESC
      LIMIT 200`,
    )
    .all<LogEntry>();
  return results;
}
