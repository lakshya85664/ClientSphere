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
const list = async (t, k = "deal") =>
  (await call(t, "get", "/records?type=" + k).expect(200)).body.rows;
const d = "/records/" + (await list(a))[0].id;
test("authentication and rotation", async () => {
  await call().expect(401);
  const t = await login("admin");
  const n = (await call(t, "post", "/refresh", {}).expect(200)).body.token;
  await call(t).expect(401);
  await call(n, "post", "/logout", {}).expect(200);
  await call(n).expect(401);
});
test("tenant, team and manager visibility", async () => {
  assert.equal((await list(x)).length, 0);
  assert.equal((await list(await login("mira"))).length, 6);
  await call(x, "get", d).expect(404);
  await call(await login("sam"), "get", d).expect(404);
});
test("share, block delegation, revoke", async () => {
  await call(b, "get", d).expect(404);
  await call(a, "post", d + "/share", { member: "sam" }).expect(403);
  await call(a, "post", d + "/share", { member: "dev" }).expect(200);
  await call(b, "get", d).expect(200);
  await call(b, "post", d + "/share", { member: "arya" }).expect(403);
  await call(a, "post", d + "/share", { member: "dev", remove: true }).expect(
    200,
  );
  await call(b, "get", d).expect(404);
});
test("stale concurrent writes and invalid transition", async () => {
  await call(a, "patch", d, { version: 1, stage: "Won" }).expect(422);
  assert.deepEqual(
    (
      await Promise.all(
        ["One", "Two"].map((name) => call(a, "patch", d, { version: 1, name })),
      )
    )
      .map((r) => r.status)
      .sort(),
    [200, 409],
  );
});
test("relationship integrity and field restriction", async () => {
  const s = await login("ria"),
    [r] = await list(s, "contact");
  assert.equal(r.email, null);
  const path = "/records/" + r.id;
  assert.equal((await call(s, "get", path)).body.links.length, 2);
  await call(s, "patch", path, { name: "X", version: 1 }).expect(403);
  await call(a, "post", path + "/link", { company: r.id }).expect(400);
  await call(x, "get", path).expect(404);
});
test("case insensitive duplicate and input validation", async () => {
  await call(a, "post", "/records", {
    kind: "contact",
    name: "X",
    email: "NILA@example.test",
  }).expect(409);
  await call(a, "post", "/records", {
    kind: "deal",
    name: "X",
    amount: -1,
  }).expect(400);
});
test("create, activity, delete cascade", async () => {
  const { id } = (
    await call(a, "post", "/records", { name: "Demo", kind: "deal" }).expect(
      200,
    )
  ).body;
  const path = "/records/" + id;
  await call(a, "post", path + "/events", {
    action: "Call",
    body: "Review",
  }).expect(200);
  assert.equal((await call(a, "get", path)).body.events.length, 2);
  await call(a, "delete", path, { version: 1 }).expect(200);
  await call(a, "get", path).expect(404);
});
test.after(() => db.close());
