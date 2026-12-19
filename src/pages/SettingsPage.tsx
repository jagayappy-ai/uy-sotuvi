import { useEffect, useRef, useState, type FormEvent } from "react";
import { useActor, useApp, useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { Button, ErrorBox, Field, Loading, MoneyInput, OkBox, Section } from "../components/ui";
import type { Settings } from "../data/schema";
import { downloadText } from "../lib/browser";
import { todayISO } from "../lib/dates";

export function SettingsPage() {
  const actor = useActor();
  const { repo, bump } = useApp();
  const data = useLoad((r) => r.getSettings());
  const [f, setF] = useState<Settings | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (data.status === "ok") setF(data.data); }, [data]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setErr(null); setMsg(null);
    try { await fn(); setMsg(ok); bump(); } catch (e) { setErr(e); } finally { setBusy(false); }
  };

  if (data.status === "loading" || (data.status === "ok" && !f)) return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  const v = f!;
  const save = (e: FormEvent) => { e.preventDefault(); void run(() => repo.updateSettings(actor, v), "Saqlandi. Narx o'zgarishi jurnalga yozildi."); };

  return (
    <>
      <PageHead title="Sozlamalar" sub="Faqat direktor o'zgartiradi. Sotilgan xonadonlar narxi o'zgarmaydi." />
      {msg && <OkBox>{msg}</OkBox>}
      {!!err && <ErrorBox error={err} />}
      <Section title="Firma va narx">
        <form onSubmit={save} style={{ display: "grid", gap: 10, maxWidth: 520 }}>
          <Field label="Firma nomi" id="s-firm"><input id="s-firm" value={v.firmName} onChange={(e) => setF({ ...v, firmName: e.target.value })} /></Field>
          <Field label="Bino nomi" id="s-bld"><input id="s-bld" value={v.buildingName} onChange={(e) => setF({ ...v, buildingName: e.target.value })} /></Field>
          <Field label="Band muddati, kun" id="s-days"><input id="s-days" type="number" min={1} max={30} value={v.reserveDays} onChange={(e) => setF({ ...v, reserveDays: Number(e.target.value) })} /></Field>
          <Field label="1 m² narxi, so'm" id="s-m2"><MoneyInput id="s-m2" value={v.pricePerM2} onChange={(n) => setF({ ...v, pricePerM2: n ?? 0 })} /></Field>
          <Field label="Tanish olib kelgani uchun chegirma, so'm" id="s-ref"><MoneyInput id="s-ref" value={v.referralDiscount} onChange={(n) => setF({ ...v, referralDiscount: n ?? 0 })} /></Field>
          <div><Button type="submit" variant="primary" disabled={busy}>Saqlash</Button></div>
        </form>
      </Section>
      <Section title="Zaxira nusxa">
        <p className="small muted" style={{ maxWidth: 620 }}>Barcha ma'lumot hozir faqat shu brauzerda turadi. Vaqti-vaqti bilan zaxira faylni yuklab oling. Tiklashda fayl to'liq tekshiriladi; buzuq bo'lsa, eski ma'lumot o'zgarmaydi.</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Button disabled={busy} onClick={() => run(async () => downloadText(`zaxira-${todayISO()}.json`, await repo.exportBackup(actor)), "Zaxira fayl yuklab olindi.")}>Zaxirani yuklab olish</Button>
          <label className="small" htmlFor="s-file" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
            Fayldan tiklash:
            <input ref={fileRef} id="s-file" type="file" accept="application/json,.json" style={{ width: "auto" }} onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 20 * 1024 * 1024) { setErr(new Error("Fayl juda katta")); return; }
              void run(async () => repo.importBackup(actor, await file.text()), "Zaxiradan tiklandi.").finally(() => { if (fileRef.current) fileRef.current.value = ""; });
            }} />
          </label>
        </div>
      </Section>
      <Section title="Namuna ma'lumoti">
        <p className="small muted">Hamma kiritilgan narsa o'chadi va yangi namuna yaratiladi.</p>
        <div><Button variant="danger" disabled={busy} onClick={() => { if (window.confirm("Barcha ma'lumot o'chib, namuna qayta yaratiladi. Davom etasizmi?")) void run(() => repo.resetDemo(actor), "Namuna qayta tiklandi."); }}>Namunani qayta tiklash</Button></div>
      </Section>
    </>
  );
}
