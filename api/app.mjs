import { release } from "./release.mjs";
import { extend } from "./extensions.mjs";
import express from "express";
import { rateLimit } from "express-rate-limit";
import {
  randomBytes,
  createHash,
  createHmac,
  timingSafeEqual,
  randomUUID,
} from "node:crypto";
import { z } from "zod";
const digest = (s) => createHash("sha256").update(s).digest("hex");
export const password = (key, org, id) =>
  createHmac("sha256", key)
    .update(org + "/" + id)
    .digest("hex")
    .slice(0, 20);
const fail = (status, message) => {
  throw Object.assign(new Error(message), { safe: status });
};
const label = z.string().trim().min(1).max(100);
const kind = z.enum(["deal", "company", "contact", "lead"]);
const version = z.number().int().positive();
const schema = z
  .object({
    kind,
    name: label,
    email: z.email().max(200).optional(),
    amount: z.number().int().min(0).max(1000000000).default(0),
    plan: z.string().trim().max(100).default(""),
    pipeline: z
      .string()
      .regex(/^[a-z0-9-]{1,40}$/)
      .default("default"),
  })
  .strict();
const visible = `r.org=$1 and ($3='admin' or r.owner=$2 or ($3='manager' and m.team=$4) or
 ($3='support' and m.team=$4 and r.kind in ('contact','company')) or
 ($3='marketing' and m.team=$4 and r.kind='lead') or
 exists(select 1 from collaborators c where c.org=r.org and c.deal=r.id and c.member=$2))`;
