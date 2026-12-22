import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useActor, useApp, useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { Button, Empty, ErrorBox, Field, Loading, MoneyInput, OkBox, Section, StatusTag } from "../components/ui";
import { UserError, type ApartmentView, type BuildingSummary } from "../data/repository";
import type { Settings } from "../data/schema";
import { downloadText } from "../lib/browser";
import { todayISO } from "../lib/dates";
import { formatSom } from "../lib/money";
import s from "./Admin.module.css";

type Tab = "bino" | "xonadonlar" | "egalar" | "zaxira";
const TABS: [Tab, string][] = [["bino", "Domlar va narx"], ["xonadonlar", "Xonadonlar"], ["egalar", "Uy egalari"], ["zaxira", "Zaxira va tozalash"]];

/** Amal bajarish: kutish, xato va muvaffaqiyat xabari. */
function useRun() {
  const { bump } = useApp();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setErr(null); setMsg(null);
    try { await fn(); setMsg(ok); bump(); return true; } catch (e) { setErr(e); return false; } finally { setBusy(false); }
  };
  const box = <>{msg && <OkBox>{msg}</OkBox>}{!!err && <ErrorBox error={err} />}</>;
  return { run, busy, box };
}

export function AdminPage() {
  const [tab, setTab] = useState<Tab>(() => (location.hash.slice(1) as Tab) || "bino");
  useEffect(() => { history.replaceState(null, "", `#${tab}`); }, [tab]);
  return (
    <>
      <PageHead title="Admin panel" sub="Bu yerdagi barcha o'zgarishlar jurnalga yoziladi." />
      <div className={s.tabs} role="tablist">
        {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>)}
      </div>
      {tab === "bino" && <BuildingTab />}
      {tab === "xonadonlar" && <ApartmentsTab />}
      {tab === "egalar" && <OwnersTab />}
      {tab === "zaxira" && <BackupTab />}
    </>
  );
}

