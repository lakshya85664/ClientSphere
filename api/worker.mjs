import pg from "pg";
import { writeFileSync } from "node:fs";
import { processOne } from "./jobs.mjs";
import { setTimeout as sleep } from "node:timers/promises";
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 4000,
});
let stop = false;
process.on("SIGTERM", () => {
  stop = true;
});
while (!stop) {
  let c,
    worked = false;
  try {
    c = await pool.connect();
    await c.query("begin");
    worked = await processOne(c);
    await c.query("commit");
    writeFileSync("/tmp/pulse", "ok");
  } catch {
    if (c) await c.query("rollback").catch(() => {});
    console.error(JSON.stringify({ event: "worker_unavailable" }));
  } finally {
    c?.release();
  }
  if (!worked) await sleep(2000);
}
await pool.end();
