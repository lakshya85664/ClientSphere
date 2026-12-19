import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { build } from "./app.mjs";
export async function fixture() {
  let db;
  const schema = "fixture_" + randomBytes(8).toString("hex");
  if (process.env.TEST_DB_NAME) {
    if (!/^clientsphere_test_[a-f0-9]{12}$/.test(process.env.TEST_DB_NAME))
      throw Error("Refusing database name");
    const url = new URL(process.env.DATABASE_URL);
    url.pathname = "/" + process.env.TEST_DB_NAME;
    const pool = new pg.Pool({
      connectionString: url.toString(),
      options: "-c search_path=" + schema,
      connectionTimeoutMillis: 4000,
    });
    await pool.query("create schema " + schema);
    pool.exec = (sql) => pool.query(sql);
    pool.transaction = async (fn) => {
      const c = await pool.connect();
      try {
        await c.query("begin");
        const out = await fn(c);
        await c.query("commit");
        return out;
      } catch (e) {
        await c.query("rollback");
        throw e;
      } finally {
        c.release();
      }
    };
    pool.close = async () => {
      await pool.query("drop schema " + schema + " cascade");
      await pool.end();
    };
    db = pool;
  } else db = new PGlite();
  for (const f of ["001", "002", "003", "seed"])
    await db.exec(readFileSync("db/" + f + ".sql", "utf8"));
  return { db, app: build(db, "x".repeat(40)) };
}
if (process.env.PREVIEW === "yes")
  (await fixture()).app.listen(4500, "127.0.0.1");
