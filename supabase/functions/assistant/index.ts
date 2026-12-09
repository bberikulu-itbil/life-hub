import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import {
  PROVIDERS, buildChain, callCompat, callOpenRouter, cleanHistory, contextPrompt, skillPrompt, approvedCalls, langPrompt, stylePrompt, decryptKey, encryptKey, freeToolModels, listModels,
  parseRoute, parseTranslation, pickModel, providerOrder, routeMessages, runLoop, runTool, systemPrompt, templateMessages, toolsFor,
  transcribe, translateMessages, type RouteTarget,
} from "./core.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Model = (messages: any[], tools?: unknown[]) => Promise<{ message: any; model: string }>;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  // A client scoped to the caller, so every query runs under their row-level security.
  const publishable = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}").default ?? Deno.env.get("SUPABASE_ANON_KEY");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, publishable, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const { data: owner } = await db.rpc("is_hub_owner");
  if (owner !== true) return json({ error: "Бұл Hub-қа тек оның иесі кіре алады." }, 403);

  // Keys: the ones added on the settings page (encrypted, in hub_key items) win over Supabase secrets.
  const secret = Deno.env.get("HUB_SECRET") ?? "";
  const { data: keyRows } = await db.from("items").select("id, data").eq("app", "hub_key");
  const saved: Record<string, { id: string; data: any }> = Object.fromEntries((keyRows ?? []).map((r: any) => [r.data?.provider, r]));
  async function keyOf(id: string): Promise<string> {
    const row = saved[id];
    if (row && secret) { try { return await decryptKey(secret, row.data.enc); } catch { /* a changed HUB_SECRET: fall back to env */ } }
    const env = PROVIDERS[id]?.env;
    return env ? Deno.env.get(env) ?? "" : "";
  }

  const groq = await keyOf("groq");
  // Voice: audio comes as form data (file + lang), only the transcript goes back.
  if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
    if (!groq) return json({ error: "Дауысты тану қосылмаған: Баптаулар → ЖИ провайдерлері бөлімінде Groq кілтін қос." }, 501);
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof Blob) || file.size < 1000) return json({ error: "Дауыс жазылмады, қайта көр." }, 400);
    if (file.size > 24_000_000) return json({ error: "Жазба тым ұзын." }, 400);
    try { return json({ text: await transcribe(groq, file, String(form!.get("lang") ?? "kk")) }); }
    catch (e) { return json({ error: `Дауыс танылмады: ${(e as Error).message}` }, 502); }
  }

  const body = await req.json().catch(() => ({}));
  const orKey = await keyOf("openrouter");

  // One caller per connected provider, in the user's order. OpenRouter runs the model chain (the user's models, then free ones).
  async function providers(onlyId?: string): Promise<{ id: string; call: Model }[]> {
    const out: { id: string; call: Model }[] = [];
    for (const id of providerOrder(body.order)) {
      if (onlyId ? id !== onlyId : (Array.isArray(body.off) && body.off.includes(id))) continue;
      const key = id === "groq" ? groq : id === "openrouter" ? orKey : await keyOf(id);
      if (!key) continue;
      const p = PROVIDERS[id], model = saved[id]?.data.model || p.model;
      if (id === "openrouter") {
        const chain = buildChain(body.models, await freeToolModels().catch(() => []));
        out.push({ id, call: (m, tools) => callOpenRouter(key, chain, m, fetch, tools) });
      } else if (id === "groq" && !saved.groq?.data.model) {
        // Groq's free models one after another: one may be busy or retired.
        out.push({ id, call: async (m, tools) => {
          let last: unknown;
          for (const gm of ["openai/gpt-oss-120b", "moonshotai/kimi-k2-instruct", "llama-3.3-70b-versatile"]) {
            try { const r = await callCompat(p.base, key, gm, m, fetch, tools); return { ...r, model: `groq/${r.model}` }; } catch (e) { last = e; }
          }
          throw last;
        } });
      } else out.push({ id, call: async (m, tools) => { const r = await callCompat(p.base, key, model, m, fetch, tools); return { ...r, model: `${id}/${r.model}` }; } });
    }
    return out;
  }
  // Tries each provider in turn: one that fails or is out of quota hands over to the next.
  async function callAny(messages: any[], tools?: unknown[]) {
    const list = await providers();
    if (!list.length) throw new Error("ЖИ провайдері қосылмаған: Баптаулар → ЖИ провайдерлері бөлімінде кілт қос.");
    const errors: string[] = [];
    for (const p of list) {
      try { return await p.call(messages, tools); } catch (e) { errors.push(`${PROVIDERS[p.id].name}: ${(e as Error).message}`); }
    }
    throw new Error(errors.join("; "));
  }

  if (body.action === "status") {
    if (!orKey) return json({ ok: false });
    const res = await fetch("https://openrouter.ai/api/v1/key", { headers: { Authorization: `Bearer ${orKey}` } });
    const d = (await res.json().catch(() => ({}))).data ?? {};
    return json({ ok: res.ok, free: d.free_model_daily_requests ?? null, usage_daily: d.usage_daily ?? null, limit_remaining: d.limit_remaining ?? null });
  }
  if (body.action === "models") return json({ models: await freeToolModels() });
  // projects: takes a project's context and routes messages; keys: the settings page can add provider keys.
  if (body.action === "caps") return json({ stt: !!groq, groq: !!groq, openrouter: !!orKey, projects: true, skills: true, agents: true, clarify: true, lang: true, keys: !!secret, dry: true });

  // The settings page: which providers are connected, never the keys themselves.
  if (body.action === "providers") {
    const list = await Promise.all(providerOrder(body.order).map(async (id) => {
      const p = PROVIDERS[id], row = saved[id], env = p.env ? !!Deno.env.get(p.env) : false;
      return { id, name: p.name, free: !!p.free, connected: !!(row || env), source: row ? "settings" : env ? "secret" : null, last4: row?.data.last4 ?? null, model: row?.data.model || p.model };
    }));
    return json({ providers: list, keys: !!secret });
  }
  if (body.action === "set_key") {
    const id = String(body.provider ?? ""), p = PROVIDERS[id], key = String(body.key ?? "").trim();
    if (!p) return json({ error: "Белгісіз провайдер." }, 400);
    if (!secret) return json({ error: "Серверде HUB_SECRET қосылмаған, кілтті шифрлауға болмайды." }, 501);
    if (key.length < 12 || key.length > 300 || /\s/.test(key)) return json({ error: "Кілт дұрыс емес сияқты." }, 400);
    let models: string[] = [];
    try { models = await listModels(p.base, key); } catch (e) { return json({ error: `Кілт жұмыс істемеді: ${(e as Error).message}` }, 400); }
    const model = id === "openrouter" ? "" : pickModel(p, models, String(body.model ?? "").trim());
    const data = { provider: id, enc: await encryptKey(secret, key), last4: key.slice(-4), model };
    const { error } = saved[id] ? await db.from("items").update({ data }).eq("id", saved[id].id) : await db.from("items").insert({ app: "hub_key", data });
    return error ? json({ error: error.message }, 500) : json({ ok: true, last4: data.last4, model, models: models.slice(0, 200) });
  }
  if (body.action === "set_model") {
    const id = String(body.provider ?? ""), row = saved[id];
    if (!row) return json({ error: "Алдымен кілт қос." }, 400);
    const { error } = await db.from("items").update({ data: { ...row.data, model: String(body.model ?? "").trim().slice(0, 100) } }).eq("id", row.id);
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }
  if (body.action === "del_key") {
    const row = saved[String(body.provider ?? "")];
    if (row) await db.from("items").delete().eq("id", row.id);
    return json({ ok: true });
  }
  if (body.action === "test") {
    const [p] = await providers(String(body.provider ?? ""));
    if (!p) return json({ ok: false, error: "Кілт қосылмаған." });
    const t = Date.now();
    try {
      const { message, model } = await p.call([{ role: "user", content: "Бір сөзбен жауап бер: Қазақстанның астанасы қай қала?" }], []);
      return json({ ok: true, model, ms: Date.now() - t, reply: String(message.content ?? "").trim().slice(0, 80) });
    } catch (e) { return json({ ok: false, error: (e as Error).message.slice(0, 300), ms: Date.now() - t }); }
  }

  if (body.action === "route") {
    const text = String(body.text ?? "").trim();
    const targets: RouteTarget[] = (Array.isArray(body.targets) ? body.targets : []).filter((t: any) => t && typeof t.id === "string" && typeof t.label === "string");
    if (!text || !targets.length) return json({ target: null });
    try {
      const { message, model } = await callAny(routeMessages(text, targets), []);
      return json({ target: parseRoute(String(message.content ?? ""), targets.map((t) => t.id)), model });
    } catch {
      return json({ target: null }); // routing is a convenience: on failure the message opens a standalone chat
    }
  }

  if (body.action === "template") {
    const info = String(body.info ?? "").trim();
    if (info.length < 10) return json({ error: "Сынып ақпараты тым қысқа." }, 400);
    try {
      const { message, model } = await callAny(templateMessages(info, String(body.signature ?? "").slice(0, 120), Array.isArray(body.tags) ? body.tags : []), []);
      const text = String(message.content ?? "").trim();
      return text ? json({ template: text, model }) : json({ error: "Модель бос жауап берді, қайта көр." }, 502);
    } catch (e) {
      return json({ error: `Модельдер жауап бермеді: ${(e as Error).message}` }, 502);
    }
  }

  if (body.action === "translate") {
    const word = String(body.word ?? "").trim();
    if (!word || word.length > 80) return json({ error: "Сөз бос не тым ұзын." }, 400);
    try {
      // a provider that answers with nonsense is skipped for the next one
      for (const p of await providers()) {
        const out = await p.call(translateMessages(word), []).then((r) => ({ ...parseTranslation(String(r.message.content ?? "")), model: r.model })).catch(() => null);
        if (out?.translation) return json(out);
      }
      return json({ error: "Модель дұрыс аударма бермеді. Аударманы өзің жаз." }, 502);
    } catch (e) {
      return json({ error: `Модельдер жауап бермеді: ${(e as Error).message}` }, 502);
    }
  }

  // An agent's proposed saves, approved by the user: run as the model's tool calls would have run.
  if (body.action === "apply") {
    const calls = approvedCalls(body.actions), today = String(body.now ?? "").slice(0, 10);
    if (!calls.length) return json({ error: "Сақтайтын жазба жоқ." }, 400);
    const out = [];
    for (const c of calls) {
      const r = await runTool(db, c.tool, c.args, today).catch((e) => ({ error: (e as Error).message }));
      out.push({ tool: c.tool, args: c.args, ok: !r.error, ...(r.error ? { error: String(r.error) } : {}) });
    }
    return json({ actions: out });
  }

  const history = cleanHistory(body.messages);
  if (history.at(-1)?.role !== "user") return json({ error: "Хабарлама бос." }, 400);

  const now = String(body.now ?? "").slice(0, 80), tools = toolsFor(body.toolsOff).filter((t) => body.clarify !== false || t.function.name !== "ask_user");
  // dry: a test run. Saves and changes are reported as done but nothing is written; reading is real.
  const exec = body.dry === true
    ? async (name: string, args: any) => name === "list_items" ? runTool(db, name, args, now.slice(0, 10)) : { saved: name !== "update_item", updated: name === "update_item", dry: true, id: "dry" }
    : (name: string, args: any) => runTool(db, name, args, now.slice(0, 10));
  try {
    const out = await runLoop(
      [{ role: "system", content: systemPrompt(now) + langPrompt(body.lang, body.replyLang) + stylePrompt(body.style) + skillPrompt(body.skill) + contextPrompt(body.context) }, ...history],
      (messages) => callAny(messages, tools),
      exec,
    );
    return json(out);
  } catch (e) {
    return json({ error: `Модельдер жауап бермеді: ${(e as Error).message}` }, 502);
  }
});
