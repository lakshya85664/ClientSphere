"use client";
import { Pipelines, Owner, Priority, type Pipeline } from "./Pipelines";
import { Operations, Tools } from "./Tools";
import { useState, useEffect, FormEvent } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Layers,
  Columns3,
  Users,
  Building2,
  Target,
  Search,
  Plus,
  Upload,
  LogOut,
  X,
  ArrowUpRight,
  Wallet,
  ChartNoAxesCombined,
  Trophy,
  ChevronRight,
} from "lucide-react";
import { z } from "zod";
const tabs = {
  deal: "Pipeline",
  lead: "Leads",
  contact: "Contacts",
  company: "Companies",
};
type Kind = keyof typeof tabs;
type Row = {
  id: string;
  name: string;
  kind: Kind;
  stage: string;
  amount: number;
  email: string;
  version: number;
  owner: string;
  fields: { plan?: string; score?: number };
};
type Detail = Row & {
  links: Row[];
  team: { member: string }[];
  events: { body: string; actor: string; action: string; created: string }[];
};
type Preview = { name: string; email: string; status: string; score: number };
const stages = ["Discovery", "Qualified", "Proposal", "Won", "Lost"];
const money = (v: number) => "₹" + v.toLocaleString("en-IN");
const icons = [Columns3, Target, Users, Building2];
const brand = (
  <strong className="flex items-center gap-2 text-xl">
    <Layers color="#ab9aff" size={28} />
    ClientSphere
  </strong>
);
export default function Page() {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <Workspace />
    </QueryClientProvider>
  );
}
function Workspace() {
  const client = useQueryClient();
  const [token, setToken] = useState(""),
    [type, tab] = useState<Kind>("deal"),
    [search, find] = useState(""),
    [page, go] = useState(1);
  const [pipeline, choose] = useState("default");
  const [modal, show] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [csv, file] = useState(""),
    [rows, preview] = useState<Preview[]>([]);
  useEffect(() => setToken(sessionStorage.getItem("cs") || ""), []);
  function reset() {
    sessionStorage.removeItem("cs");
    setToken("");
    client.clear();
    show("");
    file("");
    preview([]);
    find("");
    go(1);
    tab("deal");
    choose("default");
  }
  async function api<T>(
    path: string,
    body?: unknown,
    method = body ? "POST" : "GET",
  ): Promise<T> {
    const r = await fetch("/api/v1/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 401) reset();
      throw Error(data.error || "Service unavailable");
    }
    return data;
  }
  const pipelines = useQuery({
    queryKey: ["pipelines", token],
    enabled: !!token,
    queryFn: () => api<Pipeline[]>("pipelines"),
  });
  const identity=useQuery({queryKey:["me",token],enabled:!!token,queryFn:()=>api<{id:string,org:string,role:string}>("me")});
  const list = useQuery({
    queryKey: ["records", token, type, search, page, pipeline],
    enabled: !!token,
    queryFn: () =>
      api<{
        rows: Row[];
        user: { id: string; role: string; org: string };
        more: boolean;
      }>(
        "records?type=" +
          type +
          "&page=" +
          page +
          "&search=" +
          encodeURIComponent(search) +
          (type === "deal" ? "&pipeline=" + pipeline : ""),
      ),
  });
  const stats = useQuery({
    queryKey: ["stats", token, pipeline],
    enabled: !!token,
    queryFn: () =>
      api<{
        open: number;
        weighted: number;
        won: number;
        velocity: number | null;
        conversion: number | null;
      }>("forecast?pipeline=" + pipeline),
  });
  const detail = useQuery({
    queryKey: ["detail", token, modal],
    enabled: !!token && modal.length === 36,
    queryFn: () => api<Detail>("records/" + modal),
  });
  const companies = useQuery({
    queryKey: ["companies", token],
    enabled: !!token && detail.data?.kind === "contact",
    queryFn: () => api<{ rows: Row[] }>("records?type=company"),
  });
  const d = detail.data,
    s = stats.data,
    user = identity.data,
    records = list.data?.rows || [],
    path = "records/" + modal;
  function open(v: string) {
    warn("");
    show(v);
    file("");
    preview([]);
  }
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      await action();
      await client.invalidateQueries();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function submit(fn: (v: Record<string, string>) => Promise<unknown>) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<
        string,
        string
      >;
      void run(() => fn(v));
    };
  }
  const notice = error && (
    <p role="alert" className="text-red-600 my-3">
      {error}
    </p>
  );
  if (!token)
    return (
      <main className="gate">
        <section>
          {brand}
          <h1>Sales workspace</h1>
          <p>Sign in with your local team credentials.</p>
          <form
            onSubmit={submit(async (v) => {
              const r = await api<{ token: string }>("login", v);
              sessionStorage.setItem("cs", r.token);
              setToken(r.token);
            })}
          >
            <label>
              Organization
              <input name="org" defaultValue="atlas" required />
            </label>
            <label>
              Username
              <input name="id" defaultValue="admin" required />
            </label>
            <label>
              Password
              <input name="secret" type="password" required />
            </label>
            {notice}
            <button disabled={busy}>
              Sign in <ArrowUpRight size={17} />
            </button>
          </form>
        </section>
      </main>
    );
  const card = (r: Row) => (
    <button className="card" key={r.id} onClick={() => open(r.id)}>
      <span className="flex items-center gap-3">
        <b className="avatar">{r.name.slice(0, 2).toUpperCase()}</b>
        <span className="grow">{r.name}</span>
        <ChevronRight size={16} />
      </span>
      <small>
        {r.fields.plan ||
          r.email ||
          (r.fields.score
            ? "Priority score · " + r.fields.score
            : tabs[r.kind])}
      </small>
      <span className="flex justify-between items-center border-t border-slate-100 pt-3">
        <span>{r.kind === "deal" ? money(r.amount) : ""}</span>
        <small>@{r.owner}</small>
      </span>
    </button>
  );
  return (
    <div className="shell">
      <aside>
        {brand}
        <small>WORKSPACE</small>
        <nav>
          {(Object.keys(tabs) as Kind[]).map((k, i) => {
            const Icon = icons[i];
            return (
              <button
                key={k}
                className={type === k ? "active" : ""}
                onClick={() => {
                  tab(k);
                  find("");
                  go(1);
                  warn("");
                }}
              >
                <Icon size={18} />
                {tabs[k]}
              </button>
            );
          })}
        </nav>
        <button
          className="mt-auto"
          onClick={() =>
            run(async () => {
              try {
                await api("logout", {});
              } finally {
                reset();
              }
            })
          }
        >
          <LogOut size={17} />
          Sign out
        </button>
      </aside>
      <main className="min-w-0">
        <header>
          <span className="capitalize">{user?.org} / Sales</span>
          <span className="flex items-center gap-2">
            <b className="avatar">{user?.id.slice(0, 2).toUpperCase()}</b>
            {user?.id} · {user?.role}
          </span>
        </header>
        <article>
          {user && user.role !== "support" && (
            <Operations token={token} api={api} run={run} open={open} />
          )}
          <div className="bar">
            <h1>{type === "deal" ? "Sales pipeline" : tabs[type]}</h1>
            {user && user.role !== "support" && (
              <div className="flex gap-2 flex-wrap">
                <button className="light" onClick={() => open("import")}>
                  <Upload size={16} />
                  Import leads
                </button>
                {(user.role !== "marketing" || type === "lead") && (
                  <button onClick={() => open("new")}>
                    <Plus size={17} />
                    New {type}
                  </button>
                )}
              </div>
            )}
          </div>
          {type === "lead" && <Priority token={token} api={api} />}
          {type === "deal" && (
            <>
              <Pipelines
                token={token}
                api={api}
                run={run}
                items={pipelines.data || []}
                selected={pipeline}
                choose={(v) => {
                  choose(v);
                  go(1);
                }}
                admin={user?.role === "admin"}
              />
              <div className="metrics">
                {["Open pipeline", "Weighted forecast", "Closed won"].map(
                  (title, i) => {
                    const Icon = [Wallet, ChartNoAxesCombined, Trophy][i];
                    return (
                      <section key={title}>
                        <Icon size={21} />
                        <small>{title}</small>
                        <h2>
                          {s ? money([s.open, s.weighted, s.won][i]) : "—"}
                        </h2>
                      </section>
                    );
                  },
                )}
              </div>
              <small>
                {stats.error
                  ? "Forecast unavailable · Your records remain accessible"
                  : `Visible deals in pipeline   ·   Win rate ${s?.conversion == null ? "—" : Math.round(s.conversion * 100) + "%"}   ·   Velocity ${s?.velocity == null ? "—" : money(s.velocity) + "/day"}`}
              </small>
            </>
          )}
          <div className="bar my-6">
            <label className="search">
              <Search size={17} />
              <input
                aria-label="Search by name"
                placeholder="Search by name"
                value={search}
                onChange={(e) => {
                  find(e.target.value);
                  go(1);
                }}
              />
            </label>
            <div className="flex items-center gap-3">
              <button
                className="light"
                disabled={page === 1}
                onClick={() => go(page - 1)}
              >
                Previous
              </button>
              {page}
              <button
                className="light"
                disabled={!list.data?.more}
                onClick={() => go(page + 1)}
              >
                Next
              </button>
            </div>
          </div>
          {!modal && notice}
          {list.isPending ? (
            "Loading records…"
          ) : list.error ? (
            <button onClick={() => list.refetch()}>Retry loading</button>
          ) : !records.length ? (
            "No matching records"
          ) : type === "deal" ? (
            <div className="board">
              {stages.map((stage, i) => {
                const group = records.filter((r) => r.stage === stage);
                return (
                  <section key={stage}>
                    <div className="flex gap-2 items-center font-semibold">
                      <i
                        style={{
                          background: [
                            "#9581ee",
                            "#459bea",
                            "#eaa337",
                            "#23a584",
                            "#df7287",
                          ][i],
                        }}
                      />
                      {stage}
                      <small>{group.length}</small>
                    </div>
                    <small>
                      {money(group.reduce((n, r) => n + r.amount, 0))}
                    </small>
                    {group.map(card)}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {records.map(card)}
            </div>
          )}
        </article>
      </main>
      {modal && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => open("")}
        >
          <div className="bar">
            <h2>
              {modal === "new"
                ? "New " + type
                : modal === "import"
                  ? "Import leads"
                  : d?.name || "Details"}
            </h2>
            <button
              className="light"
              aria-label="Close"
              onClick={() => open("")}
            >
              <X size={17} />
            </button>
          </div>
          {notice}
          <fieldset disabled={busy}>
            {modal === "new" ? (
              <form
                onSubmit={submit(async (v) => {
                  if (
                    !z.string().trim().min(1).max(100).safeParse(v.name).success
                  )
                    throw Error("Enter a valid name");
                  await api("records", {
                    ...v,
                    kind: type,
                    pipeline: type === "deal" ? pipeline : "default",
                    amount: Number(v.amount || 0),
                  });
                  open("");
                  find("");
                  go(1);
                })}
              >
                <label>
                  Name
                  <input name="name" required maxLength={100} />
                </label>
                {["lead", "contact"].includes(type) && (
                  <label>
                    Email
                    <input name="email" required type="email" />
                  </label>
                )}
                {type === "deal" && (
                  <>
                    <label>
                      Value in INR
                      <input name="amount" type="number" min="0" required />
                    </label>
                    <label>
                      Offer
                      <input name="plan" />
                    </label>
                  </>
                )}
                <button>Create {type}</button>
              </form>
            ) : modal === "import" ? (
              <>
                <p>Upload a CSV with headers name,email. Up to 250 rows.</p>
                <input
                  type="file"
                  accept=".csv"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    preview([]);
                    file(f ? await f.text() : "");
                  }}
                />
                <button
                  disabled={!csv}
                  onClick={() =>
                    run(async () => {
                      const commit = rows.length > 0;
                      preview(
                        await api<Preview[]>("imports", {
                          csv_text: csv,
                          commit,
                        }),
                      );
                      if (commit) {
                        file("");
                        tab("lead");
                        go(1);
                        find("");
                      }
                    })
                  }
                >
                  {!rows.length
                    ? "Preview"
                    : csv
                      ? "Import valid rows"
                      : "Finished"}
                </button>
                {rows.map((r, i) => (
                  <p key={i}>
                    {r.name} · {r.email} · {r.status} · {r.score}
                  </p>
                ))}
              </>
            ) : detail.error ? (
              "Record unavailable"
            ) : !d ? (
              "Loading…"
            ) : (
              <>
                <p>
                  {d.email || d.fields.plan} · Owner @{d.owner}
                </p>
                {user?.role !== "support" && (
                  <form
                    className="inlineform"
                    onSubmit={submit(async (v) => {
                      await api(
                        path,
                        { name: v.name, version: d.version },
                        "PATCH",
                      );
                    })}
                  >
                    <input
                      aria-label="Name"
                      name="name"
                      defaultValue={d.name}
                      required
                    />
                    <button>Rename</button>
                  </form>
                )}
                {["admin", "manager"].includes(user?.role || "") && (
                  <Owner
                    token={token}
                    api={api}
                    run={run}
                    path={path}
                    owner={d.owner}
                    version={d.version}
                  />
                )}
                {user?.role !== "support" &&
                  ["lead", "contact", "deal"].includes(d.kind) && (
                    <form
                      key={d.id + "/" + d.version}
                      onSubmit={submit(async (v) => {
                        await api(
                          path,
                          {
                            version: d.version,
                            ...(d.kind === "deal"
                              ? { amount: Number(v.amount), plan: v.plan }
                              : { email: v.email }),
                          },
                          "PATCH",
                        );
                      })}
                    >
                      {d.kind === "deal" ? (
                        <>
                          <label>
                            Deal value
                            <input
                              name="amount"
                              type="number"
                              min="0"
                              max="1000000000"
                              defaultValue={d.amount}
                              required
                            />
                          </label>
                          <label>
                            Offer
                            <input
                              name="plan"
                              defaultValue={d.fields.plan || ""}
                            />
                          </label>
                        </>
                      ) : (
                        <label>
                          Email
                          <input
                            name="email"
                            type="email"
                            defaultValue={d.email}
                            required
                          />
                        </label>
                      )}
                      <button>Save details</button>
                    </form>
                  )}
                {d.kind === "deal" && (
                  <>
                    <h3>
                      {money(d.amount)} · {d.stage}
                    </h3>
                    {stages.indexOf(d.stage) < 3 && (
                      <div className="flex gap-2">
                        {[stages[stages.indexOf(d.stage) + 1], "Lost"].map(
                          (stage) => (
                            <button
                              key={stage}
                              onClick={() =>
                                run(() =>
                                  api(
                                    path,
                                    { stage, version: d.version },
                                    "PATCH",
                                  ),
                                )
                              }
                            >
                              Move to {stage}
                            </button>
                          ),
                        )}
                      </div>
                    )}
                    <h3>Collaborators</h3>
                    {d.team.map((t) => (
                      <button
                        className="light"
                        key={t.member}
                        onClick={() =>
                          run(() =>
                            api(path + "/share", {
                              member: t.member,
                              remove: true,
                            }),
                          )
                        }
                      >
                        {t.member} ×
                      </button>
                    ))}
                    <form
                      className="inlineform"
                      onSubmit={submit((v) => api(path + "/share", v))}
                    >
                      <input
                        aria-label="Representative"
                        name="member"
                        placeholder="Rep username"
                        required
                      />
                      <button>Share</button>
                    </form>
                  </>
                )}
                {["contact", "company"].includes(d.kind) && (
                  <>
                    <h3>Relationships</h3>
                    {d.links.map((l) => (
                      <div key={l.id} className="bar">
                        <button className="light" onClick={() => open(l.id)}>
                          {l.name}
                        </button>
                        {d.kind === "contact" && user?.role !== "support" && (
                          <button
                            onClick={() =>
                              run(() =>
                                api(path + "/link", {
                                  company: l.id,
                                  remove: true,
                                }),
                              )
                            }
                          >
                            Unlink
                          </button>
                        )}
                      </div>
                    ))}
                    {d.kind === "contact" && user?.role !== "support" && (
                      <form
                        className="inlineform"
                        onSubmit={submit((v) => api(path + "/link", v))}
                      >
                        <select name="company" aria-label="Company" required>
                          {companies.data?.rows.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <button>Link</button>
                      </form>
                    )}
                  </>
                )}
                {user?.role !== "support" && (
                  <>
                    <Tools
                      key={path}
                      path={path}
                      token={token}
                      api={api}
                      run={run}
                    />
                    <h3>Activity timeline</h3>
                    <form
                      onSubmit={submit(async (v) => {
                        await api(path + "/events", v);
                      })}
                    >
                      <select name="action" aria-label="Activity type">
                        {["Note", "Call", "Email", "Task"].map((a) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                      <input
                        name="body"
                        placeholder="Activity details"
                        required
                      />
                      <button>Log activity</button>
                    </form>
                    {d.events.map((e, i) => (
                      <p key={i}>
                        <b>{e.action}</b> · {e.body}
                        <br />
                        <small>
                          {e.actor} · {new Date(e.created).toLocaleString()}
                        </small>
                      </p>
                    ))}
                  </>
                )}
                {(user?.role === "admin" || user?.id === d.owner) && (
                  <button
                    className="light"
                    onClick={() =>
                      confirm("Delete this record and its timeline?") &&
                      run(async () => {
                        await api(path, { version: d.version }, "DELETE");
                        open("");
                      })
                    }
                  >
                    Delete record
                  </button>
                )}
              </>
            )}
          </fieldset>
        </dialog>
      )}
    </div>
  );
}
