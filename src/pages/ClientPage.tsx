import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { useActor, useApp, useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { ScheduleTable } from "../components/ScheduleTable";
import { Button, Empty, ErrorBox, Field, KV, LateTag, Loading, MoneyInput, OkBox, RadioRow, Section } from "../components/ui";
import type { SaleDetail } from "../data/repository";
import { METHOD_LABEL, type PaymentMethod } from "../data/schema";
import { formatDate, formatDateTime, todayISO } from "../lib/dates";
import { formatSom } from "../lib/money";
import { copyText } from "../lib/browser";
import s from "./pages.module.css";

export function ClientPage() {
  const { id = "" } = useParams();
  const data = useLoad((r) => r.getClientDetail(id), [id]);
  if (data.status === "loading") return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  if (!data.data) return <Empty>Mijoz topilmadi. <Link to="/mijozlar">Ro'yxatga qaytish</Link></Empty>;
  const { client, sales } = data.data;
  return (
    <>
      <PageHead title={client.name} sub={<span className="num">{client.phone}</span>} aside={<Link to="/mijozlar">← Mijozlar</Link>} />
      <ClientTools clientId={client.id} name={client.name} phone={client.phone} accessCode={client.accessCode} referralCode={client.referralCode} />
      {sales.length === 0 ? <Empty>Bu mijozda hali sotuv yo'q.</Empty> : sales.map((d) => <SaleBlock key={d.sale.id} d={d} />)}
    </>
  );
}

function ClientTools({ clientId, name: n0, phone: p0, accessCode, referralCode }: { clientId: string; name: string; phone: string; accessCode: string; referralCode: string }) {
  const actor = useActor();
  const { repo, bump } = useApp();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(n0);
  const [phone, setPhone] = useState(p0);
  const [err, setErr] = useState<unknown>(null);
  const [copied, setCopied] = useState("");
  const buyerUrl = `${window.location.origin}/x/${accessCode}`;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    try { await repo.updateClient(actor, clientId, { name, phone }); setOpen(false); bump(); } catch (e2) { setErr(e2); }
  };
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div className={s.row + " small"}>
        <span className="muted">Xaridorning shaxsiy sahifasi:</span>
        <a href={buyerUrl} target="_blank" rel="noreferrer">ochish</a>
        <Button size="small" variant="quiet" onClick={async () => setCopied((await copyText(buyerUrl)) ? "Havola nusxalandi — xaridorga yuboring" : "Nusxalab bo'lmadi")}>Havolani nusxalash</Button>
        <span className="muted">· Tanish kodi:</span> <b className="mono">{referralCode}</b>
        {actor === "director" && <Button size="small" variant="quiet" onClick={() => setOpen(!open)}>Ism / telefonni tahrirlash</Button>}
        <span className="muted" role="status">{copied}</span>
      </div>
      {open && (
        <form className={s.box} onSubmit={save} style={{ maxWidth: 480 }}>
          <Field label="Ism-familiya" id="ce-name"><input id="ce-name" value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field label="Telefon" id="ce-phone"><input id="ce-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required /></Field>
          {!!err && <ErrorBox error={err} />}
          <div className={s.row}><Button type="submit" variant="primary">Saqlash</Button><Button variant="quiet" onClick={() => setOpen(false)}>Bekor</Button></div>
        </form>
      )}
    </div>
  );
}

