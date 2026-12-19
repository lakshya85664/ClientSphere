import { useQuery } from "@tanstack/react-query";
export type Pipeline = {
  slug: string;
  name: string;
  discovery: number;
  qualified: number;
  proposal: number;
};
type Shared = {
  token: string;
  api: <T>(path: string, body?: unknown, method?: string) => Promise<T>;
  run: (fn: () => Promise<unknown>) => Promise<void>;
};
export function Pipelines({
  items,
  selected,
  choose,
  admin,
  api,
  run,
}: Shared & {
  items: Pipeline[];
  selected: string;
  choose: (s: string) => void;
  admin: boolean;
}) {
  const current = items.find((p) => p.slug === selected);
  return (
    <section className="tools">
      <div className="bar">
        <label className="flex items-center gap-2">
          Pipeline
          <select
            aria-label="Pipeline"
            value={selected}
            onChange={(e) => choose(e.target.value)}
          >
            {items.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {current && (
          <small>
            Forecast weights {current.discovery}% / {current.qualified}% /{" "}
            {current.proposal}%
          </small>
        )}
      </div>
      {admin && (
        <details>
          <summary>Manage pipelines</summary>
          {current && (
            <form
              key={current.slug + JSON.stringify(current)}
              className="rule"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                run(() => api("pipelines/" + current.slug, values(f), "PATCH"));
              }}
            >
              <label>
                Name
                <input name="name" defaultValue={current.name} required />
              </label>
              {weights(current)}
              <button>Save settings</button>
            </form>
          )}
          {selected !== "default" && (
            <button
              className="light"
              onClick={() =>
                confirm("Delete this empty pipeline?") &&
                run(async () => {
                  await api("pipelines/" + selected, {}, "DELETE");
                  choose("default");
                })
              }
            >
              Delete pipeline
            </button>
          )}
          <h3>Add pipeline</h3>
          <form
            className="rule"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(async () => {
                await api("pipelines", { slug: f.get("slug"), ...values(f) });
                choose(String(f.get("slug")));
              });
            }}
          >
            <label>
              Identifier
              <input name="slug" pattern="[a-z0-9\\-]{1,40}" required />
            </label>
            <label>
              Name
              <input name="name" required />
            </label>
            {weights({ discovery: 20, qualified: 50, proposal: 80 })}
            <button>Add pipeline</button>
          </form>
        </details>
      )}
    </section>
  );
}
function values(f: FormData) {
  return {
    name: f.get("name"),
    discovery: Number(f.get("discovery")),
    qualified: Number(f.get("qualified")),
    proposal: Number(f.get("proposal")),
  };
}
function weights(p: {
  discovery: number;
  qualified: number;
  proposal: number;
}) {
  return (["discovery", "qualified", "proposal"] as const).map((k) => (
    <label key={k} className="capitalize">
      {k} %
      <input
        type="number"
        min="0"
        max="100"
        required
        name={k}
        defaultValue={p[k]}
      />
    </label>
  ));
}
export function Owner({
  token,
  api,
  run,
  path,
  owner,
  version,
}: Shared & { path: string; owner: string; version: number }) {
  const { data } = useQuery({
    queryKey: ["owners", token],
    queryFn: () => api<{ id: string; team: string }[]>("owners"),
  });
  return (
    <form
      className="inlineform"
      key={owner}
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        run(() => api(path + "/assign", { owner: f.get("owner"), version }));
      }}
    >
      <select name="owner" aria-label="New owner" defaultValue={owner}>
        {data?.map((m) => (
          <option key={m.id} value={m.id}>
            {m.id} · {m.team}
          </option>
        ))}
      </select>
      <button disabled={!data?.length}>Reassign</button>
    </form>
  );
}
export function Priority({ token, api }: Pick<Shared, "token" | "api">) {
  const { data } = useQuery({
    queryKey: ["priority", token],
    queryFn: () =>
      api<{ id: string; name: string; score: number }[]>("priority"),
  });
  return (
    <details className="tools">
      <summary>Lead priority ranking</summary>
      <p>
        CSV score uses 40 points for valid input plus the configured
        business-domain bonus. Zero means not scored.
      </p>
      {data?.map((r) => (
        <p key={r.id}>
          {r.name} · {r.score}/100
        </p>
      ))}
    </details>
  );
}
