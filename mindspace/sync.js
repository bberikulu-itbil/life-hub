"use strict";
/* Бұлтқа синхрондау (Jospar-дағы тәсілмен бірдей): өзгеріс кезекке (S.pending) түседі; алдымен жіберу, сосын серверді оқып біріктіру.
   Соңғы жіберілген өзгеріс жеңеді (жалғыз қолданушы). Кіру — Hub-пен ортақ сессия. */
const SB_URL = "https://lcmnkcpkbkrktediyvpo.supabase.co", SB_KEY = "sb_publishable_Z0BZxemzhkUPo_lfgxMAbA_9TkVXL2q";
const Sync = { sb: null, busy: false, state: "local", error: "", timer: 0 }; // state: local | ok | wait | err
try { Sync.sb = supabase.createClient(SB_URL, SB_KEY); } catch { /* кітапхана жүктелмеді — тек жергілікті режим */ }

Sync.schedule = () => { clearTimeout(Sync.timer); Sync.timer = setTimeout(Sync.now, 1000); };

async function pullRows() {
  const rows = [];
  for (let a = 0; ; a += 1000) { // PostgREST бір жауапта 1000 жолдан аспайды
    const { data, error } = await Sync.sb.from("items").select("id, app, data, created_at").eq("app", MS.APP).order("created_at", { ascending: false }).order("id").range(a, a + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

Sync.now = async () => {
  if (Sync.busy || !Sync.sb || !navigator.onLine) return;
  Sync.busy = true;
  try {
    const { data: { session } } = await Sync.sb.auth.getSession();
    if (!session) { Sync.state = "local"; return; }
    if (!S.synced) { // алғашқы рет: жергілікті жазбалар серверге қосылады (бар жазбалар өшпейді)
      const have = new Set((await pullRows()).map((r) => r.id));
      for (const n of S.notes) if (!have.has(n.id)) queue(n.id, "put");
      S.synced = true; persist();
    }
    for (const p of [...S.pending]) {
      const n = S.notes.find((x) => x.id === p.id);
      if (p.op === "del" || n) {
        const { error } = p.op === "del" ? await Sync.sb.from("items").delete().eq("id", p.id) : await Sync.sb.from("items").upsert(MS.toRow(n));
        if (error) throw error;
      }
      S.pending = S.pending.filter((x) => x.n !== p.n); // жіберу кезінде жаңарса, жаңа өзгеріс (басқа n) кезекте қалады
      persist();
    }
    const rows = await pullRows();
    S.notes = MS.mergePull(S, rows);
    Sync.state = S.pending.length ? "wait" : "ok"; Sync.error = "";
    persist();
  } catch (e) {
    Sync.state = "err"; Sync.error = e?.message || String(e);
  } finally {
    Sync.busy = false;
    render();
    if (S.pending.length && Sync.state === "wait") Sync.schedule();
  }
};

Sync.start = () => {
  Sync.now();
  addEventListener("online", Sync.now);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) Sync.now(); });
  Sync.sb?.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") setTimeout(Sync.now, 0); });
};
