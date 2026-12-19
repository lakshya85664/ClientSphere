import pg from "pg";
import { createClient } from "redis";
import { build } from "./app.mjs";
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 4000,
});
const redis = createClient({ url: process.env.REDIS_URL });
redis.on("error", () => console.error("Redis unavailable"));
await redis.connect();
pool.transaction = async (fn) => {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
};
const server = build(pool, process.env.APP_KEY, async () => {
  if (!redis.isReady) throw Error();
  await redis.ping();
}).listen(4500);
for (const sig of ["SIGTERM", "SIGINT"])
  process.on(sig, () =>
    server.close(async () => {
      redis.destroy();
      await pool.end();
    }),
  );