export function build(db, key, ready = async () => true) {
  if (!key || key.length < 32) throw Error("Set a strong APP_KEY");
  const app = express(),
    api = express.Router();
  app.disable("x-powered-by");
  app.use("/api/v1", api);
  api.use(
    (req, res, next) => {
      req.trace = randomUUID();
      res.set({ "X-Request-ID": req.trace, "Cache-Control": "no-store" });
      const start = Date.now();
      res.on("finish", () =>
        console.log(
          JSON.stringify({
            trace: req.trace,
            route: req.route?.path,
            status: res.statusCode,
            ms: Date.now() - start,
          }),
        ),
      );
      next();
    },
    express.json({ limit: "512kb" }),
  );
  api.get("/health", (req, res) =>
    res.json({ service: "clientsphere", status: "ok" }),
  );
  api.get("/ready", async (req, res) => {
    await db.query("select 1 from members limit 1");
    await ready();
    res.json({ status: "ready" });
  });
  api.use(rateLimit({ windowMs: 60000, limit: 400 }));
  function route(method, path, fn) {
    api[method](path, async (req, res) => {
      const result = await db.transaction(async (tx) => {
        const q = async (sql, ...args) => (await tx.query(sql, args)).rows;
        const sessionHash = (value) =>
          createHmac("sha256", key).update(value).digest("hex");
        const token = sessionHash(
          req.get("authorization")?.replace(/^Bearer /, "") || "",
        );
        const issue = async (org, id) => {
          const raw = randomBytes(32).toString("hex");
          await q(
            "insert into sessions values($1,$2,$3,now()+interval '2 hours')",
            sessionHash(raw),
            org,
            id,
          );
          return { token: raw };
        };
        if (path === "/login") {
          const { org, id, secret } = z
            .object({ org: label, id: label, secret: z.string().max(100) })
            .parse(req.body);
          if (
            !timingSafeEqual(
              Buffer.from(digest(secret)),
              Buffer.from(digest(password(key, org, id))),
            ) ||
            !(await q("select 1 from members where org=$1 and id=$2", org, id))
              .length
          )
            fail(401, "Invalid credentials");
          return issue(org, id);
        }
        const [u] = await q(
          "select m.* from sessions s join members m using(org,id) where token=$1 and expires>now()",
          token,
        );
        if (!u) fail(401, "Sign in again");
        const { org, id, role, team } = u,
          scope = [org, id, role, team];
        const audit = (action, target) =>
          q(
            "insert into audit(org,actor,action,target,request) values($1,$2,$3,$4,$5)",
            org,
            id,
            action,
            target,
            req.trace,
          );
        const event = (parent, action, body) =>
          q(
            "insert into events(org,parent,actor,action,body) values($1,$2,$3,$4,$5)",
            org,
            parent,
            id,
            action,
            body,
          );
        const get = async (rid, write = false) => {
          const [r] = await q(
            `select r.* from records r join members m on m.org=r.org and m.id=r.owner where ${visible} and r.id=$5 ${write ? "for update of r" : ""}`,
            ...scope,
            z.uuid().parse(rid),
          );
          if (!r) fail(404, "Record unavailable");
          if (
            write &&
            (role === "support" || (role === "marketing" && r.owner !== id))
          )
            fail(403, "Read only");
          return r;
        };
        const data = await fn({
          q,
          u,
          scope,
          audit,
          event,
          get,
          req,
          token,
          issue,
        });
        if (method !== "get")
          await audit(method + " " + path, req.params.id || data?.id || id);
        return data;
      });
      res.json(result);
    });
  }
  route("post", "/login");
  for (const path of ["/logout", "/refresh"])
    route("post", path, async ({ q, u, token, issue }) => {
      if (
        !(await q("delete from sessions where token=$1 returning id", token))
          .length
      )
        fail(401, "Expired");
      return path === "/refresh" ? issue(u.org, u.id) : { ok: true };
    });
  route("get", "/records", async ({ q, u, scope, req, audit }) => {
    const { type, page, search, pipeline } = z
      .object({
        type: kind,
        page: z.coerce.number().int().min(1).max(10000).default(1),
        search: z.string().max(100).default(""),
        pipeline: z
          .string()
          .regex(/^[a-z0-9-]{1,40}$/)
          .optional(),
      })
      .parse(req.query);
    const rows = await q(
      `select r.id,r.kind,r.name,r.owner,r.stage,r.amount,r.fields,r.version,r.pipeline,case when $3='support' then null else r.email end email
 from records r join members m on m.org=r.org and m.id=r.owner where ${visible} and r.kind=$5 and r.name ilike $6 and ($8::text is null or r.pipeline=$8) order by r.created desc,r.name,r.id limit 51 offset $7`,
      ...scope,
      type,
      "%" + search + "%",
      (page - 1) * 50,
      pipeline || null,
    );
    await audit("list", type);
    return { user: u, rows: rows.slice(0, 50), more: rows.length > 50 };
  });
  route("post", "/records", async ({ q, u, req, event }) => {
    const r = schema.parse(req.body);
    if (u.role === "support" || (u.role === "marketing" && r.kind !== "lead"))
      fail(403, "Access denied");
    if (["lead", "contact"].includes(r.kind) && !r.email)
      fail(400, "Email required");
    if (
      !(
        await q(
          "select 1 from pipelines where org=$1 and slug=$2",
          u.org,
          r.pipeline,
        )
      ).length
    )
      fail(404, "Pipeline unavailable");
    const [out] = await q(
      "insert into records(org,owner,kind,name,email,amount,fields,pipeline) values($1,$2,$3,$4,$5,$6,$7,$8) returning id",
      u.org,
      u.id,
      r.kind,
      r.name,
      r.email?.toLowerCase() || null,
      r.kind === "deal" ? r.amount : 0,
      JSON.stringify({ plan: r.plan }),
      r.kind === "deal" ? r.pipeline : "default",
    );
    await event(out.id, "Created", r.name);
    return out;
  });
  route("get", "/records/:id", async ({ q, u, get, scope, req, audit }) => {
    const r = await get(req.params.id);
    const links = await q(
      `select r.name,r.id from links l join records r on l.org=r.org and ((l.company=$5 and r.id=l.contact) or (l.contact=$5 and r.id=l.company)) join members m on m.org=r.org and m.id=r.owner where ${visible}`,
      ...scope,
      r.id,
    );
    const events =
      u.role === "support"
        ? []
        : await q(
            "select actor,action,body,created from events where org=$1 and parent=$2 order by created desc limit 100",
            u.org,
            r.id,
          );
    if (u.role === "support") r.email = null;
    await audit("view", r.id);
    return {
      ...r,
      events,
      links,
      team: await q(
        "select member from collaborators where org=$1 and deal=$2",
        u.org,
        r.id,
      ),
    };
  });
  route("patch", "/records/:id", async ({ q, u, get, req, event }) => {
    const r = await get(req.params.id, true);
    const b = z
      .object({
        version,
        name: label.optional(),
        email: z.email().max(200).optional(),
        amount: z.number().int().min(0).max(1000000000).optional(),
        plan: z.string().trim().max(100).optional(),
        stage: z
          .enum(["Discovery", "Qualified", "Proposal", "Won", "Lost"])
          .optional(),
      })
      .strict()
      .parse(req.body);
    if (b.version !== r.version)
      fail(409, "Changed by a teammate. Reopen this record.");
    if (
      b.stage &&
      (r.kind !== "deal" ||
        !(
          {
            Discovery: ["Qualified", "Lost"],
            Qualified: ["Proposal", "Lost"],
            Proposal: ["Won", "Lost"],
          }[r.stage] || []
        ).includes(b.stage))
    )
      fail(422, "Invalid stage transition");
    if (b.email && !["lead", "contact"].includes(r.kind))
      fail(400, "Email only for leads or contacts");
    if (b.amount !== undefined && r.kind !== "deal")
      fail(400, "Amount only for deals");
    await event(
      r.id,
      b.stage ? "Stage" : "Updated",
      b.stage || b.name || r.name,
    );
    return (
      await q(
        "update records set name=$1,stage=$2,version=version+1,email=$5,amount=$6,fields=$7 where org=$3 and id=$4 returning version",
        b.name || r.name,
        b.stage || r.stage,
        u.org,
        r.id,
        b.email?.toLowerCase() ?? r.email,
        b.amount ?? r.amount,
        JSON.stringify({
          ...r.fields,
          ...(b.plan !== undefined ? { plan: b.plan } : {}),
        }),
      )
    )[0];
  });
  route("delete", "/records/:id", async ({ q, u, get, req }) => {
    const r = await get(req.params.id, true);
    if (u.role === "support" || (u.role !== "admin" && r.owner !== u.id))
      fail(403, "Owner required");
    if (r.version !== version.parse(req.body.version))
      fail(409, "Stale version");
    await q("delete from records where org=$1 and id=$2", u.org, r.id);
    return { ok: true };
  });
  route("post", "/records/:id/events", async ({ get, event, req }) => {
    const r = await get(req.params.id, true);
    const b = z
      .object({
        action: z.enum(["Note", "Call", "Email", "Task"]),
        body: z.string().trim().min(1).max(500),
      })
      .parse(req.body);
    await event(r.id, b.action, b.body);
    return { ok: true };
  });
  route("post", "/records/:id/link", async ({ q, u, get, req, event }) => {
    const r = await get(req.params.id, true),
      b = await get(req.body?.company, true);
    if (r.kind !== "contact" || b.kind !== "company")
      fail(400, "Contact and company required");
    await q(
      req.body.remove === true
        ? "delete from links where org=$1 and contact=$2 and company=$3"
        : "insert into links(org,contact,company) values($1,$2,$3) on conflict do nothing",
      u.org,
      r.id,
      b.id,
    );
    return { ok: true };
  });
  route("post", "/records/:id/share", async ({ q, u, get, req, event }) => {
    const r = await get(req.params.id, true),
      member = label.parse(req.body?.member);
    if (
      r.kind !== "deal" ||
      (r.owner !== u.id && !["admin", "manager"].includes(u.role))
    )
      fail(403, "Owner or manager required");
    if (
      !(
        await q(
          "select 1 from members a join members b using(org,team) where a.org=$1 and a.id=$2 and b.id=$3 and b.role='rep' and b.id<>a.id",
          u.org,
          r.owner,
          member,
        )
      ).length
    )
      fail(403, "Select another representative in the owner team");
    await q(
      req.body.remove === true
        ? "delete from collaborators where org=$1 and deal=$2 and member=$3"
        : "insert into collaborators(org,deal,member) values($1,$2,$3) on conflict do nothing",
      u.org,
      r.id,
      member,
    );
    await event(r.id, req.body.remove === true ? "Revoked" : "Shared", member);
    return { ok: true };
  });
  const intelligence = async (path, body) => {
    let response;
    try {
      response = await fetch(
        (process.env.INTELLIGENCE || "http://127.0.0.1:8500") + path,
        {
          method: "POST",
          body: JSON.stringify(body),
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(4000),
        },
      );
    } catch {
      fail(503, "Intelligence unavailable");
    }
    if (!response.ok) fail(422, "Check CSV headers, size and format");
    return response.json();
  };
  route("get", "/forecast", async ({ q, scope, req }) => {
    const deals = await q(
      `select r.amount,r.stage,case r.stage when 'Discovery' then p.discovery when 'Qualified' then p.qualified when 'Proposal' then p.proposal else 0 end weight,greatest(0,extract(epoch from (coalesce(e.closed,now())-r.created))/86400)::float8 days from records r join members m on m.org=r.org and m.id=r.owner join pipelines p on p.org=r.org and p.slug=r.pipeline left join lateral (select max(created) as closed from events where org=r.org and parent=r.id and action='Stage' and body in ('Won','Lost')) e on true where ${visible} and r.kind='deal' and ($5::text is null or r.pipeline=$5)`,
      ...scope,
      z
        .string()
        .regex(/^[a-z0-9-]{1,40}$/)
        .optional()
        .parse(req.query.pipeline) || null,
    );
    return intelligence("/forecast", deals);
  });
  route("post", "/imports", async ({ q, u, req, event }) => {
    if (u.role === "support") fail(403, "Read only");
    const { csv_text, commit } = z
      .object({ csv_text: z.string().min(1).max(100000), commit: z.boolean() })
      .parse(req.body);
    const rows = z
      .array(
        z.object({
          name: z.string(),
          email: z.string(),
          status: z.enum(["ready", "invalid", "duplicate"]),
          score: z.number().min(0).max(100),
        }),
      )
      .max(250)
      .parse(await intelligence("/preview", { csv_text }));
    const existing = new Set(
      (
        await q(
          "select email from records where org=$1 and kind='lead' and email=any($2::text[])",
          u.org,
          rows.map((r) => r.email),
        )
      ).map((r) => r.email),
    );
    for (const r of rows) {
      if (r.status !== "ready") continue;
      if (existing.has(r.email)) {
        r.status = "duplicate";
        continue;
      }
      if (commit) {
        const [lead] = await q(
          "insert into records(org,owner,kind,name,email,fields) values($1,$2,'lead',$3,$4,$5) on conflict do nothing returning id",
          u.org,
          u.id,
          label.parse(r.name),
          r.email,
          JSON.stringify({ score: r.score }),
        );
        r.status = lead ? "created" : "duplicate";
        if (lead) await event(lead.id, "Import", "CSV lead");
      }
    }
    return rows;
  });
  extend({ route, fail, api, db, visible });
  release({ route, fail, visible });
  api.use((e, req, res, next) => {
    const code =
      e.safe ||
      (["23505", "23503"].includes(e.code)
        ? 409
        : e instanceof z.ZodError || e.type === "entity.parse.failed"
          ? 400
          : e.status === 413
            ? 413
            : 500);
    res.status(code).json({
      error: e.safe
        ? e.message
        : code === 409
          ? "Duplicate record"
          : code === 400
            ? "Check your input"
            : "Request failed",
      requestId: req.trace,
    });
  });
  return app;
}
