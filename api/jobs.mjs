// One transaction claims one due job. Task and checkpoint commit together.
export async function processOne(tx, simulate = false) {
  const q = async (s, ...args) => (await tx.query(s, args)).rows;
  const [job] =
    await q(`select j.*,r.owner,r.stage as current_stage,r.amount,b.enabled,b.stage,b.minimum,b.title
 from jobs j join rules b on j.org=b.org and b.id=j.rule
 join records r on j.org=r.org and j.parent=r.id
 where state='waiting' and due<=now() order by due limit 1 for update of j skip locked`);
  if (!job) return false;
  const { org, id, parent, version, owner, title } = job;
  const finish = (state, reason = null) =>
    q(
      "update jobs set state=$3,reason=$4,attempts=attempts+1,due=now()+interval '10 seconds' where org=$1 and id=$2",
      org,
      id,
      state,
      reason,
    );
  if (
    !job.enabled ||
    job.stage !== job.current_stage ||
    job.amount < job.minimum
  )
    return finish("skipped", "Condition changed");
  await q("savepoint perform_action");
  try {
    if (simulate) throw Error("fixture failure");
    await q(
      "insert into actions(org,parent,actor,kind,title,status,source,version) values($1,$2,$3,'task',$4,'open',$5,$6) on conflict do nothing",
      org,
      parent,
      owner,
      title,
      "job/" + id,
      version,
    );
    await finish("done");
  } catch {
    await q("rollback to savepoint perform_action");
    await finish(
      job.attempts >= 2 ? "failed" : "waiting",
      "Task insert failed",
    );
  }
  return true;
}
