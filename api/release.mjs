import { z } from "zod";
const slug = z.string().regex(/^[a-z0-9-]{1,40}$/);
const name = z.string().trim().min(1).max(100);
const percent = z.number().int().min(0).max(100);
const config = z
  .object({ name, discovery: percent, qualified: percent, proposal: percent })
  .strict()
  .refine(
    (x) => x.discovery <= x.qualified && x.qualified <= x.proposal,
    "Weights must increase",
  );
export function release({ route, fail, visible }) {
  route("get","/me",async({u})=>u);
  const admin = (u) => {
    if (u.role !== "admin") fail(403, "Administrator required");
  };
  route("get", "/pipelines", async ({ q, u }) =>
    q(
      "select slug,name,discovery,qualified,proposal from pipelines where org=$1 order by slug",
      u.org,
    ),
  );
  route("post", "/pipelines", async ({ q, u, req }) => {
    admin(u);
    const { slug: s, ...rest } = req.body || {},
      b = config.parse(rest);
    return (
      await q(
        "insert into pipelines(org,slug,name,discovery,qualified,proposal) values($1,$2,$3,$4,$5,$6) returning slug",
        u.org,
        slug.parse(s),
        b.name,
        b.discovery,
        b.qualified,
        b.proposal,
      )
    )[0];
  });
  route("patch", "/pipelines/:id", async ({ q, u, req }) => {
    admin(u);
    const b = config.parse(req.body);
    const [row] = await q(
      "update pipelines set name=$3,discovery=$4,qualified=$5,proposal=$6 where org=$1 and slug=$2 returning slug",
      u.org,
      slug.parse(req.params.id),
      b.name,
      b.discovery,
      b.qualified,
      b.proposal,
    );
    if (!row) fail(404, "Pipeline unavailable");
    return row;
  });
  route("delete", "/pipelines/:id", async ({ q, u, req }) => {
    admin(u);
    const s = slug.parse(req.params.id);
    if (s === "default") fail(409, "Default pipeline is required");
    if (
      (
        await q(
          "select 1 from records where org=$1 and pipeline=$2 limit 1",
          u.org,
          s,
        )
      ).length
    )
      fail(409, "Pipeline has records");
    await q("delete from pipelines where org=$1 and slug=$2", u.org, s);
    return { ok: true };
  });
  route("get", "/owners", async ({ q, u }) => {
    if (!["admin", "manager"].includes(u.role)) fail(403, "Restricted");
    return q(
      "select id,team,role from members where org=$1 and ($2='admin' or team=$3) and role in ('admin','manager','rep','marketing') order by id",
      u.org,
      u.role,
      u.team,
    );
  });
  route("post", "/records/:id/assign", async ({ q, u, get, req, event }) => {
    if (!["admin", "manager"].includes(u.role)) fail(403, "Restricted");
    const r = await get(req.params.id, true);
    const b = z
      .object({ owner: name, version: z.number().int().min(1) })
      .strict()
      .parse(req.body);
    if (b.version !== r.version) fail(409, "Stale version");
    const [target] = await q(
      "select team,role from members where org=$1 and id=$2 and ($3='admin' or team=$4)",
      u.org,
      b.owner,
      u.role,
      u.team,
    );
    if (
      !target ||
      target.role === "support" ||
      (target.role === "marketing" && r.kind !== "lead")
    )
      fail(403, "Ineligible owner");
    await q(
      "delete from collaborators c where org=$1 and deal=$2 and (member=$3 or not exists(select 1 from members m where m.org=c.org and m.id=c.member and m.team=$4))",
      u.org,
      r.id,
      b.owner,
      target.team,
    );
    await q(
      "update records set owner=$3,version=version+1 where org=$1 and id=$2",
      u.org,
      r.id,
      b.owner,
    );
    await event(r.id, "Assignment", "Assigned to " + b.owner);
    return { ok: true };
  });
  route("get", "/priority", async ({ q, u, scope }) => {
    const rows = await q(
      `select r.name,r.id,r.owner,coalesce((r.fields->>'score')::int,0) score from records r join members m on m.org=r.org and m.id=r.owner where ${visible} and r.kind='lead' order by score desc,r.name limit 50`,
      ...scope,
    );
    return rows;
  });
  route("get", "/diagnostics", async ({ q, u }) => {
    admin(u);
    return {
      records: await q(
        "select kind,count(*)::int count from records where org=$1 group by kind",
        u.org,
      ),
      queue: await q(
        "select state,count(*)::int count from jobs where org=$1 group by state",
        u.org,
      ),
      failures: await q(
        "select count(*)::int count from model_runs where org=$1 and outcome='unavailable' and created>now()-interval '1 hour'",
        u.org,
      ),
      audit: await q(
        "select action,target,request,created,actor from audit where org=$1 order by created desc limit 50",
        u.org,
      ),
    };
  });
}
