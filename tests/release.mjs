import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { fixture } from "../api/local.mjs";
import { password } from "../api/app.mjs";
const { db, app } = await fixture();
const call = (token = "", method = "get", path = "/records?type=deal", body) =>
  request(app)
    [method]("/api/v1" + path)
    .set("Authorization", "Bearer " + token)
    .send(body);
const login = async (id, org = "atlas") =>
  (
    await call("", "post", "/login", {
      org,
      id,
      secret: password("x".repeat(40), org, id),
    }).expect(200)
  ).body.token;
const a = await login("arya"),
  b = await login("dev"),
  x = await login("admin", "orbit");
const admin = await login("admin"),
  sam = await login("sam");
test("pipeline lifecycle and scoped forecast weight input", async () => {
  const config = {
    name: "Renewals",
    discovery: 10,
    qualified: 60,
    proposal: 90,
  };
  await call(a, "post", "/pipelines", { slug: "renewals", ...config }).expect(
    403,
  );
  await call(admin, "post", "/pipelines", {
    slug: "renewals",
    ...config,
  }).expect(200);
  await call(x, "patch", "/pipelines/renewals", config).expect(404);
  await call(admin, "patch", "/pipelines/renewals", {
    ...config,
    discovery: 99,
  }).expect(400);
  const { id } = (
    await call(a, "post", "/records", {
      name: "Renewal",
      kind: "deal",
      amount: 1000,
      pipeline: "renewals",
    }).expect(200)
  ).body;
  await call(x, "post", "/records", {
    name: "No",
    kind: "deal",
    pipeline: "renewals",
  }).expect(404);
  const old = global.fetch;
  try {
    global.fetch = async (url, { body }) => ({
      ok: true,
      json: async () => JSON.parse(body),
    });
    const rows = (
      await call(admin, "get", "/forecast?pipeline=renewals").expect(200)
    ).body;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].weight, 10);
  } finally {
    global.fetch = old;
  }
  await call(admin, "delete", "/pipelines/renewals", {}).expect(409);
  await call(a, "patch", "/records/" + id, {
    version: 1,
    amount: 2000,
    plan: "Renewal offer",
  }).expect(200);
  await call(a, "delete", "/records/" + id, { version: 2 }).expect(200);
  await call(admin, "delete", "/pipelines/renewals", {}).expect(200);
  await call(admin, "delete", "/pipelines/default", {}).expect(409);
});
test("wrong assignment remediation revokes old team shares", async () => {
  const { id } = (
    await call(a, "post", "/records", {
      kind: "deal",
      name: "Wrong assignment",
    }).expect(200)
  ).body;
  const p = "/records/" + id;
  await call(a, "post", p + "/share", { member: "dev" }).expect(200);
  await call(a, "post", p + "/assign", { owner: "sam", version: 1 }).expect(
    403,
  );
  await call(await login("mira"), "post", p + "/assign", {
    owner: "sam",
    version: 1,
  }).expect(403);
  await call(admin, "post", p + "/assign", { owner: "sam", version: 1 }).expect(
    200,
  );
  await call(b, "get", p).expect(404);
  await call(a, "get", p).expect(404);
  await call(sam, "get", p).expect(200);
  await call(admin, "post", p + "/assign", {
    owner: "arya",
    version: 2,
  }).expect(200);
  await call(sam, "get", p).expect(404);
});
test("scope priority and diagnostics", async () => {
  await call(a, "get", "/diagnostics").expect(403);
  assert.equal((await call(x, "get", "/priority").expect(200)).body.length, 0);
  const diag = (await call(admin, "get", "/diagnostics").expect(200)).body;
  assert.ok(diag.records.length);
  assert.ok(diag.audit.length);
});
test("repeat upgrade 003 on populated data", async () => {
  const { readFileSync } = await import("node:fs");
  const before = (
    await db.query("select org,id,pipeline from records order by id")
  ).rows;
  await db.exec(readFileSync("db/003.sql", "utf8"));
  assert.deepEqual(
    (await db.query("select org,id,pipeline from records order by id")).rows,
    before,
  );
});
test.after(() => db.close());
