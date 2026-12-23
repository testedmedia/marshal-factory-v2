import { createDatabase } from "@factory/db";
import { renderTasks, workflowSlug } from "@factory/sandbox";
import { tick } from "./tick";

const apiKey = process.env.RENDER_API_KEY;
if (!apiKey) throw new Error("the reconcile cron needs RENDER_API_KEY in its environment");
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("the reconcile cron needs DATABASE_URL in its environment");
const database = createDatabase(databaseUrl, 1);
try {
  const result = await tick(renderTasks(apiKey, await workflowSlug(apiKey, process.env)), database.db, new Date());
  const msg = result.throttled ? "render rate limited the start; the next minute retries" : result.started ? "reconcile started" : "nothing due";
  console.info(JSON.stringify({ level: result.throttled ? "warn" : "info", component: "reconcile-cron", msg, ...result }));
} finally {
  await database.end();
}
