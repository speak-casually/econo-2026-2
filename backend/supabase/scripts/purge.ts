// Storage 네 버킷의 모든 파일과 auth.users 전체를 지운다 (BE-14). 12/20 정리와 1/31 파기에 쓴다.
// 사용: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... deno run --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY --allow-net purge.ts [--yes]
// --yes가 없으면 지울 개수만 출력하고 아무것도 지우지 않는다. 사용자를 지우면 외래 키 cascade로 나머지 데이터가 지워진다.

export const BUCKETS = ["avatars", "gift-photos", "card-images", "gift-faces"];
const PAGE = 100;

export type Env = { url: string; key: string };
export type Plan = { files: { bucket: string; path: string }[]; userIds: string[]; missingBuckets: string[] };

async function call(f: typeof fetch, env: Env, path: string, init: RequestInit = {}): Promise<Response> {
  return await f(env.url + path, {
    ...init,
    headers: { Authorization: `Bearer ${env.key}`, apikey: env.key, "Content-Type": "application/json" },
  });
}

// 폴더(id가 null)는 안으로 들어가며 모든 파일 경로를 모은다. 버킷이 없으면 null.
async function listBucket(f: typeof fetch, env: Env, bucket: string): Promise<string[] | null> {
  // 없는 버킷도 목록 API는 200 []을 돌려주므로 버킷 조회로 먼저 확인한다(실제 Storage는 400 NoSuchBucket).
  // card-images(BE-15)·gift-faces(BE-17)는 그 전에는 없을 수 있다.
  const head = await call(f, env, `/storage/v1/bucket/${bucket}`);
  if (!head.ok) {
    const text = await head.text();
    if (/not.?found|NoSuchBucket/i.test(text)) return null;
    throw new Error(`bucket ${bucket}: ${head.status} ${text}`);
  }
  const out: string[] = [];
  const walk = async (prefix: string): Promise<void> => {
    for (let offset = 0; ; offset += PAGE) {
      const res = await call(f, env, `/storage/v1/object/list/${bucket}`, {
        method: "POST",
        body: JSON.stringify({ prefix, limit: PAGE, offset }),
      });
      if (!res.ok) throw new Error(`list ${bucket}/${prefix}: ${res.status} ${await res.text()}`);
      const items: { name: string; id: string | null }[] = await res.json();
      for (const it of items) {
        const p = prefix ? `${prefix}/${it.name}` : it.name;
        if (it.id === null) await walk(p);
        else out.push(p);
      }
      if (items.length < PAGE) return;
    }
  };
  await walk("");
  return out;
}

async function listUserIds(f: typeof fetch, env: Env): Promise<string[]> {
  const ids: string[] = [];
  for (let page = 1; ; page++) {
    const res = await call(f, env, `/auth/v1/admin/users?page=${page}&per_page=${PAGE}`);
    if (!res.ok) throw new Error(`list users: ${res.status} ${await res.text()}`);
    const { users } = await res.json() as { users: { id: string }[] };
    ids.push(...users.map((u) => u.id));
    if (users.length < PAGE) return ids;
  }
}

export async function makePlan(f: typeof fetch, env: Env): Promise<Plan> {
  const files: Plan["files"] = [];
  const missingBuckets: string[] = [];
  for (const bucket of BUCKETS) {
    const paths = await listBucket(f, env, bucket);
    if (paths === null) missingBuckets.push(bucket);
    else files.push(...paths.map((path) => ({ bucket, path })));
  }
  return { files, userIds: await listUserIds(f, env), missingBuckets };
}

// 파일을 먼저 지우고 사용자를 지운다.
export async function applyPlan(f: typeof fetch, env: Env, plan: Plan): Promise<void> {
  for (const bucket of BUCKETS) {
    const paths = plan.files.filter((x) => x.bucket === bucket).map((x) => x.path);
    for (let i = 0; i < paths.length; i += PAGE) {
      const res = await call(f, env, `/storage/v1/object/${bucket}`, {
        method: "DELETE",
        body: JSON.stringify({ prefixes: paths.slice(i, i + PAGE) }),
      });
      if (!res.ok) throw new Error(`delete files ${bucket}: ${res.status} ${await res.text()}`);
    }
  }
  for (const id of plan.userIds) {
    const res = await call(f, env, `/auth/v1/admin/users/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error(`delete user ${id}: ${res.status} ${await res.text()}`);
  }
}

export async function run(args: string[], env: Env, f: typeof fetch, log: (s: string) => void = console.log): Promise<Plan> {
  const plan = await makePlan(f, env);
  log(`target: ${env.url}`);
  for (const b of BUCKETS) {
    log(`${b}: ${plan.missingBuckets.includes(b) ? "bucket missing (skipped)" : plan.files.filter((x) => x.bucket === b).length + " files"}`);
  }
  log(`users: ${plan.userIds.length}`);
  if (!args.includes("--yes")) {
    log("dry run: nothing deleted. add --yes to delete.");
    return plan;
  }
  await applyPlan(f, env, plan);
  log("deleted.");
  return plan;
}

if (import.meta.main) {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
    Deno.exit(1);
  }
  await run(Deno.args, { url: url.replace(/\/$/, ""), key }, fetch);
}