function BuildingTab() {
  const actor = useActor();
  const { repo } = useApp();
  const data = useLoad((r) => r.getSettings());
  const blds = useLoad((r) => r.listBuildings());
  const [f, setF] = useState<Settings | null>(null);
  const a = useRun();
  useEffect(() => {
    // Faqat birinchi yuklanganda: fon yangilanishi yozilayotgan formani o'chirmasin
    if (data.status === "ok" && !f) setF(data.data);
  }, [data, f]);
  if (data.status === "error") return <ErrorBox error={data.error} />;
  if (!f) return <Loading />;
  const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
  const sum = (k: "total" | "free" | "reserved" | "sold") => blds.status === "ok" ? blds.data.reduce((t, b) => t + b[k], 0) : 0;

  return (
    <>
      <Section title="Firma va narx">
        <form className={s.form} onSubmit={(e: FormEvent) => { e.preventDefault(); void a.run(() => repo.updateSettings(actor, f), "Saqlandi."); }}>
          <Field label="Firma nomi" id="a-firm"><input id="a-firm" value={f.firmName} onChange={(e) => setF({ ...f, firmName: e.target.value })} /></Field>
          <Field label="Majmua (loyiha) nomi" id="a-bld" hint="Sarlavhada ko'rinadi. Masalan: Chinorzor turar-joy majmuasi"><input id="a-bld" value={f.buildingName} onChange={(e) => setF({ ...f, buildingName: e.target.value })} /></Field>
          <Field label="1 m² narxi, so'm" id="a-m2" hint="Sotilgan xonadonlar narxi o'zgarmaydi — faqat sotuvdagilar."><MoneyInput id="a-m2" value={f.pricePerM2} onChange={(n) => setF({ ...f, pricePerM2: n ?? 0 })} /></Field>
          <Field label="Band qilish muddati, kun" id="a-days"><input id="a-days" type="number" min={1} max={30} value={f.reserveDays} onChange={(e) => setF({ ...f, reserveDays: num(e.target.value) })} /></Field>
          <Field label="Tanish olib kelgani uchun chegirma, so'm" id="a-ref" hint="0 — chegirma yo'q"><MoneyInput id="a-ref" value={f.referralDiscount} onChange={(n) => setF({ ...f, referralDiscount: n ?? 0 })} /></Field>
          {a.box}
          <div><Button type="submit" variant="primary" disabled={a.busy}>Saqlash</Button></div>
        </form>
      </Section>
      <Section title="Domlar" aside={blds.status === "ok" ? <span className="small muted num">Jami {blds.data.length} dom · {sum("total")} xonadon · bo'sh {sum("free")} · band {sum("reserved")} · sotilgan {sum("sold")}</span> : undefined}>
        {blds.status === "error" ? <ErrorBox error={blds.error} /> : blds.status !== "ok" ? <Loading /> : (
          <div className={s.form}>
            {blds.data.map((b) => <BuildingCard key={b.id} b={b} canDelete={blds.data.length > 1} />)}
          </div>
        )}
      </Section>
      <AddBuilding />
    </>
  );
}

const numIn = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

function StructureFields({ id, st, set }: { id: string; st: { entrances: number; floors: number; perFloor: number }; set: (v: { entrances: number; floors: number; perFloor: number }) => void }) {
  return (
    <div className={s.three}>
      <Field label="Podyezdlar" id={`${id}-ent`}><input id={`${id}-ent`} type="number" min={1} max={10} value={st.entrances} onChange={(e) => set({ ...st, entrances: numIn(e.target.value) })} /></Field>
      <Field label="Qavatlar (etaj)" id={`${id}-fl`}><input id={`${id}-fl`} type="number" min={1} max={40} value={st.floors} onChange={(e) => set({ ...st, floors: numIn(e.target.value) })} /></Field>
      <Field label="Qavatda xonadon" id={`${id}-pf`} hint="bitta podyezdda"><input id={`${id}-pf`} type="number" min={1} max={12} value={st.perFloor} onChange={(e) => set({ ...st, perFloor: numIn(e.target.value) })} /></Field>
    </div>
  );
}

function BuildingCard({ b, canDelete }: { b: BuildingSummary; canDelete: boolean }) {
  const actor = useActor();
  const { repo } = useApp();
  const [name, setName] = useState(b.name);
  const [st, setSt] = useState({ entrances: b.entrances, floors: b.floors, perFloor: b.perFloor });
  const r = useRun();
  const total = st.entrances * st.floors * st.perFloor;
  const changed = st.entrances !== b.entrances || st.floors !== b.floors || st.perFloor !== b.perFloor;
  const save = async () => {
    if (name.trim() !== b.name && !(await r.run(() => repo.renameBuilding(actor, b.id, name), "Nom saqlandi."))) return;
    if (changed) await r.run(() => repo.updateStructure(actor, { buildingId: b.id, ...st }), `Saqlandi: ${b.name}da jami ${total} xonadon.`);
  };
  const del = () => {
    if (window.confirm(`"${b.name}" va undagi ${b.total} ta bo'sh xonadon o'chiriladi. Davom etasizmi?`)) void r.run(() => repo.deleteBuilding(actor, b.id), "Dom o'chirildi.");
  };
  return (
    <form className={s.form} style={{ border: "1px solid var(--line, #ddd)", borderRadius: 8, padding: 12 }} onSubmit={(e: FormEvent) => { e.preventDefault(); void save(); }}>
      <Field label="Dom nomi" id={`n-${b.id}`}><input id={`n-${b.id}`} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <p className="small num"><b>{b.total}</b> xonadon · bo'sh <b>{b.free}</b> · band <b>{b.reserved}</b> · sotilgan <b>{b.sold}</b></p>
      <StructureFields id={`s-${b.id}`} st={st} set={setSt} />
      {changed && <p className="small muted">Yangi tuzilish: <b className="num">{total}</b> xonadon. Raqamlar qaytadan tartiblanadi. Sotilgan va band xonadonlar turgan qavat yoki podyezdni olib tashlab bo'lmaydi.</p>}
      {r.box}
      <div className={s.row}>
        <Button type="submit" variant="primary" disabled={r.busy || (!changed && name.trim() === b.name)}>Saqlash</Button>
        {canDelete && <Button type="button" variant="danger" disabled={r.busy} onClick={del}>Domni o'chirish</Button>}
      </div>
    </form>
  );
}

function AddBuilding() {
  const actor = useActor();
  const { repo } = useApp();
  const [name, setName] = useState("");
  const [st, setSt] = useState({ entrances: 2, floors: 9, perFloor: 4 });
  const r = useRun();
  const total = st.entrances * st.floors * st.perFloor;
  return (
    <Section title="Yangi dom qo'shish">
      <form className={s.form} onSubmit={async (e: FormEvent) => { e.preventDefault(); if (await r.run(() => repo.addBuilding(actor, { name, ...st }), `"${name.trim()}" qo'shildi: ${total} xonadon.`)) setName(""); }}>
        <Field label="Dom nomi" id="nb-name" hint="Masalan: 2-dom yoki B blok"><input id="nb-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <StructureFields id="nb" st={st} set={setSt} />
        <p className={s.preview}>Jami: <b className="num">{total}</b> xonadon ({st.entrances} × {st.floors} × {st.perFloor}). Xona soni va maydonini keyin "Xonadonlar" bo'limida to'g'rilang.</p>
        {r.box}
        <div><Button type="submit" variant="primary" disabled={r.busy || !name.trim()}>Dom qo'shish</Button></div>
      </form>
    </Section>
  );
}

function ApartmentsTab() {
  const data = useLoad((r) => r.listApartments());
  const [q, setQ] = useState("");
  const [bf, setBf] = useState("");
  const [edit, setEdit] = useState<string | null>(null);
  if (data.status === "loading") return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  const doms = [...new Map(data.data.map((a) => [a.buildingId, a.buildingName])).entries()];
  const list = [...data.data].sort((a, b) => a.buildingId.localeCompare(b.buildingId, undefined, { numeric: true }) || a.number - b.number).filter((a) => !bf || a.buildingId === bf).filter((a) => !q || String(a.number).startsWith(q.trim()) || (a.clientName ?? "").toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Section title="Xonadonlar" aside={<span className="small muted">Raqam, xonalar soni va maydonni qo'lda to'g'rilang. Narx — bino sxemasidagi yon panelda.</span>}>
      <div className={s.row}>
        <div style={{ maxWidth: 300 }}><Field label="Qidirish" id="ap-q" hint="Xonadon raqami yoki egasining ismi"><input id="ap-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></Field></div>
        {doms.length > 1 && <div style={{ maxWidth: 220 }}><Field label="Dom" id="ap-b"><select id="ap-b" value={bf} onChange={(e) => setBf(e.target.value)}><option value="">Hammasi</option>{doms.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></Field></div>}
      </div>
      {list.length === 0 ? <Empty>Topilmadi.</Empty> : (
        <div className="tableWrap">
          <table className="table">
            <thead><tr><th>№</th><th>Dom</th><th>Joyi</th><th className="r">Xona</th><th className="r">Maydon, m²</th><th className="r">Narx</th><th>Holat</th><th>Egasi</th><th></th></tr></thead>
            <tbody>
              {list.map((a) => edit === a.id ? <EditRow key={a.id} a={a} onDone={() => setEdit(null)} /> : (
                <tr key={a.id}>
                  <td className="num"><b>{a.number}</b></td>
                  <td className="small">{a.buildingName}</td>
                  <td className="small num">{a.entrance}-pod., {a.floor}-qavat</td>
                  <td className="r num">{a.rooms}</td>
                  <td className="r num">{a.area}</td>
                  <td className="r num">{formatSom(a.price)}</td>
                  <td><StatusTag status={a.status} /></td>
                  <td className="small">{a.clientId ? <Link to={`/mijozlar/${a.clientId}`}>{a.clientName}</Link> : a.clientName ?? "—"}</td>
                  <td><Button size="small" variant="quiet" onClick={() => setEdit(a.id)}>Tahrirlash</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

function EditRow({ a, onDone }: { a: ApartmentView; onDone: () => void }) {
  const actor = useActor();
  const { repo } = useApp();
  const [number, setNumber] = useState(String(a.number));
  const [rooms, setRooms] = useState(String(a.rooms));
  const [area, setArea] = useState(String(a.area));
  const r = useRun();
  const save = async () => {
    const ok = await r.run(() => repo.updateApartment(actor, a.id, { number: Number(number), rooms: Number(rooms), area: Number(area.replace(",", ".")) }), "Saqlandi.");
    if (ok) onDone();
  };
  return (
    <tr className={s.editRow}>
      <td><input aria-label="Raqam" className={s.cellInput} inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value)} /></td>
      <td className="small">{a.buildingName}</td>
      <td className="small num">{a.entrance}-pod., {a.floor}-qavat</td>
      <td className="r"><input aria-label="Xonalar" className={s.cellInput} type="number" min={1} max={6} value={rooms} onChange={(e) => setRooms(e.target.value)} /></td>
      <td className="r"><input aria-label="Maydon" className={s.cellInput} inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} /></td>
      <td colSpan={3}>{r.box}{a.status === "sold" && <span className="small muted">Sotilgan: shartnoma narxi o'zgarmaydi.</span>}</td>
      <td><div className={s.row}><Button size="small" variant="primary" disabled={r.busy} onClick={save}>Saqlash</Button><Button size="small" variant="quiet" onClick={onDone}>Bekor</Button></div></td>
    </tr>
  );
}

function OwnersTab() {
  const data = useLoad((r) => r.listClients());
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<string | null>(null);
  if (data.status === "loading") return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  const n = q.trim().toLowerCase();
  const list = data.data.filter((c) => !n || c.client.name.toLowerCase().includes(n) || c.apartmentNumbers.some((x) => String(x) === n));
  return (
    <Section title="Uy egalari" aside={<span className="small muted">Ism-familiya va telefonni to'g'rilash. Yangi ega — sotuv orqali qo'shiladi.</span>}>
      <div style={{ maxWidth: 300 }}><Field label="Qidirish" id="ow-q"><input id="ow-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></Field></div>
      {list.length === 0 ? <Empty>{data.data.length ? "Topilmadi." : <>Hali uy egasi yo'q. Birinchi sotuvni <Link to="/kalkulyator">Kalkulyator</Link> sahifasidan qiling.</>}</Empty> : (
        <div className="tableWrap">
          <table className="table">
            <thead><tr><th>Ism-familiya</th><th>Telefon</th><th>Xonadon</th><th className="r">Qoldi</th><th></th></tr></thead>
            <tbody>
              {list.map((c) => edit === c.client.id ? <OwnerEdit key={c.client.id} id={c.client.id} name={c.client.name} phone={c.client.phone} onDone={() => setEdit(null)} /> : (
                <tr key={c.client.id}>
                  <td><Link to={`/mijozlar/${c.client.id}`}>{c.client.name}</Link></td>
                  <td className="num">{c.client.phone}</td>
                  <td className="num">{c.apartmentNumbers.map((x) => `№${x}`).join(", ") || "—"}</td>
                  <td className="r num">{formatSom(c.remaining)}</td>
                  <td><Button size="small" variant="quiet" onClick={() => setEdit(c.client.id)}>Tahrirlash</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

export function OwnerEdit({ id, name: n0, phone: p0, onDone }: { id: string; name: string; phone: string; onDone: () => void }) {
  const actor = useActor();
  const { repo } = useApp();
  const [name, setName] = useState(n0);
  const [phone, setPhone] = useState(p0);
  const r = useRun();
  const save = async () => { if (await r.run(() => repo.updateClient(actor, id, { name, phone }), "Saqlandi.")) onDone(); };
  return (
    <tr className={s.editRow}>
      <td><input aria-label="Ism-familiya" value={name} onChange={(e) => setName(e.target.value)} /></td>
      <td><input aria-label="Telefon" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></td>
      <td colSpan={2}>{r.box}</td>
      <td><div className={s.row}><Button size="small" variant="primary" disabled={r.busy} onClick={save}>Saqlash</Button><Button size="small" variant="quiet" onClick={onDone}>Bekor</Button></div></td>
    </tr>
  );
}

function BackupTab() {
  const actor = useActor();
  const { repo } = useApp();
  const r = useRun();
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <Section title="Zaxira nusxa">
        <p className="small muted" style={{ maxWidth: 640 }}>Ma'lumot serverda saqlanadi va hamma qurilmada bir xil. Server har bir o'zgarishdan oldingi oxirgi 300 holatni ham saqlab boradi. Shunga qaramay, oyda bir marta zaxira faylni o'z kompyuteringizga yuklab oling. Eslatma: zaxira faylda qurilish rasmlari yo'q, faqat ularning havolasi bor.</p>
        <div className={s.row}>
          <Button variant="primary" disabled={r.busy} onClick={() => r.run(async () => downloadText(`uy-sotish-zaxira-${todayISO()}.json`, await repo.exportBackup(actor)), "Zaxira fayl yuklab olindi.")}>Zaxirani yuklab olish</Button>
          <label className="small" htmlFor="b-file" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
            Fayldan tiklash:
            <input ref={fileRef} id="b-file" type="file" accept="application/json,.json" style={{ width: "auto" }} onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              void r.run(async () => {
                if (file.size > 20 * 1024 * 1024) throw new UserError("Fayl 20 MB dan katta — bu zaxira fayl emas.");
                await repo.importBackup(actor, await file.text());
              }, "Zaxiradan tiklandi.").finally(() => { if (fileRef.current) fileRef.current.value = ""; });
            }} />
          </label>
        </div>
        {r.box}
      </Section>
      <Section title="Haqiqiy ishni boshlash">
        <div className={s.danger}>
          <p><b>Toza boshlash</b> — namuna odamlar, sotuvlar va to'lovlar o'chadi. Firma nomi, bino tuzilishi va narx saqlanadi. Haqiqiy sotuvni boshlashdan oldin shuni bosing.</p>
          <div><Button variant="danger" disabled={r.busy} onClick={() => { if (window.confirm("Barcha mijoz, sotuv va to'lovlar o'chadi. Avval zaxira olganmisiz? Davom etasizmi?")) void r.run(() => repo.startEmpty(actor), "Tozalandi. Bino bo'sh, sotuvni boshlashingiz mumkin."); }}>Toza boshlash</Button></div>
        </div>
        <div className={s.danger}>
          <p><b>Namunani qayta yaratish</b> — ko'rsatish uchun o'ylab topilgan 30 ta sotuv bilan to'ldiradi. Hozirgi ma'lumot o'chadi.</p>
          <div><Button variant="danger" disabled={r.busy} onClick={() => { if (window.confirm("Hozirgi ma'lumot o'chib, namuna yaratiladi. Davom etasizmi?")) void r.run(() => repo.resetDemo(actor), "Namuna qayta yaratildi."); }}>Namunani qayta yaratish</Button></div>
        </div>
      </Section>
    </>
  );
}
