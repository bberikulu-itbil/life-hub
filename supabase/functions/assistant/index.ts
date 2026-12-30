import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import {
  APPS, PROVIDERS, buildChain, callCompat, callOpenRouter, cleanHistory, contextPrompt, skillPrompt, approvedCalls, langPrompt, stylePrompt, decryptKey, encryptKey, freeToolModels, listModels,
  extractHtml, siteMessages, nextQuestionMessages, appsOffFrom, parseNext, MAX_QUESTIONS, type TraceStep, parseRoute, parseTranslation, pickModel, providerOrder, routeMessages, runLoop, runTool, systemPrompt, templateMessages, toolsFor,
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

const SCHEDULER_TZ = "Asia/Qyzylorda";
function localParts(now: Date) {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-US", { timeZone: SCHEDULER_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(now)) if (p.type !== "literal") out[p.type] = p.value;
  return out;
}
function scheduledSlot(agent: any, now = new Date()): number | null {
  const when = String(agent?.when ?? ""), time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(agent?.time ?? "")) ? String(agent.time) : "08:00";
  if (!["daily", "weekdays", "monday"].includes(when)) return null;
  for (let ago = 0; ago <= 7; ago++) {
    const d = new Date(now.getTime() - ago * 86_400_000), p = localParts(d);
    const dayOk = when === "daily" || (when === "weekdays" ? !["Sat", "Sun"].includes(p.weekday) : p.weekday === "Mon");
    if (!dayOk) continue;
    const slot = Date.parse(`${p.year}-${p.month}-${p.day}T${time}:00+05:00`);
    if (slot <= now.getTime()) return slot;
  }
  return null;
}
const scheduledNow = (now = new Date()) => {
  const p = localParts(now);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} (${SCHEDULER_TZ})`;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const schedulerSecret = Deno.env.get("HUB_SCHEDULER_SECRET") ?? "";
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const scheduler = !!schedulerSecret && !!serviceRole && req.headers.get("x-hub-scheduler-secret") === schedulerSecret;
  // Browser calls use the caller's JWT. The Cron call uses the service role only after the private scheduler secret is checked.
  const publishable = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}").default ?? Deno.env.get("SUPABASE_ANON_KEY");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, scheduler ? serviceRole : publishable, {
    global: { headers: scheduler ? { Authorization: `Bearer ${serviceRole}`, apikey: serviceRole } : { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  // Every account may use the hub; RLS keeps each one to its own rows. Only the owner (the first account)
  // may fall back to the project's own keys (Supabase secrets); everyone else brings their own in Settings.
  let isOwner = false;
  if (!scheduler) {
    const { data: auth } = await db.auth.getUser();
    if (!auth?.user) return json({ error: "Алдымен аккаунтқа кір." }, 401);
    isOwner = (await db.rpc("is_hub_owner")).data === true;
  }

  // Keys: the ones added on the settings page (encrypted, in hub_key items) win over Supabase secrets.
  const secret = Deno.env.get("HUB_SECRET") ?? "";
  let saved: Record<string, { id: string; data: any }> = {}, groq = "", orKey = "";
  async function keyOf(id: string): Promise<string> {
    const row = saved[id];
    if (row && secret) { try { return await decryptKey(secret, row.data.enc); } catch { /* a changed HUB_SECRET: fall back to env */ } }
    const env = PROVIDERS[id]?.env;
    return env && isOwner ? Deno.env.get(env) ?? "" : "";
  }
  // The scheduler (service role) sees every account's rows, so it loads one account's keys at a time.
  async function loadKeys(userId = "") {
    let q = db.from("items").select("id, data").eq("app", "hub_key");
    if (userId) q = q.eq("user_id", userId);
    const { data: keyRows } = await q;
    saved = Object.fromEntries((keyRows ?? []).map((r: any) => [r.data?.provider, r]));
    groq = await keyOf("groq"); orKey = await keyOf("openrouter");
  }
  if (!scheduler) await loadKeys();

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
  // A site artifact: its brief becomes a full page in a second model call, before it is saved or proposed.
  // When that fails, a brief that is not HTML is kept as a document rather than shown as a broken page.
  async function buildSite(args: any, history: any[], trace: TraceStep[] = []) {
    if (!["site", "design"].includes(args?.kind) || typeof args.content !== "string") return;
    const t0 = Date.now();
    try {
      const r = await callAny(siteMessages(args.content, String(args.name ?? ""), history, args.kind), []);
      const html = extractHtml(r.message?.content);
      trace.push({ k: "build", kind: args.kind, model: r.model, ok: html.length > 0, size: html.length, ms: Date.now() - t0 });
      if (html.length > (args.kind === "design" ? 2000 : 800)) { args.content = html; return; }
    } catch { /* falls through */ }
    if (!extractHtml(args.content)) args.kind = "doc";
  }
  const withSites = (history: any[], exec: (name: string, args: any) => Promise<any>, trace: TraceStep[] = []) =>
    async (name: string, args: any) => { if (name === "create_artifact") await buildSite(args, history, trace); return exec(name, args); };
  // The page itself stays in the Artifacts library; the chat keeps only its name and id.
  const slimActions = (actions: any[]) => actions.map((a) => a.tool === "create_artifact" && a.ok && a.id ? { ...a, args: { kind: a.args?.kind, name: a.args?.name } } : a);

  if (body.action === "scheduled_agents") {
    if (!scheduler) return json({ error: "Scheduler рұқсаты жоқ." }, 403);
    const nowDate = new Date(), nowMs = nowDate.getTime(), today = localParts(nowDate);
    const { data: allAgents, error: agentError } = await db.from("items").select("id, user_id, data").eq("app", "hub_agent");
    if (agentError) return json({ error: agentError.message }, 500);
    const hubOwner = (await db.rpc("hub_owner_id")).data;
    const ran: any[] = [];
    // One account at a time: its own keys, its own rows; tools read and write only its rows.
    for (const ownerId of [...new Set((allAgents ?? []).map((r: any) => r.user_id).filter(Boolean))] as string[]) {
    const agentRows = (allAgents ?? []).filter((r: any) => r.user_id === ownerId);
    isOwner = ownerId === hubOwner;
    await loadKeys(ownerId);
    const { data: rows } = await db.from("items").select("id, app, data, done, created_at").eq("user_id", ownerId).in("app", ["hub_agent", "hub_pref", "hub_chat", "hub_project", "hub_table", "hub_note", "hub_memory", "hub_skill", "jo_task", "money", "lang", "books", "health", "ideas"]).limit(2000);
    const all = rows ?? [], byApp = (app: string) => all.filter((r: any) => r.app === app), projects = byApp("hub_project");
    const off = appsOffFrom(byApp("hub_pref")[0]?.data);
    const tools = toolsFor(off).filter((t) => t.function.name !== "ask_user");
    const projectContext = (id: string) => {
      const p = all.find((r: any) => r.app === "hub_project" && r.id === id);
      if (!p) return "";
      const tables = all.filter((r: any) => r.app === "hub_table" && r.data?.project === id).map((r: any) => `Table «${r.data?.name ?? ""}": ${JSON.stringify({ cols: r.data?.cols, rows: r.data?.rows }).slice(0, 5000)}`);
      const notes = all.filter((r: any) => r.app === "hub_note" && r.data?.project === id).map((r: any) => `Note «${r.data?.name ?? ""}": ${String(r.data?.md ?? "").slice(0, 4000)}`);
      return [`Project «${p.data?.name ?? ""}": ${String(p.data?.desc ?? "").slice(0, 1000)}`, ...tables, ...notes].join("\n");
    };
    const contextFor = (scope: unknown) => (Array.isArray(scope) ? scope : []).flatMap((key: unknown) => {
      const k = String(key);
      if (k === "projects") return projects.map((p: any) => projectContext(p.id));
      if (k.startsWith("project:")) return [projectContext(k.slice(8))];
      if (k.startsWith("space:")) return off.includes(k.slice(6)) ? [] : [`Space «${k.slice(6)}»: saved records can be read with list_items.`];
      return [];
    }).filter(Boolean).join("\n\n").slice(0, 16000);
    const shared = byApp("hub_memory").find((r: any) => r.data?.space === "all" && r.data.text)?.data.text;
    const memory = shared ? `Shared memory about the user and their projects:\n${String(shared).slice(0, 4000)}\n\n` : "";
    const skillRows = byApp("hub_skill");
    const saveTools = new Set([...Object.values(APPS).map((a) => a.tool), "create_artifact"]);
    for (const row of agentRows) {
      const a = row.data ?? {}, slot = scheduledSlot(a, nowDate), last = Number(a.last) || 0;
      if (a.on === false || !slot || slot > nowMs || nowMs - slot > 8 * 86_400_000 || last >= slot) continue;
      const chats = all.filter((r: any) => r.app === "hub_chat" && r.data?.agent === row.id);
      let chat = chats[0];
      if (!chat) {
        const made = await db.from("items").insert({ user_id: ownerId, app: "hub_chat", data: { agent: row.id, name: a.name || "Агент", msgs: [] } }).select("id, app, data, created_at").single();
        if (made.error) { ran.push({ id: row.id, error: made.error.message }); continue; }
        chat = made.data;
      }
      // Claim the slot before the model call; a later Cron tick cannot run it twice.
      a.last = nowMs;
      await db.from("items").update({ data: a }).eq("id", row.id);
      const userMessage = { role: "user", content: "Кесте бойынша іске қосылды. Тапсырмаңды орында.", agent: row.id, run: "schedule", at: nowMs };
      const msgs = Array.isArray(chat.data?.msgs) ? chat.data.msgs.slice(-30) : [];
      msgs.push(userMessage);
      const skillText = [a.md, ...(Array.isArray(a.skills) ? a.skills : []).map((cmd: string) => skillRows.find((s: any) => s.data?.cmd === cmd)?.data).filter(Boolean).map((s: any) => `Дағды «${s.name}» (/${s.cmd}):\n${s.md}`)].filter(Boolean).join("\n\n");
      const dry = a.approve !== false;
      const exec = dry
        ? async (name: string, args: any) => name === "list_items" ? runTool(db, name, args, `${today.year}-${today.month}-${today.day}`, ownerId, off) : { saved: name !== "update_item", updated: name === "update_item", dry: true, id: "dry" }
        : (name: string, args: any) => runTool(db, name, args, `${today.year}-${today.month}-${today.day}`, ownerId, off);
      let answer: any;
      try {
        answer = await runLoop([{ role: "system", content: systemPrompt(scheduledNow(nowDate)) + skillPrompt({ name: a.name, md: skillText }) + contextPrompt(memory + contextFor(a.scope)) }, ...cleanHistory(msgs)], (messages) => callAny(messages, tools), withSites(cleanHistory(msgs), exec));
      } catch (e) { answer = { error: `Модельдер жауап бермеді: ${(e as Error).message}`, content: "" , actions: [] }; }
      answer.agent = row.id;
      if (dry && !answer.error) {
        const saves = (answer.actions || []).filter((x: any) => saveTools.has(x.tool) && x.ok);
        if (saves.length) { answer.pending = saves.map(({ tool, args }: any) => ({ tool, args })); answer.actions = answer.actions.filter((x: any) => !saves.includes(x)); if (!answer.content || answer.content === "Сақталды.") answer.content = `${saves.length} жазба дайын, сақтауға рұқсатыңды күтеді.`; }
      }
      answer.at = nowMs;
      chat.data = { ...chat.data, msgs: [...msgs, answer], unseen: true };
      await db.from("items").update({ data: chat.data }).eq("id", chat.id);
      ran.push({ id: row.id, name: a.name, pending: !!answer.pending, error: answer.error || null });
    }
    }
    return json({ ran, now: scheduledNow(nowDate) });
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
      const p = PROVIDERS[id], row = saved[id], env = p.env && isOwner ? !!Deno.env.get(p.env) : false;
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
  // The next clarifying question, rebuilt from the answers so far; {done: true} when enough is known.
  if (body.action === "ask_next") {
    if ((Array.isArray(body.answers) ? body.answers.length : 0) >= MAX_QUESTIONS) return json({ done: true });
    try {
      const r = await callAny(nextQuestionMessages(String(body.request ?? ""), body.plan, body.answers), []);
      const next = parseNext(r.message?.content);
      return next ? json({ ...next, model: r.model }) : json({ error: "Модель келесі сұрақты дұрыс құрмады." }, 502);
    } catch (e) { return json({ error: `Модельдер жауап бермеді: ${(e as Error).message}` }, 502); }
  }
  if (body.action === "apply") {
    const calls = approvedCalls(body.actions), today = String(body.now ?? "").slice(0, 10);
    if (!calls.length) return json({ error: "Сақтайтын жазба жоқ." }, 400);
    const out = [];
    for (const c of calls) {
      const r = await runTool(db, c.tool, c.args, today).catch((e) => ({ error: (e as Error).message }));
      out.push({ tool: c.tool, args: c.args, ok: !r.error, ...(r.error ? { error: String(r.error) } : {}), ...(r.id ? { id: String(r.id) } : {}) });
    }
    return json({ actions: slimActions(out) });
  }

  const history = cleanHistory(body.messages);
  const trace: TraceStep[] = [];
  if (history.at(-1)?.role !== "user") return json({ error: "Хабарлама бос." }, 400);

  const now = String(body.now ?? "").slice(0, 80), off = (Array.isArray(body.toolsOff) ? body.toolsOff : []).map(String), tools = toolsFor(off).filter((t) => body.clarify !== false || t.function.name !== "ask_user");
  // dry: a test run. Saves and changes are reported as done but nothing is written; reading is real.
  const exec = body.dry === true
    ? async (name: string, args: any) => name === "list_items" ? runTool(db, name, args, now.slice(0, 10), "", off) : { saved: name !== "update_item", updated: name === "update_item", dry: true, id: "dry" }
    : (name: string, args: any) => runTool(db, name, args, now.slice(0, 10), "", off);
  try {
    const out = await runLoop(
      [{ role: "system", content: systemPrompt(now) + langPrompt(body.lang, body.replyLang) + stylePrompt(body.style) + skillPrompt(body.skill) + contextPrompt(body.context) }, ...history],
      (messages) => callAny(messages, tools),
      withSites(history, exec, trace),
      6,
      trace,
    );
    return json({ ...out, actions: slimActions(out.actions), trace });
  } catch (e) {
    return json({ error: `Модельдер жауап бермеді: ${(e as Error).message}` }, 502);
  }
});
