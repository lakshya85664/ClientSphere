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
import { processOne } from "../api/jobs.mjs";
import { createHmac, randomUUID } from "node:crypto";
const admin = await login("admin");
const newDeal = async () =>
  "/records/" +
  (
    await call(a, "post", "/records", {
      kind: "deal",
      name: "Fixture",
      amount: 200,
    }).expect(200)
  ).body.id;
test("rules respect role and recover after three failures without duplicate effects", async () => {
  const data = { title: "Review", minimum: 100, stage: "Qualified", delay: 0 };
  await call(a, "post", "/rules", data).expect(403);
  await call(admin, "post", "/rules", data).expect(200);
  const p = await newDeal();
  await call(a, "patch", p, { stage: "Qualified", version: 1 }).expect(200);
  for (let i = 0; i < 3; i++) {
    await db.query("update jobs set due=now()");
    await db.transaction((tx) => processOne(tx, true));
  }
  const [job] = (await call(admin, "get", "/operations").expect(200)).body.jobs;
  assert.equal(job.state, "failed");
  await call(admin, "post", "/jobs/" + job.id + "/retry", {}).expect(200);
  await db.transaction((tx) => processOne(tx));
  await db.transaction((tx) => processOne(tx));
  assert.equal((await call(a, "get", p + "/actions")).body.actions.length, 1);
  assert.equal((await call(x, "get", "/operations")).body.tasks.length, 0);
});
test("agent requires consent, scoped evidence, approval, safe replay and cancellation", async () => {
  const p = await newDeal(),
    question = "draft email";
  await call(a, "post", p + "/events", {
    action: "Note",
    body: "Follow up",
  }).expect(200);
  await call(x, "post", p + "/suggest", { question }).expect(404);
  const old = global.fetch;
  try {
    global.fetch = async (url, { body }) => ({
      ok: true,
      json: async () => ({
        outcome: "proposed",
        kind: "email",
        title: "Hello",
        citation: JSON.parse(body).sources[0].id,
        model: "centroid-v1",
        prompt: "sales-v1",
        stage: "Discovery",
      }),
    });
    const suggest = async () =>
      (await call(a, "post", p + "/suggest", { question }).expect(200)).body;
    const first = await suggest();
    assert.equal(first.status, "pending");
    assert.equal(first.id, (await suggest()).id);
    const url = p + "/actions/" + first.id;
    await call(a, "patch", url, { command: "approve" }).expect(403);
    await call(a, "post", p + "/consent", { consent: true }).expect(200);
    await call(a, "post", p + "/share", { member: "dev" }).expect(200);
    await call(b, "patch", url, { command: "approve" }).expect(404);
    await call(a, "post", p + "/share", { member: "dev", remove: true }).expect(
      200,
    );
    await call(b, "post", p + "/suggest", { question }).expect(404);
    for (let i = 0; i < 2; i++)
      await call(a, "patch", url, { command: "approve" }).expect(200);
    assert.equal(
      (await call(a, "get", p)).body.events.filter(
        (e) => e.action === "email · sandboxed",
      ).length,
      1,
    );
    await call(a, "patch", url, { command: "cancel" }).expect(200);
    global.fetch = async () => {
      throw Error();
    };
    assert.equal((await suggest()).outcome, "unavailable");
  } finally {
    global.fetch = old;
  }
});
test("manual task idempotency, stale key and completion", async () => {
  const p = await newDeal(),
    t = {
      title: "Prepare demo",
      key: randomUUID(),
      due: new Date().toISOString(),
    };
  const { id } = (await call(a, "post", p + "/tasks", t).expect(200)).body;
  assert.equal((await call(a, "post", p + "/tasks", t)).body.id, id);
  await call(a, "post", p + "/tasks", { ...t, title: "Another" }).expect(409);
  await call(a, "patch", p + "/actions/" + id, { command: "complete" }).expect(
    200,
  );
});
test("signed capture and telephony replay and tampering", async () => {
  process.env.HOOK_KEY = randomUUID();
  const ts = String(Math.floor(Date.now() / 1000)),
    p = await newDeal();
  for (const type of ["capture", "call"]) {
    const body =
      type === "call"
        ? { id: randomUUID(), parent: p.split("/").pop(), body: "Discussion" }
        : { id: randomUUID(), name: "Demo", email: "demo@example.test" };
    const signature = createHmac("sha256", process.env.HOOK_KEY)
      .update(ts + "." + type + "." + JSON.stringify(body))
      .digest("hex");
    const send = (v) =>
      request(app)
        .post("/api/v1/hooks/" + type)
        .set("x-time", ts)
        .set("x-signature", signature)
        .send(v);
    await send({ ...body, id: randomUUID() }).expect(401);
    await send(body).expect(200);
    assert.equal((await send(body)).body.replay, true);
  }
});
test.after(() => db.close());
test("repeat migration preserves existing data and keys", async () => {
  const { readFileSync } = await import("node:fs");
  const before = (await db.query("select id from records order by id")).rows;
  await db.exec(readFileSync("db/002.sql", "utf8"));
  assert.deepEqual(
    (await db.query("select id from records order by id")).rows,
    before,
  );
});
