import { useState } from "react";
import { Link } from "react-router";
import { useActor, useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { Button, ErrorBox, Loading, Pre, Section } from "../components/ui";
import { copyText } from "../lib/browser";
import { formatDate, monthName } from "../lib/dates";
import { eveningText } from "../lib/messages";
import { formatSom } from "../lib/money";
import s from "./pages.module.css";

export function DirectorPage() {
  const actor = useActor();
  const data = useLoad(async (r) => ({ d: await r.getDashboard(actor), st: await r.getSettings() }));
  const [copied, setCopied] = useState("");
  if (data.status === "loading") return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  const { d, st } = data.data;
  const text = eveningText({
    date: d.today, buildingName: st.buildingName, sales: d.todaySales, received: d.todayReceived, paymentsCount: d.todayPaymentsCount,
    late: d.debtors.map((x) => ({ name: x.name, apartmentNumber: x.apartmentNumber, buildingName: x.buildingName, days: x.daysLate, debt: x.debt })), counts: d.counts,
  });
  return (
    <>
      <PageHead title="Direktor hisoboti" sub={`${formatDate(d.today)} holatiga`} />
      <div className={s.stats}>
        <div><span>Sotilgan</span><b>{d.counts.sold}</b><small>{d.counts.total} tadan</small></div>
        <div><span>Band</span><b>{d.counts.reserved}</b></div>
        <div><span>Bo'sh</span><b>{d.counts.free}</b></div>
        <div><span>Jami muddati o'tgan qarz</span><b style={{ color: d.totalDebt ? "var(--danger)" : undefined }}>{formatSom(d.totalDebt)}</b><small><Link to="/qarzdorlar">{d.debtors.length} qarzdor</Link></small></div>
      </div>
      <div className={s.stats}>
        <div><span>Shu oy tushdi</span><b>{formatSom(d.monthReceived)}</b><small>{monthName(d.today)}</small></div>
        <div><span>Shu oy rejada</span><b>{formatSom(d.monthPlanned)}</b><small>jadval bo'yicha</small></div>
        <div><span>Shu oy hali kutilmoqda</span><b>{formatSom(d.monthExpected)}</b></div>
        <div><span>Jami tushum / shartnomalar</span><b>{formatSom(d.totalReceived)}</b><small>{formatSom(d.totalContract)} dan</small></div>
      </div>
      <Section title="Kechki xabar" aside={<span className="small muted">Telegramga yuborish uchun tayyor matn</span>}>
        <div style={{ maxWidth: 620, display: "grid", gap: 8 }}>
          <Pre>{text}</Pre>
          <div className={s.row}>
            <Button onClick={async () => setCopied((await copyText(text)) ? "Nusxalandi" : "Nusxalab bo'lmadi")}>Matnni nusxalash</Button>
            <span className="small muted" role="status">{copied}</span>
          </div>
        </div>
      </Section>
    </>
  );
}
