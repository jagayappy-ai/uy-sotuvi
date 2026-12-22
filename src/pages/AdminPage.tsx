import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useActor, useApp, useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { Button, Empty, ErrorBox, Field, Loading, MoneyInput, OkBox, Section, StatusTag } from "../components/ui";
import { UserError, type ApartmentView } from "../data/repository";
import type { Settings } from "../data/schema";
import { downloadText } from "../lib/browser";
import { todayISO } from "../lib/dates";
import { formatSom } from "../lib/money";
import s from "./Admin.module.css";

type Tab = "bino" | "xonadonlar" | "egalar" | "zaxira";
const TABS: [Tab, string][] = [["bino", "Bino va narx"], ["xonadonlar", "Xonadonlar"], ["egalar", "Uy egalari"], ["zaxira", "Zaxira va tozalash"]];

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
  const [f, setF] = useState<Settings | null>(null);
  const [st, setSt] = useState({ entrances: 0, floors: 0, perFloor: 0 });
  const a = useRun();
  const b = useRun();
  useEffect(() => {
    // Faqat birinchi yuklanganda: fon yangilanishi yozilayotgan formani o'chirmasin
    if (data.status === "ok" && !f) { setF(data.data); setSt({ entrances: data.data.entrances, floors: data.data.floors, perFloor: data.data.perFloor }); }
  }, [data, f]);
  if (data.status === "error") return <ErrorBox error={data.error} />;
  if (!f) return <Loading />;
  const total = st.entrances * st.floors * st.perFloor;
  const saveStructure = async () => {
    if (await b.run(() => repo.updateStructure(actor, st), `Saqlandi: jami ${total} xonadon.`)) setF({ ...f, ...st });
  };
  const changed = data.status === "ok" && (st.entrances !== data.data.entrances || st.floors !== data.data.floors || st.perFloor !== data.data.perFloor);
  const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

  return (
    <>
      <Section title="Firma, bino nomi va narx">
        <form className={s.form} onSubmit={(e: FormEvent) => { e.preventDefault(); void a.run(() => repo.updateSettings(actor, f), "Saqlandi."); }}>
          <Field label="Firma nomi" id="a-firm"><input id="a-firm" value={f.firmName} onChange={(e) => setF({ ...f, firmName: e.target.value })} /></Field>
          <Field label="Bino (dom) nomi" id="a-bld" hint="Masalan: Chinorzor, 3-bino"><input id="a-bld" value={f.buildingName} onChange={(e) => setF({ ...f, buildingName: e.target.value })} /></Field>
          <Field label="1 m² narxi, so'm" id="a-m2" hint="Sotilgan xonadonlar narxi o'zgarmaydi — faqat sotuvdagilar."><MoneyInput id="a-m2" value={f.pricePerM2} onChange={(n) => setF({ ...f, pricePerM2: n ?? 0 })} /></Field>
          <Field label="Band qilish muddati, kun" id="a-days"><input id="a-days" type="number" min={1} max={30} value={f.reserveDays} onChange={(e) => setF({ ...f, reserveDays: num(e.target.value) })} /></Field>
          <Field label="Tanish olib kelgani uchun chegirma, so'm" id="a-ref" hint="0 — chegirma yo'q"><MoneyInput id="a-ref" value={f.referralDiscount} onChange={(n) => setF({ ...f, referralDiscount: n ?? 0 })} /></Field>
          {a.box}
          <div><Button type="submit" variant="primary" disabled={a.busy}>Saqlash</Button></div>
        </form>
      </Section>
      <Section title="Bino tuzilishi">
        <form className={s.form} onSubmit={(e: FormEvent) => { e.preventDefault(); void saveStructure(); }}>
          <div className={s.three}>
            <Field label="Podyezdlar" id="a-ent"><input id="a-ent" type="number" min={1} max={10} value={st.entrances} onChange={(e) => setSt({ ...st, entrances: num(e.target.value) })} /></Field>
            <Field label="Qavatlar (etaj)" id="a-fl"><input id="a-fl" type="number" min={1} max={40} value={st.floors} onChange={(e) => setSt({ ...st, floors: num(e.target.value) })} /></Field>
            <Field label="Qavatda xonadon" id="a-pf" hint="bitta podyezdda"><input id="a-pf" type="number" min={1} max={12} value={st.perFloor} onChange={(e) => setSt({ ...st, perFloor: num(e.target.value) })} /></Field>
          </div>
          <p className={s.preview}>Jami: <b className="num">{total}</b> xonadon ({st.entrances} × {st.floors} × {st.perFloor}).</p>
          {changed && <p className="small muted">Xonadon raqamlari qaytadan tartiblanadi (1-podyezd, 1-qavatdan boshlab). Sotilgan va band xonadonlar o'z joyida qoladi. Ular turgan qavat yoki podyezdni olib tashlab bo'lmaydi. Yangi xonadonlarning xona soni va maydonini "Xonadonlar" bo'limida to'g'rilang.</p>}
          {b.box}
          <div><Button type="submit" variant="primary" disabled={b.busy || !changed}>Tuzilishni saqlash</Button></div>
        </form>
      </Section>
    </>
  );
}

function ApartmentsTab() {
  const data = useLoad((r) => r.listApartments());
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<string | null>(null);
  if (data.status === "loading") return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  const list = [...data.data].sort((a, b) => a.number - b.number).filter((a) => !q || String(a.number).startsWith(q.trim()) || (a.clientName ?? "").toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Section title="Xonadonlar" aside={<span className="small muted">Raqam, xonalar soni va maydonni qo'lda to'g'rilang. Narx — bino sxemasidagi yon panelda.</span>}>
      <div style={{ maxWidth: 300 }}><Field label="Qidirish" id="ap-q" hint="Xonadon raqami yoki egasining ismi"><input id="ap-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></Field></div>
      {list.length === 0 ? <Empty>Topilmadi.</Empty> : (
        <div className="tableWrap">
          <table className="table">
            <thead><tr><th>№</th><th>Joyi</th><th className="r">Xona</th><th className="r">Maydon, m²</th><th className="r">Narx</th><th>Holat</th><th>Egasi</th><th></th></tr></thead>
            <tbody>
              {list.map((a) => edit === a.id ? <EditRow key={a.id} a={a} onDone={() => setEdit(null)} /> : (
                <tr key={a.id}>
                  <td className="num"><b>{a.number}</b></td>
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
