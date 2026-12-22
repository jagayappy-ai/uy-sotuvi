import { useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { useActor, useApp, useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { ScheduleTable } from "../components/ScheduleTable";
import { Button, Empty, ErrorBox, Field, Loading, Money, MoneyInput, OkBox, RadioRow } from "../components/ui";
import type { ReferralCheck } from "../data/repository";
import type { PaymentMethod } from "../data/schema";
import { formatDate, todayISO } from "../lib/dates";
import { formatSom, percentOf } from "../lib/money";
import { buildSchedule } from "../lib/schedule";
import s from "./Calculator.module.css";

export function CalculatorPage() {
  const actor = useActor();
  const { repo, bump } = useApp();
  const [params, setParams] = useSearchParams();
  const apts = useLoad((r) => r.listApartments());
  const aptId = params.get("xonadon") ?? "";
  const [manualPrice, setManualPrice] = useState<number | null>(420_000_000);
  const [downMode, setDownMode] = useState<"pct" | "sum">("pct");
  const [pct, setPct] = useState("30");
  const [downSum, setDownSum] = useState<number | null>(null);
  const [months, setMonths] = useState("24");
  const [selling, setSelling] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+998 ");
  const [refCode, setRefCode] = useState("");
  const [ref, setRef] = useState<ReferralCheck | null>(null);
  const [paidNow, setPaidNow] = useState<PaymentMethod | "no">("cash");
  const [err, setErr] = useState<unknown>(null);
  const [done, setDone] = useState<{ clientId: string; number: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const today = todayISO();
  const [saleDate, setSaleDate] = useState(today);

  const apt = apts.status === "ok" ? apts.data.find((a) => a.id === aptId) ?? null : null;
  const sellable = apt && apt.status !== "sold";
  const discount = ref?.ok && apt ? Math.min(ref.discount, apt.price - 1) : 0;
  const price = apt ? apt.price - discount : manualPrice ?? 0;
  const pctNum = Number(pct.replace(",", "."));
  const down = downMode === "pct" ? (Number.isFinite(pctNum) && pctNum >= 0 && pctNum <= 100 ? percentOf(price, pctNum) : NaN) : downSum ?? 0;
  const monthsNum = Number(months);

  const calc = useMemo(() => {
    try {
      if (!price) return { error: "Narxni kiriting" };
      if (Number.isNaN(down)) return { error: "Foiz 0 dan 100 gacha bo'lsin" };
      if (!saleDate || saleDate > today) return { error: "Shartnoma sanasi bugundan keyin bo'lolmaydi" };
      const rows = buildSchedule({ price, downPayment: down, months: monthsNum, startDate: saleDate });
      return { rows };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [price, down, monthsNum, saleDate, today]);

  const monthly = calc.rows?.find((r) => r.no === 1)?.amount ?? 0;

  const checkRef = async () => {
    if (!refCode.trim()) { setRef(null); return; }
    setRef(await repo.checkReferralCode(refCode, phone));
  };

  const onSell = async (e: FormEvent) => {
    e.preventDefault();
    if (!apt || !calc.rows) return;
    setBusy(true); setErr(null);
    try {
      const sale = await repo.sell(actor, {
        apartmentId: apt.id, clientName: name, phone, downPayment: down, months: monthsNum, saleDate,
        referralCode: ref?.ok ? refCode : undefined, downPaidMethod: paidNow === "no" ? null : paidNow,
      });
      setDone({ clientId: sale.clientId, number: apt.number });
      setSelling(false);
      bump();
    } catch (e2) { setErr(e2); } finally { setBusy(false); }
  };

  if (apts.status === "loading") return <Loading />;
  if (apts.status === "error") return <ErrorBox error={apts.error} />;

  return (
    <>
      <PageHead title="Bo'lib to'lash va sotish" sub="1) Xonadonni tanlang · 2) Boshlang'ich to'lov va oylarni kiriting · 3) Jadvalni mijozga ko'rsating yoki chop eting · 4) “Sotuvni rasmiylashtirish”" aside={
        calc.rows && <Button className="no-print" onClick={() => window.print()}>Jadvalni chop etish</Button>} />
      {done && <OkBox>{done.number}-xonadon sotildi. <Link to={`/mijozlar/${done.clientId}`}>Mijoz sahifasini ochish</Link></OkBox>}
      <div className={s.grid}>
        <div className={`${s.col} no-print`}>
          <Field label="Xonadon" id="c-apt" hint={apt?.status === "reserved" ? `Band: ${apt.clientName}. Faqat shu mijozga sotiladi.` : undefined}>
            <select id="c-apt" value={aptId} onChange={(e) => { setParams(e.target.value ? { xonadon: e.target.value } : {}); setRef(null); setDone(null); }}>
              <option value="">— xonadonsiz, narxni o'zim yozaman —</option>
              {apts.data.filter((a) => a.status !== "sold").sort((a, b) => a.buildingId.localeCompare(b.buildingId, undefined, { numeric: true }) || a.number - b.number).map((a) => (
                <option key={a.id} value={a.id}>{a.buildingName} · №{a.number} · {a.rooms} xona · {a.area} m² · {formatSom(a.price)}{a.status === "reserved" ? " · band" : ""}</option>
              ))}
            </select>
          </Field>
          {!apt && <Field label="Narx, so'm" id="c-price"><MoneyInput id="c-price" value={manualPrice} onChange={setManualPrice} /></Field>}
          <RadioRow name="dm" legend="Boshlang'ich to'lov" value={downMode} onChange={(v) => { setDownMode(v); if (v === "sum" && !Number.isNaN(down)) setDownSum(down); }} options={[["pct", "Foizda"], ["sum", "Summada"]]} />
          <div className={s.inline}>
            {downMode === "pct"
              ? <Field label="Foiz, %" id="c-pct"><input id="c-pct" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} /></Field>
              : <Field label="Summa, so'm" id="c-down"><MoneyInput id="c-down" value={downSum} onChange={setDownSum} /></Field>}
            <Field label="Oylar soni" id="c-m" hint="0 — bir yo'la to'liq"><input id="c-m" type="number" min={0} max={120} value={months} onChange={(e) => setMonths(e.target.value)} /></Field>
          </div>
          <Field label="Shartnoma sanasi" id="c-date" hint={saleDate !== today ? "Eski sotuvni kiritmoqdasiz: jadval shu sanadan hisoblanadi." : "Oylik to'lovlar har oy shu kunga tushadi. Eski sotuvni kiritish uchun o'tgan sanani tanlang."}>
            <input id="c-date" type="date" value={saleDate} max={today} onChange={(e) => setSaleDate(e.target.value)} />
          </Field>
          {calc.error && <p className="small" role="alert" style={{ color: "var(--danger)" }}>{calc.error}</p>}
          {sellable && calc.rows && !selling && <Button variant="primary" onClick={() => { setSelling(true); setDone(null); if (apt.reservation) { setName(apt.reservation.clientName); setPhone(apt.reservation.phone); } }}>Sotuvni rasmiylashtirish</Button>}
          {selling && apt && (
            <form className={s.sell} onSubmit={onSell}>
              <h2>Sotuv: {apt.number}-xonadon</h2>
              <p className="small muted">Narx {formatSom(price)}, boshlang'ich {formatSom(Number.isNaN(down) ? 0 : down)}, {monthsNum} oy, sana {formatDate(saleDate)}. Tekshirib, mijoz ma'lumotini kiriting.</p>
              <Field label="Xaridor ismi" id="s-name"><input id="s-name" value={name} onChange={(e) => setName(e.target.value)} required /></Field>
              <Field label="Telefon" id="s-phone"><input id="s-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required /></Field>
              <Field label="Tanish kodi (bo'lsa)" id="s-ref" hint={ref ? (ref.ok ? `${ref.referrerName} tavsiyasi · chegirma ${formatSom(ref.discount)}` : undefined) : "Mijozni boshqa xaridor olib kelgan bo'lsa"} error={ref && !ref.ok ? ref.reason : null}>
                <div style={{ display: "flex", gap: 6 }}>
                  <input id="s-ref" className="mono" value={refCode} onChange={(e) => { setRefCode(e.target.value.toUpperCase()); setRef(null); }} maxLength={12} autoComplete="off" />
                  <Button onClick={checkRef}>Tekshirish</Button>
                </div>
              </Field>
              <RadioRow name="paid" legend={`Boshlang'ich to'lov (${formatSom(Number.isNaN(down) ? 0 : down)}) olindimi?`} value={paidNow} onChange={setPaidNow}
                options={[["cash", "Naqd"], ["card", "Karta"], ["transfer", "O'tkazma"], ["no", "Hali yo'q"]]} />
              <p className="small muted">Pasport va karta raqami so'ralmaydi va saqlanmaydi.</p>
              {!!err && <ErrorBox error={err} />}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Button type="submit" variant="primary" disabled={busy || (!!refCode && !ref?.ok)}>{busy ? "Saqlanmoqda…" : `Sotish: ${formatSom(price)}`}</Button>
                <Button variant="quiet" onClick={() => setSelling(false)}>Bekor</Button>
              </div>
              {!!refCode && !ref && <p className="small muted">Kodni avval tekshiring.</p>}
            </form>
          )}
        </div>
        <div className={s.col}>
          <div className={s.printHead}>
            <h1>To'lov jadvali{apt ? `: ${apt.number}-xonadon` : ""}</h1>
            <p className="small">Shartnoma sanasi: {formatDate(saleDate)}. Taxminiy hisob, shartnoma emas.</p>
          </div>
          {calc.rows ? (
            <>
              <div className={s.result}>
                <div><span>Narx{discount ? " (chegirma bilan)" : ""}</span><b>{formatSom(price)}</b></div>
                <div><span>Boshlang'ich to'lov</span><b>{formatSom(down)}</b></div>
                <div><span>Oylik to'lov</span><b>{monthsNum ? formatSom(monthly) : "—"}</b></div>
              </div>
              {discount > 0 && <p className="small">Tanish chegirmasi: <Money value={discount} /></p>}
              <ScheduleTable rows={calc.rows} />
            </>
          ) : <Empty>Jadval chiqishi uchun: {calc.error}</Empty>}
        </div>
      </div>
    </>
  );
}
