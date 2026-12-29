// Run: node --test test/hub-memory.test.mjs — every chat turn carries the shared memory, whatever its own context is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const pick = (re) => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };
const src = [/^const joinCtx = .*$/m, /^const memOf = .*$/m, /^const sharedMem = .*$/m, /^async function ask\(row[\s\S]*?^}/m].map(pick).join("\n");

async function sent(rows, context) {
  let body;
  const sb = { functions: { invoke: async (_n, o) => { body = o.body; return { data: { reply: "ok" } }; } } };
  const of = (app, pred) => rows.filter((r) => r.app === app && pred(r.data));
  const none = () => undefined;
  await new Function("sb", "of", "historyOf", "aiOpts", "appsOff", "localNow", "askOf", `${src}\nreturn ask;`)(sb, of, () => [], none, () => [], () => "", none)({}, context);
  return body.context;
}
const mem = (space, text) => ({ app: "hub_memory", data: { space, text } });

test("shared memory goes first with every request; space memory and an empty one do not leak in", async () => {
  assert.match(await sent([mem("all", "Мен мұғаліммін")], ""), /Мен мұғаліммін$/);
  assert.match(await sent([mem("all", "Мен мұғаліммін")], "Project: 7B"), /Мен мұғаліммін\n\nProject: 7B$/);
  assert.equal(await sent([mem("money", "бюджет"), mem("all", "")], "Project: 7B"), "Project: 7B");
  assert.equal(await sent([], ""), undefined);
});
