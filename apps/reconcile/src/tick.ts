import { type GateReason, reconcileDue, type TaskStarter } from "@factory/core";
import { type Db, readGate, recordHeartbeat } from "@factory/db";
import { statusOf } from "@factory/sandbox";

export type TickResult = { at: string; started: { runId: string } | null; reasons: GateReason[]; throttled?: true };

/**
 * Starts reconcile only when something is due, since every run is billed. The tick's UTC minute names the run, so a
 * second start in the same minute returns the first run. Render answers 429 when two cron runs land seconds apart and
 * hit its task-run rate limit; that minute is skipped rather than failed, because the wake stays due for the next one.
 */
export async function tick(tasks: TaskStarter, db: Db, now: Date): Promise<TickResult> {
  const minute = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
  const at = minute.toISOString();
  const reasons = reconcileDue(await readGate(db), now);
  let started: { runId: string } | null = null;
  let throttled = false;
  if (reasons.length > 0) {
    try {
      started = await tasks.start("reconcile", [{ at }], `reconcile:${at}`);
    } catch (error) {
      if (statusOf(error) !== 429) throw error;
      throttled = true;
    }
  }
  await recordHeartbeat(db, { name: "cron", detail: { started: started !== null, reasons } }, minute);
  return throttled ? { at, started, reasons, throttled: true } : { at, started, reasons };
}
