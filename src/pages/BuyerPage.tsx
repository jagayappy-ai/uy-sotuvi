import { useState } from "react";
import { useParams } from "react-router";
import { useLoad } from "../context";
import { DemoNotice } from "../components/Layout";
import { Button, Empty, ErrorBox, Loading, Section } from "../components/ui";
import { METHOD_LABEL } from "../data/schema";
import { copyText } from "../lib/browser";
import { formatDate } from "../lib/dates";
import { formatSom } from "../lib/money";
import { NewsList } from "./ConstructionPage";
import s from "./Buyer.module.css";

export function BuyerPage() {
  const { code = "" } = useParams();
  const data = useLoad((r) => r.getBuyerView(code), [code]);
  const [copied, setCopied] = useState("");
  const body = () => {
    if (data.status === "loading") return <Loading />;
    if (data.status === "error") return <ErrorBox error={data.error} />;
    const v = data.data;
    if (!v) return <Empty>Havola noto'g'ri yoki eskirgan. Sotuv bo'limidan yangi havola so'rang.</Empty>;
    const l = v.ledger;
    const pct = l && l.total ? Math.round((l.totalPaid / l.total) * 100) : 0;
    return (
      <>
        <div className={s.top}>
          <span>{v.firmName} · {v.buildingName}</span>
          <h1>Assalomu alaykum, {v.clientName.split(" ")[0]}</h1>
          {v.apartment && <p className="small muted">{v.apartment.number}-xonadon · {v.apartment.entrance}-podyezd, {v.apartment.floor}-qavat · {v.apartment.rooms} xona, {v.apartment.area} m²</p>}
        </div>
        {l ? (
          <>
            <div className={s.big}>
              <div><span>To'ladingiz</span><b>{formatSom(l.totalPaid)}</b></div>
              <div><span>Qoldi</span><b>{formatSom(l.remaining)}</b></div>
            </div>
            <div>
              <div className={s.bar} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="To'langan qism"><i style={{ width: `${pct}%` }} /></div>
              <p className="small muted">{pct}% to'langan, jami {formatSom(v.price)}</p>
            </div>
            {l.overdueDebt > 0 && <ErrorBox error={new Error(`Muddati o'tgan to'lov: ${formatSom(l.overdueDebt)}. Iltimos, sotuv bo'limi bilan bog'laning.`)} />}
            {l.next ? (
              <div className={s.next}>Keyingi to'lov: <b className="num">{formatDate(l.next.dueDate)}</b>, <b className="num">{formatSom(l.next.remaining)}</b></div>
            ) : <div className={s.next}>Hammasi to'langan. Rahmat!</div>}
            <Section title="To'lovlar tarixi">
              {v.payments.length === 0 ? <Empty>Hali to'lov yo'q.</Empty> : (
                <ul className={s.pays}>
                  {v.payments.map((p) => <li key={p.id}><span className="num">{formatDate(p.date)} · {METHOD_LABEL[p.method]}</span><b className="num">{formatSom(p.amount)}</b></li>)}
                </ul>
              )}
            </Section>
          </>
        ) : <Empty>Shartnoma hali rasmiylashtirilmagan.</Empty>}
        <Section title="Tanish olib keling">
          <p className="small">Do'stingiz shu kodni aytib uy olsa, unga {formatSom(v.referralDiscount)} chegirma beriladi.</p>
          <div className={s.code}>{v.referralCode}</div>
          <div><Button size="small" onClick={async () => setCopied((await copyText(v.referralCode)) ? "Nusxalandi" : "Nusxalab bo'lmadi")}>Kodni nusxalash</Button> <span className="small muted" role="status">{copied}</span></div>
        </Section>
        <Section title="Uyim qurilyapti">
          <NewsList news={v.news} />
        </Section>
      </>
    );
  };
  return (
    <>
      <DemoNotice />
      <main className={s.page}>{body()}</main>
    </>
  );
}
