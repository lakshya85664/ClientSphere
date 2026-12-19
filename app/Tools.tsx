import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
type Shared = {
  token: string;
  api: <T>(path: string, body?: unknown, method?: string) => Promise<T>;
  run: (fn: () => Promise<unknown>) => Promise<void>;
};
type Overview = {
  tasks: {
    id: string;
    name: string;
    parent: string;
    title: string;
    due: string;
  }[];
  rules?: {
    id: string;
    title: string;
    minimum: number;
    stage: string;
    delay: number;
    enabled: boolean;
  }[];
  jobs?: { id: string; state: string; attempts: number; reason: string }[];
  metrics?: {
    outcome: string;
    runs: number;
    ms: number;
    hits: number;
    units: number;
  }[];
};
export function Operations({
  token,
  api,
  run,
  open,
}: Shared & { open: (id: string) => void }) {
  const { data: o, error } = useQuery({
    queryKey: ["ops", token],
    queryFn: () => api<Overview>("operations"),
    refetchInterval: 10000,
  });
  if (!o)
    return (
      <small>{error ? "Operations unavailable" : "Loading operations…"}</small>
    );
  return (
    <details className="tools">
      <summary>
        Follow-ups · {o.tasks.length} open{" "}
        {o.rules && "   /   Automation & AI usage"}
      </summary>
      {o.tasks.length === 0 && (
        <p>No open tasks. Open a record to schedule a follow-up.</p>
      )}
      {o.tasks.map((a) => (
        <button key={a.id} className="light" onClick={() => open(a.parent)}>
          {a.name} · {a.title} · {new Date(a.due).toLocaleString()}
        </button>
      ))}
      {o.rules && (
        <>
          <h3>Stage automation</h3>
          <p>
            Schedule a task when a deal enters a stage and meets the minimum
            value.
          </p>
          <form
            className="rule"
            onSubmit={(e) => {
              e.preventDefault();
              const b = Object.fromEntries(new FormData(e.currentTarget));
              run(() =>
                api("rules", {
                  ...b,
                  minimum: Number(b.minimum),
                  delay: Number(b.delay),
                }),
              );
            }}
          >
            <label>
              Stage
              <select name="stage">
                {["Qualified", "Proposal", "Won", "Lost"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Minimum ₹
              <input
                name="minimum"
                type="number"
                min="0"
                defaultValue="0"
                required
              />
            </label>
            <label>
              Delay in minutes
              <input
                name="delay"
                type="number"
                min="0"
                max="43200"
                defaultValue="0"
                required
              />
            </label>
            <label>
              Task title
              <input name="title" required maxLength={250} />
            </label>
            <button>Add rule</button>
          </form>
          {o.rules.map((r) => (
            <div key={r.id} className="bar">
              <span>
                {r.stage} · ₹{r.minimum}+ · {r.delay} min · {r.title}
              </span>
              <button
                className="light"
                onClick={() =>
                  run(() =>
                    api("rules/" + r.id, { enabled: !r.enabled }, "PATCH"),
                  )
                }
              >
                {r.enabled ? "Pause" : "Resume"}
              </button>
            </div>
          ))}
          <h3>Execution history</h3>
          {!o.jobs?.length && <small>No jobs yet</small>}
          {o.jobs?.map((j) => (
            <div key={j.id} className="bar">
              {j.id.slice(0, 8)} · {j.state} · {j.attempts} attempts {j.reason}
              {j.state === "failed" && (
                <button
                  onClick={() => run(() => api("jobs/" + j.id + "/retry", {}))}
                >
                  Retry
                </button>
              )}
            </div>
          ))}
          <h3>Assistant usage</h3>
          {!o.metrics?.length && <small>No requests yet</small>}
          {o.metrics?.map((m) => (
            <p key={m.outcome}>
              {m.outcome} · {m.runs} requests · {m.ms} ms average · {m.hits}{" "}
              citations · ~{m.units} input tokens · local model
            </p>
          ))}
        </>
      )}
    </details>
  );
}
type Action = {
  id: string;
  kind: string;
  title: string;
  status: string;
  due: string;
  generated: boolean;
  reference: string;
  feedback: string;
};
type Actions = { enabled: boolean; consent: boolean; actions: Action[] };
export function Tools({ token, api, run, path }: Shared & { path: string }) {
  const { data, error } = useQuery({
    queryKey: ["tools", path, token],
    queryFn: () => api<Actions>(path + "/actions"),
    refetchInterval: 10000,
  });
  const [message, set] = useState("");
  if (!data) return <small>{error ? "Actions unavailable" : "Loading…"}</small>;
  function decide(a: Action, command: string) {
    const note =
      command === "feedback" ? prompt("What should be corrected?") : undefined;
    if (command === "feedback" && !note) return;
    run(() => api(path + "/actions/" + a.id, { command, note }, "PATCH"));
  }
  return (
    <>
      <details className="tools">
        <summary>Tasks & sales assistant</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            run(() =>
              api(path + "/tasks", {
                title: f.get("title"),
                due: new Date(String(f.get("due"))).toISOString(),
                key: crypto.randomUUID(),
              }),
            );
          }}
        >
          <label>
            Follow-up
            <input name="title" required maxLength={250} />
          </label>
          <label>
            Due locally
            <input type="datetime-local" name="due" required />
          </label>
          <button>Schedule task</button>
        </form>
        {data.enabled && (
          <>
            <h3>Sales assistant</h3>
            <p>
              Local suggestion from recent activity. Log a note or call first.
              Email and calendar actions stay in the sandbox.
            </p>
            <button
              className="light"
              onClick={() =>
                run(() => api(path + "/consent", { consent: !data.consent }))
              }
            >
              {data.consent ? "Revoke" : "Record"} contact consent
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                run(async () => {
                  const r = await api<{ outcome: string; evidence?: string }>(
                    path + "/suggest",
                    { question: f.get("question") },
                  );
                  set(
                    (
                      {
                        proposed:
                          "Review the suggestion below. Source activity · " +
                          r.evidence,
                        missing: "Log a note or call to ground a suggestion.",
                        refused: "Ask for one task, email or meeting.",
                        unavailable:
                          "Assistant unavailable. Manual tasks still work.",
                      } as Record<string, string>
                    )[r.outcome],
                  );
                });
              }}
            >
              <input
                aria-label="Assistant request"
                name="question"
                defaultValue="Suggest a follow up task"
                maxLength={180}
                required
              />
              <button>Suggest action</button>
            </form>
            <p role="status">{message}</p>
          </>
        )}
        {data.actions.map((a) => (
          <section key={a.id} className="rounded-xl p-3 my-3 bg-white">
            <b>
              {a.kind} · {a.status}
            </b>
            <p>{a.title}</p>
            {a.generated ? (
              <small>AI suggestion · source {a.reference.slice(0, 8)}</small>
            ) : (
              <small>{new Date(a.due).toLocaleString()}</small>
            )}
            <div className="flex flex-wrap gap-2 mt-2">
              {a.status === "pending" && (
                <>
                  <button onClick={() => decide(a, "approve")}>
                    Approve {a.kind}
                  </button>
                  <button className="light" onClick={() => decide(a, "reject")}>
                    Reject
                  </button>
                </>
              )}
              {a.status === "open" && (
                <button onClick={() => decide(a, "complete")}>Complete</button>
              )}
              {["open", "sandboxed"].includes(a.status) && (
                <button className="light" onClick={() => decide(a, "cancel")}>
                  Cancel
                </button>
              )}
              {a.generated && (
                <button className="light" onClick={() => decide(a, "feedback")}>
                  Feedback
                </button>
              )}
            </div>
            {a.feedback && <p>{a.feedback}</p>}
          </section>
        ))}
      </details>
    </>
  );
}
