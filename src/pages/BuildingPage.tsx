import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { useActor, useApp, useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { PlanSvg } from "../components/PlanSvg";
import { Button, Empty, ErrorBox, Field, Loading, MoneyInput, OkBox, StatusTag, btnClass, statusText } from "../components/ui";
import type { ApartmentView } from "../data/repository";
import type { ApartmentStatus } from "../data/schema";
import { formatDate, formatDateTime } from "../lib/dates";
import { formatSom } from "../lib/money";
import s from "./BuildingPage.module.css";

interface Filter { rooms: string; floor: string; status: string; min: number | null; max: number | null }
const EMPTY: Filter = { rooms: "", floor: "", status: "", min: null, max: null };

function matches(a: ApartmentView, f: Filter) {
  return (!f.rooms || String(a.rooms) === f.rooms) && (!f.floor || String(a.floor) === f.floor) &&
    (!f.status || a.status === f.status) && (f.min === null || a.price >= f.min) && (f.max === null || a.price <= f.max);
}

export function BuildingPage() {
  const data = useLoad(async (r) => ({ all: await r.listApartments(), blds: await r.listBuildings() }));
  const [f, setF] = useState<Filter>(EMPTY);
  const [params, setParams] = useSearchParams();
  const selectedId = params.get("x");
  const domParam = params.get("d");
  const select = (id: string | null) => setParams(() => { const p = new URLSearchParams(); if (domParam) p.set("d", domParam); if (id) p.set("x", id); return p; }, { replace: true });
  const pickDom = (d: string) => { setF(EMPTY); setParams({ d }, { replace: true }); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && select(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (data.status === "loading") return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  const { all, blds } = data.data;
  const st = blds.find((b) => b.id === domParam) ?? blds[0]!;
  const list = all.filter((a) => a.buildingId === st.id);
  const floorsDesc = Array.from({ length: st.floors }, (_, i) => st.floors - i);
  const entrances = Array.from({ length: st.entrances }, (_, i) => i + 1);
  const roomOptions = [...new Set(list.map((a) => a.rooms))].sort((a, b) => a - b);
  const count = (st: ApartmentStatus) => list.filter((a) => a.status === st).length;
  const shown = list.filter((a) => matches(a, f)).length;
  const selected = list.find((a) => a.id === selectedId) ?? null;
  const filtered = f !== EMPTY;

  return (
    <>
      <PageHead
        title="Bino sxemasi"
        sub={`${st.name} · ${st.floors} qavat, ${st.entrances} podyezd · ${list.length} xonadon · sotilgan ${count("sold")} · band ${count("reserved")} · bo'sh ${count("free")}`}
      />
      {blds.length > 1 && (
        <div className={s.legend} role="tablist" aria-label="Domlar">
          {blds.map((b) => (
            <Button key={b.id} size="small" variant={b.id === st.id ? "primary" : "quiet"} aria-selected={b.id === st.id} role="tab" onClick={() => pickDom(b.id)}>
              {b.name} <span className="num">· bo'sh {b.free}/{b.total}</span>
            </Button>
          ))}
        </div>
      )}
      <div className={s.filters} role="search">
        <Field label="Xonalar" id="f-rooms">
          <select id="f-rooms" value={f.rooms} onChange={(e) => setF({ ...f, rooms: e.target.value })}>
            <option value="">Hammasi</option>
            {roomOptions.map((n) => <option key={n} value={n}>{n} xonali</option>)}
          </select>
        </Field>
        <Field label="Qavat" id="f-floor">
          <select id="f-floor" value={f.floor} onChange={(e) => setF({ ...f, floor: e.target.value })}>
            <option value="">Hammasi</option>
            {floorsDesc.map((n) => <option key={n} value={n}>{n}-qavat</option>)}
          </select>
        </Field>
        <Field label="Holati" id="f-st">
          <select id="f-st" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option value="">Hammasi</option>
            <option value="free">Bo'sh</option>
            <option value="reserved">Band</option>
            <option value="sold">Sotilgan</option>
          </select>
        </Field>
        <Field label="Narx, dan" id="f-min"><MoneyInput id="f-min" value={f.min} onChange={(min) => setF({ ...f, min })} /></Field>
        <Field label="Narx, gacha" id="f-max"><MoneyInput id="f-max" value={f.max} onChange={(max) => setF({ ...f, max })} /></Field>
      </div>
      <div className={s.legend}>
        <span><StatusTag status="free" /> sotuvda</span>
        <span><StatusTag status="reserved" /> vaqtincha band</span>
        <span><StatusTag status="sold" /> shartnoma tuzilgan</span>
        {filtered && <span>Filtrga mos: <b className="num">{shown}</b> ta <Button size="small" variant="quiet" onClick={() => setF(EMPTY)}>Tozalash</Button></span>}
      </div>
      {filtered && shown === 0 && <Empty>Bu filtrga mos xonadon yo'q. Narx oralig'ini kengaytirib ko'ring.</Empty>}
      <div className={s.wrap}>
        <div className={s.building}>
          {entrances.map((ent) => (
            <div key={ent} className={s.entrance}>
              <h2>{ent}-podyezd</h2>
              {floorsDesc.map((floor) => (
                <div key={floor} className={s.floor} style={{ gridTemplateColumns: `22px repeat(${st.perFloor}, minmax(68px, 1fr))` }}>
                  <span className={s.floorNo} aria-hidden="true">{floor}</span>
                  {list.filter((a) => a.entrance === ent && a.floor === floor).sort((a, b) => a.position - b.position).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className={[s.cell, s[a.status], !matches(a, f) && s.dim, a.id === selectedId && s.active].filter(Boolean).join(" ")}
                      onClick={() => select(a.id)}
                      aria-pressed={a.id === selectedId}
                      aria-label={`${a.number}-xonadon, ${floor}-qavat, ${a.rooms} xonali, ${a.area} m², ${statusText(a.status)}`}
                    >
                      <b>№ {a.number}</b>
                      <span className="meta">{a.rooms} xona · {a.area} m²</span>
                      <span className="st">{a.status === "free" ? "○ bo'sh" : a.status === "reserved" ? "◐ band" : "● sotilgan"}</span>
                    </button>
                  ))}
                </div>
              ))}
              <div className={s.ground} aria-hidden="true" />
            </div>
          ))}
        </div>
        {selected ? <ApartmentPanel key={selected.id} a={selected} onClose={() => select(null)} /> : (
          <aside className={`${s.panel} ${s.panelEmpty}`}><p className={s.placeholder}>Xonadonni tanlang — narxi, rejasi, tarixi va amallar shu yerda chiqadi.</p></aside>
        )}
      </div>
    </>
  );
}

function ApartmentPanel({ a, onClose }: { a: ApartmentView; onClose: () => void }) {
  const actor = useActor();
  const { repo, bump } = useApp();
  const settings = useLoad((r) => r.getSettings());
  const history = useLoad((r) => r.getApartmentHistory(a.id), [a.id]);
  const [mode, setMode] = useState<"none" | "reserve" | "price">("none");
  const [err, setErr] = useState<unknown>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+998 ");
  const [days, setDays] = useState<number | null>(null);
  const [price, setPrice] = useState<number | null>(a.customPrice ?? a.price);
  const reserveDays = days ?? (settings.status === "ok" ? settings.data.reserveDays : 3);

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true); setErr(null); setOk(null);
    try { await fn(); setOk(msg); setMode("none"); bump(); } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  const onReserve = (e: FormEvent) => {
    e.preventDefault();
    void run(() => repo.reserve(actor, { apartmentId: a.id, clientName: name, phone, days: reserveDays }), "Band qilindi.");
  };

  const lastLabel = useMemo(() => (a.reservation ? formatDateTime(a.reservation.expiresAt) : ""), [a.reservation]);

  return (
    <aside className={s.panel} aria-label={`${a.number}-xonadon`}>
      <div className={s.panelHead}>
        <div>
          <h2>{a.number}-xonadon <StatusTag status={a.status} /></h2>
          <p className="small muted">{a.entrance}-podyezd · {a.floor}-qavat · {a.rooms} xonali · {a.area} m²</p>
        </div>
        <Button size="small" variant="quiet" onClick={onClose} aria-label="Yopish">Yopish</Button>
      </div>
      <div>
        <div className={`${s.price} num`}>{formatSom(a.price)}</div>
        <p className="small muted">
          {a.sale ? `Shartnoma narxi, ${formatDate(a.sale.saleDate)}${a.sale.discount ? ` (chegirma ${formatSom(a.sale.discount)})` : ""}`
            : a.customPrice ? "Alohida belgilangan narx" : settings.status === "ok" ? `${a.area} m² × ${formatSom(settings.data.pricePerM2)}` : ""}
        </p>
      </div>
      {a.status === "reserved" && a.reservation && (
        <p className="small">Band: <b>{a.reservation.clientName}</b>, {a.reservation.phone}. Muddati: <span className="num">{lastLabel}</span> gacha.</p>
      )}
      {a.status === "sold" && a.clientId && (
        <p className="small">Egasi: <Link to={`/mijozlar/${a.clientId}`}><b>{a.clientName}</b></Link>{a.sale ? ` · shartnoma ${formatDate(a.sale.saleDate)}` : ""}. To'lovlar va tahrirlash — egasining sahifasida.</p>
      )}
      {a.status === "free" && <p className="small muted">Sotish uchun: "Hisoblash va sotish" → shartlarni kiriting → "Sotuvni rasmiylashtirish". Mijoz o'ylab ko'rmoqchi bo'lsa — "Band qilish".</p>}
      {ok && <OkBox>{ok}</OkBox>}
      {!!err && <ErrorBox error={err} />}
      <div className={s.actions}>
        {a.status === "free" && <Button variant="primary" onClick={() => setMode(mode === "reserve" ? "none" : "reserve")}>Band qilish</Button>}
        {a.status !== "sold" && <Link className={btnClass(a.status === "reserved" ? "primary" : undefined)} to={`/kalkulyator?xonadon=${a.id}`}>Hisoblash va sotish</Link>}
        {a.status === "reserved" && <Button variant="danger" disabled={busy} onClick={() => run(() => repo.cancelReservation(actor, a.id), "Band bekor qilindi.")}>Bandni bekor qilish</Button>}
        {actor === "director" && a.status !== "sold" && <Button variant="quiet" onClick={() => setMode(mode === "price" ? "none" : "price")}>Narxni o'zgartirish</Button>}
      </div>
      {mode === "reserve" && (
        <form className={s.form} onSubmit={onReserve}>
          <Field label="Mijoz ismi" id="r-name"><input id="r-name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="off" /></Field>
          <Field label="Telefon" id="r-phone" hint="Namuna: +998 00 000 00 01"><input id="r-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required /></Field>
          <Field label="Muddat, kun" id="r-days"><input id="r-days" type="number" min={1} max={30} value={reserveDays} onChange={(e) => setDays(Number(e.target.value))} /></Field>
          <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saqlanmoqda…" : "Band qilish"}</Button>
        </form>
      )}
      {mode === "price" && (
        <form className={s.form} onSubmit={(e) => { e.preventDefault(); if (price) void run(() => repo.setApartmentPrice(actor, a.id, price), "Narx yangilandi."); }}>
          <Field label="Yangi narx, so'm" id="p-price"><MoneyInput id="p-price" value={price} onChange={setPrice} /></Field>
          <div className={s.actions}>
            <Button type="submit" variant="primary" disabled={busy || !price}>Saqlash</Button>
            {a.customPrice && <Button disabled={busy} onClick={() => run(() => repo.setApartmentPrice(actor, a.id, null), "m² narxiga qaytarildi.")}>m² narxiga qaytarish</Button>}
          </div>
        </form>
      )}
      <PlanSvg rooms={a.rooms} area={a.area} />
      <div>
        <h3 style={{ marginBottom: 6 }}>Tarix</h3>
        {history.status === "loading" && <Loading />}
        {history.status === "error" && <ErrorBox error={history.error} />}
        {history.status === "ok" && (history.data.length === 0 ? <p className="small muted">Hali hech narsa bo'lmagan.</p> : (
          <ul className={s.hist}>
            {history.data.slice(0, 12).map((h) => <li key={h.id}><time className="num">{formatDateTime(h.at)}</time>{h.text}</li>)}
          </ul>
        ))}
      </div>
    </aside>
  );
}
