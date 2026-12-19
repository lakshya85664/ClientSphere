import { z } from "zod";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const title = z.string().trim().min(1).max(250),
  uuid = z.uuid(),
  tool = z.enum(["calendar", "email", "task"]);
const disabled = () => process.env.AI_ENABLED === "false";
export function extend({ route, fail, api, db, visible }) {
  const admin = (u) => {
    if (u.role !== "admin") fail(403, "Administrator required");
  };
  const record = async ({ get, req, u }, write = true) => {
    if (u.role === "support") fail(403, "Restricted");
    return get(req.params.id, write);
  };
  route("get", "/operations", async ({ q, u, scope }) => {
    const tasks = await q(
      `select a.id,a.parent,a.title,a.due,r.name from actions a join records r on a.org=r.org and a.parent=r.id join members m on m.org=r.org and m.id=r.owner where ${visible} and a.status='open' and $3<>'support' order by due limit 50`,
      ...scope,
    );
    if (u.role !== "admin") return { tasks };
    return {
      tasks,
      rules: await q("select * from rules where org=$1 order by title", u.org),
      jobs: await q(
        "select id,state,attempts,reason,due from jobs where org=$1 order by due desc limit 20",
        u.org,
      ),
      metrics: await q(
        "select outcome,count(*) as runs,round(avg(latency)) as ms,sum(units) as units,sum(hits) as hits from model_runs where org=$1 group by outcome",
        u.org,
      ),
    };
  });
  route("post", "/rules", async ({ q, u, req }) => {
    admin(u);
    const b = z
      .object({
        stage: z.enum(["Qualified", "Proposal", "Won", "Lost"]),
        minimum: z.number().int().min(0).max(1e9),
        delay: z.number().int().min(0).max(43200),
        title,
      })
      .strict()
      .parse(req.body);
    return (
      await q(
        "insert into rules(org,stage,minimum,delay,title) values($1,$2,$3,$4,$5) returning id",
        u.org,
        b.stage,
        b.minimum,
        b.delay,
        b.title,
      )
    )[0];
  });
  route("patch", "/rules/:id", async ({ q, u, req }) => {
    admin(u);
    const [r] = await q(
      "update rules set enabled=$3 where org=$1 and id=$2 returning id",
      u.org,
      uuid.parse(req.params.id),
      z.boolean().parse(req.body?.enabled),
    );
    if (!r) fail(404, "Rule unavailable");
    return r;
  });
  route("delete", "/rules/:id", async ({ q, u, req }) => {
    admin(u);
    await q(
      "delete from rules where org=$1 and id=$2",
      u.org,
      uuid.parse(req.params.id),
    );
    return { ok: true };
  });
  route("post", "/jobs/:id/retry", async ({ q, u, req }) => {
    admin(u);
    if (
      !(
        await q(
          "update jobs set state='waiting',attempts=0,due=now() where org=$1 and id=$2 and state='failed' returning id",
          u.org,
          uuid.parse(req.params.id),
        )
      ).length
    )
      fail(409, "Only failed jobs can resume");
    return { ok: true };
  });
  const consent = async (q, r) =>
    (
      await q(
        "select consent from preferences where org=$1 and parent=$2",
        r.org,
        r.id,
      )
    )[0]?.consent || false;
  route("get", "/records/:id/actions", async (ctx) => {
    const r = await record(ctx, false),
      { q, u } = ctx;
    return {
      enabled: !disabled(),
      consent: await consent(q, r),
      actions: await q(
        `select id,actor,kind,title,status,due,feedback,source like 'ai/%' as generated,split_part(source,'/',2) as reference from actions where org=$1 and parent=$2 and (status<>'pending' or actor=$3) order by created desc limit 50`,
        u.org,
        r.id,
        u.id,
      ),
    };
  });
  route("post", "/records/:id/consent", async (ctx) => {
    const r = await record(ctx),
      { u, q, req, event } = ctx;
    if (u.role !== "admin" && r.owner !== u.id)
      fail(403, "Record owner required");
    const value = z.boolean().parse(req.body?.consent);
    await q(
      "insert into preferences values($1,$2,$3) on conflict(org,parent) do update set consent=excluded.consent",
      u.org,
      r.id,
      value,
    );
    await event(r.id, "Consent", value ? "Granted" : "Revoked");
    return { consent: value };
  });
  route("post", "/records/:id/tasks", async (ctx) => {
    const r = await record(ctx),
      { u, q, req } = ctx;
    const b = z
      .object({ title, key: uuid, due: z.iso.datetime() })
      .strict()
      .parse(req.body);
    const [a] = await q(
      "insert into actions(org,parent,actor,kind,title,status,source,version,due) values($1,$2,$3,'task',$4,'open',$5,$6,$7) on conflict(org,parent,source) do update set source=excluded.source returning id,title,due",
      u.org,
      r.id,
      u.id,
      b.title,
      "manual/" + u.id + "/" + b.key,
      r.version,
      b.due,
    );
    if (a.title !== b.title || +new Date(a.due) !== Date.parse(b.due))
      fail(409, "Key already used");
    return a;
  });
  route("post", "/records/:id/suggest", async (ctx) => {
    const r = await record(ctx),
      { u, q, req } = ctx;
    if (disabled()) fail(503, "Assistant disabled");
    const question = z
      .string()
      .trim()
      .min(2)
      .max(180)
      .parse(req.body?.question);
    const [{ n }] = await q(
      "select count(*)::int n from model_runs where org=$1 and actor=$2 and created>now()-interval '1 minute'",
      u.org,
      u.id,
    );
    if (n >= 15) fail(429, "Wait a minute before asking again");
    const sources = await q(
      "select id,body from events where org=$1 and parent=$2 and action in ('Note','Call','Email','Stage','Task') order by created desc limit 20",
      u.org,
      r.id,
    );
    for (const s of sources)
      s.body = s.body.replace(/\S+@\S+|\d{6,}/g, "[private]");
    const start = Date.now(),
      input = {
        sources,
        question,
        stage: r.kind === "deal" ? r.stage : "Profile",
      };
    let answer = { outcome: "unavailable" };
    for (let i = 0; i < 2; i++) {
      try {
        const response = await fetch(
          (process.env.INTELLIGENCE || "http://127.0.0.1:8500") + "/suggest",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
            signal: AbortSignal.timeout(2300),
          },
        );
        if (!response.ok) throw Error();
        const data = await response.json();
        if (["missing", "refused"].includes(data.outcome)) {
          answer = { outcome: data.outcome };
          break;
        }
        const a = z
          .object({
            outcome: z.literal("proposed"),
            kind: tool,
            title,
            citation: uuid,
            model: z.literal("centroid-v1"),
            prompt: z.literal("sales-v1"),
            stage: z.literal(input.stage),
          })
          .strict()
          .parse(data);
        if (!sources.some((s) => s.id === a.citation)) break;
        answer = a;
        break;
      } catch {
        if (!i) await new Promise((resolve) => setTimeout(resolve, 120));
      }
    }
    await q(
      "insert into model_runs(org,actor,trace,model,outcome,latency,hits,units) values($1,$2,$3,$4,$5,$6,$7,$8)",
      u.org,
      u.id,
      req.trace,
      "centroid-v1",
      answer.outcome,
      Date.now() - start,
      answer.citation ? 1 : 0,
      Math.ceil(JSON.stringify(input).length / 4),
    );
    if (answer.citation) {
      const source =
        "ai/" +
        answer.citation +
        "/" +
        hash([u.id, r.version, answer.kind, answer.title].join("|"));
      const [action] = await q(
        "insert into actions(org,parent,actor,kind,title,status,source,version) values($1,$2,$3,$4,$5,'pending',$6,$7) on conflict(org,parent,source) do update set source=excluded.source returning id,status",
        u.org,
        r.id,
        u.id,
        answer.kind,
        answer.title,
        source,
        r.version,
      );
      return {
        ...answer,
        ...action,
        evidence: sources.find((s) => s.id === answer.citation).body,
      };
    }
    return answer;
  });
  route("patch", "/records/:id/actions/:action", async (ctx) => {
    const r = await record(ctx),
      { u, q, req, event, audit } = ctx;
    const [a] = await q(
      "select * from actions where org=$1 and parent=$2 and id=$3 for update",
      u.org,
      r.id,
      uuid.parse(req.params.action),
    );
    if (!a || (a.status === "pending" && a.actor !== u.id))
      fail(404, "Action unavailable");
    const b = z
      .object({
        command: z.enum([
          "approve",
          "reject",
          "complete",
          "cancel",
          "feedback",
        ]),
        note: title.optional(),
      })
      .strict()
      .parse(req.body);
    if (b.command === "feedback") {
      await q(
        "update actions set feedback=$3 where org=$1 and id=$2",
        u.org,
        a.id,
        title.parse(b.note),
      );
      return { ok: true };
    }
    const next = {
      approve: a.kind === "task" ? "open" : "sandboxed",
      reject: "rejected",
      complete: "done",
      cancel: "cancelled",
    }[b.command];
    if (a.status === next) return { status: next };
    if (b.command === "approve" || b.command === "reject") {
      if (a.status !== "pending" || a.actor !== u.id)
        fail(409, "Already decided");
      if (b.command === "approve") {
        if (disabled() || r.version !== a.version)
          fail(409, "Disabled or outdated suggestion");
        if (a.kind !== "task" && !(await consent(q, r)))
          fail(403, "Consent required");
      }
    } else if (
      a.status !== "open" &&
      !(a.status === "sandboxed" && b.command === "cancel")
    )
      fail(409, "Invalid action state");
    await q(
      "update actions set status=$3 where org=$1 and id=$2",
      u.org,
      a.id,
      next,
    );
    await event(r.id, a.kind + " · " + next, a.title);
    await audit(b.command, a.id);
    return { status: next };
  });
  api.post("/hooks/:type", async (req, res) => {
    const secret = process.env.HOOK_KEY,
      ts = req.get("x-time") || "",
      sig = req.get("x-signature") || "";
    const type = z.enum(["capture", "call"]).parse(req.params.type);
    if (
      !secret ||
      !/^\d{10}$/.test(ts) ||
      Math.abs(Date.now() / 1000 - Number(ts)) > 300 ||
      !/^\w{64}$/.test(sig)
    )
      fail(401, "Invalid signature");
    const expected = createHmac("sha256", secret)
      .update(ts + "." + type + "." + JSON.stringify(req.body))
      .digest("hex");
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
      fail(401, "Invalid signature");
    const b = (
      type === "capture"
        ? z.object({
            id: uuid,
            name: title.max(100),
            email: z.email().max(200),
          })
        : z.object({ id: uuid, parent: uuid, body: title })
    )
      .strict()
      .parse(req.body);
    res.json(
      await db.transaction(async (tx) => {
        const q = async (s, ...args) => (await tx.query(s, args)).rows;
        if (
          !(
            await q(
              "insert into receipts values('atlas',$1) on conflict do nothing returning id",
              b.id,
            )
          ).length
        )
          return { replay: true };
        if (type === "capture")
          await q(
            "insert into records(org,owner,kind,name,email) values('atlas','arya','lead',$1,$2) on conflict do nothing",
            b.name,
            b.email.toLowerCase(),
          );
        else if (
          !(
            await q(
              "insert into events(org,parent,actor,action,body) select org,id,'admin','Call',$2 from records where org='atlas' and id=$1 returning id",
              b.parent,
              b.body,
            )
          ).length
        )
          fail(404, "Missing record");
        await q(
          "insert into audit(org,actor,action,target,request) values('atlas','sandbox',$1,$2,$3)",
          type,
          b.id,
          req.trace,
        );
        return { accepted: true };
      }),
    );
  });
}