function SaleBlock({ d }: { d: SaleDetail }) {
  const actor = useActor();
  const { repo, bump } = useApp();
  const today = todayISO();
  const [amount, setAmount] = useState<number | null>(d.ledger.next?.remaining ?? null);
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [saleCancel, setSaleCancel] = useState(false);
  const l = d.ledger;

  if (d.sale.cancelled) {
    return (
      <Section title={`${d.apartment.buildingName}, ${d.apartment.number}-xonadon — sotuv bekor qilingan`}>
        <p className="small">Bekor qilindi: {formatDateTime(d.sale.cancelled.at)}. Sabab: {d.sale.cancelled.reason}.</p>
        <p className="small muted">Shartnoma narxi {formatSom(d.sale.price)}. Mijoz to'lagan: {formatSom(l.totalPaid)}{l.totalPaid ? " — qaytarilishi kerak bo'lishi mumkin" : ""}.</p>
      </Section>
    );
  }

  const submitCancelSale = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null); setOk(null);
    try {
      await repo.cancelSale(actor, d.sale.id, reason);
      setSaleCancel(false); setReason("");
      bump();
    } catch (e2) { setErr(e2); } finally { setBusy(false); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null); setOk(null);
    try {
      await repo.addPayment(actor, { saleId: d.sale.id, amount: amount ?? 0, date, method });
      setOk(`${formatSom(amount ?? 0)} qabul qilindi va eng eski qarzga yozildi.`);
      bump();
    } catch (e2) { setErr(e2); } finally { setBusy(false); }
  };
  const cancel = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelId) return;
    setBusy(true); setErr(null); setOk(null);
    try {
      await repo.cancelPayment(actor, cancelId, reason);
      setOk("To'lov bekor qilindi. U o'chirilmadi — tarixda chizilgan holda turadi.");
      setCancelId(null); setReason("");
      bump();
    } catch (e2) { setErr(e2); } finally { setBusy(false); }
  };

  return (
    <Section title={`${d.apartment.buildingName}, ${d.apartment.number}-xonadon`} aside={l.overdueDebt > 0 ? <LateTag days={l.daysLate} /> : undefined}>
      <div className={s.stats}>
        <div><span>Shartnoma narxi</span><b>{formatSom(d.sale.price)}</b><small>{formatDate(d.sale.saleDate)}, {d.sale.months} oy</small></div>
        <div><span>To'landi</span><b>{formatSom(l.totalPaid)}</b>{l.overpaid > 0 && <small>ortiqcha {formatSom(l.overpaid)}</small>}</div>
        <div><span>Qoldi</span><b>{formatSom(l.remaining)}</b></div>
        <div><span>Muddati o'tgan qarz</span><b style={l.overdueDebt ? { color: "var(--danger)" } : undefined}>{formatSom(l.overdueDebt)}</b>{l.next && <small>keyingi: {formatDate(l.next.dueDate)}</small>}</div>
      </div>
      <div className={s.two}>
        <div style={{ display: "grid", gap: 16 }}>
          <ScheduleTable rows={l.rows} today={today} />
          <div>
            <h3 style={{ marginBottom: 6 }}>To'lovlar</h3>
            {d.payments.length === 0 ? <Empty>Hali to'lov kiritilmagan.</Empty> : (
              <div className="tableWrap">
                <table className="table">
                  <thead><tr><th>Sana</th><th className="r">Summa</th><th>Usul</th><th>Izoh</th><th className="no-print"></th></tr></thead>
                  <tbody>
                    {d.payments.map((p) => (
                      <tr key={p.id} className={p.cancelled ? s.cancelled : undefined}>
                        <td className="num">{formatDate(p.date)}</td>
                        <td className="r num">{formatSom(p.amount)}</td>
                        <td>{METHOD_LABEL[p.method]}</td>
                        <td className={`${s.reason} small`}>{p.cancelled ? <span style={{ color: "var(--danger)", textDecoration: "none" }}>Bekor: {p.cancelled.reason} ({formatDateTime(p.cancelled.at)})</span> : <span className="muted">{p.actor === "director" ? "Admin" : "Menejer"} kiritgan</span>}</td>
                        <td className="no-print">{!p.cancelled && <Button size="small" variant="quiet" onClick={() => { setCancelId(p.id); setSaleCancel(false); setReason(""); }}>Bekor qilish</Button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
        <div style={{ display: "grid", gap: 12 }}>
          {ok && <OkBox>{ok}</OkBox>}
          {!!err && <ErrorBox error={err} />}
          {saleCancel && (
            <form className={s.box} onSubmit={submitCancelSale} style={{ borderColor: "var(--danger)" }}>
              <h3>Sotuvni bekor qilish</h3>
              <p className="small muted">Xonadon yana sotuvga chiqadi. Sotuv va to'lovlar o'chmaydi, tarixda "bekor qilingan" bo'lib turadi.</p>
              <Field label="Sabab" id={`sc-${d.sale.id}`}><textarea id={`sc-${d.sale.id}`} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} /></Field>
              <div className={s.row}>
                <Button type="submit" variant="danger" disabled={busy}>Sotuvni bekor qilish</Button>
                <Button variant="quiet" onClick={() => setSaleCancel(false)}>Yopish</Button>
              </div>
            </form>
          )}
          {cancelId && (
            <form className={s.box} onSubmit={cancel}>
              <h3>To'lovni bekor qilish</h3>
              <p className="small muted">To'lov o'chirilmaydi. Sabab jurnalga yoziladi.</p>
              <Field label="Sabab" id={`why-${d.sale.id}`}><textarea id={`why-${d.sale.id}`} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} /></Field>
              <div className={s.row}>
                <Button type="submit" variant="danger" disabled={busy}>Bekor qilish</Button>
                <Button variant="quiet" onClick={() => setCancelId(null)}>Yopish</Button>
              </div>
            </form>
          )}
          {l.remaining > 0 ? (
            <form className={s.box} onSubmit={submit}>
              <h3>To'lov kiritish</h3>
              <Field label="Summa, so'm" id={`a-${d.sale.id}`} hint={`Qolgan qarz: ${formatSom(l.remaining)}`}><MoneyInput id={`a-${d.sale.id}`} value={amount} onChange={setAmount} /></Field>
              <Field label="Sana" id={`d-${d.sale.id}`}><input id={`d-${d.sale.id}`} type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} required /></Field>
              <RadioRow name={`m-${d.sale.id}`} legend="Usul" value={method} onChange={setMethod} options={[["cash", "Naqd"], ["card", "Karta"], ["transfer", "O'tkazma"]]} />
              <Button type="submit" variant="primary" disabled={busy || !amount}>{busy ? "Saqlanmoqda…" : "Qabul qilish"}</Button>
              <p className="small muted">Avval eng eski qarz yopiladi, ortig'i keyingi oylarga o'tadi.</p>
            </form>
          ) : <OkBox>To'liq to'langan.</OkBox>}
          <KV rows={[
            ["Asl narx", formatSom(d.sale.basePrice)],
            ["Chegirma", d.sale.discount ? formatSom(d.sale.discount) : "—"],
            ["Tavsiya qilgan", d.referrerName ?? "—"],
            ["Rasmiylashtirgan", d.sale.actor === "director" ? "Admin" : "Menejer"],
          ]} />
          {actor === "director" && !saleCancel && <div><Button size="small" variant="danger" onClick={() => { setSaleCancel(true); setCancelId(null); setReason(""); }}>Xato sotuvni bekor qilish</Button></div>}
        </div>
      </div>
    </Section>
  );
}
