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
import s from "./pages.module.css";

export function ClientPage() {
  const { id = "" } = useParams();
  const data = useLoad((r) => r.getClientDetail(id), [id]);
  if (data.status === "loading") return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  if (!data.data) return <Empty>Mijoz topilmadi. <Link to="/mijozlar">Ro'yxatga qaytish</Link></Empty>;
  const { client, sales } = data.data;
  const buyerUrl = `${window.location.origin}/x/${client.accessCode}`;
  return (
    <>
      <PageHead title={client.name} sub={<span className="num">{client.phone}</span>} aside={<Link to="/mijozlar">← Mijozlar</Link>} />
      <div className={s.row + " small"}>
        <span className="muted">Xaridor sahifasi:</span> <a href={buyerUrl} target="_blank" rel="noreferrer">ochish</a>
        <span className="muted">· Tanish kodi:</span> <b className="mono">{client.referralCode}</b>
      </div>
      {sales.length === 0 ? <Empty>Bu mijozda hali sotuv yo'q.</Empty> : sales.map((d) => <SaleBlock key={d.sale.id} d={d} />)}
    </>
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
  const l = d.ledger;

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
    <Section title={`${d.apartment.number}-xonadon`} aside={l.overdueDebt > 0 ? <LateTag days={l.daysLate} /> : undefined}>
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
                        <td className={`${s.reason} small`}>{p.cancelled ? <span style={{ color: "var(--danger)", textDecoration: "none" }}>Bekor: {p.cancelled.reason} ({formatDateTime(p.cancelled.at)})</span> : <span className="muted">{p.actor === "director" ? "Direktor" : "Menejer"} kiritgan</span>}</td>
                        <td className="no-print">{!p.cancelled && <Button size="small" variant="quiet" onClick={() => { setCancelId(p.id); setReason(""); }}>Bekor qilish</Button>}</td>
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
            ["Rasmiylashtirgan", d.sale.actor === "director" ? "Direktor" : "Menejer"],
          ]} />
        </div>
      </div>
    </Section>
  );
}
