import { useState } from "react";
import { Link } from "react-router";
import { useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { Button, Empty, ErrorBox, Loading, Pre } from "../components/ui";
import { copyText } from "../lib/browser";
import { formatDate } from "../lib/dates";
import { reminderText } from "../lib/messages";
import { formatSom } from "../lib/money";
import s from "./pages.module.css";

export function DebtorsPage() {
  const data = useLoad(async (r) => ({ list: await r.listDebtors(), settings: await r.getSettings() }));
  const [copied, setCopied] = useState<string | null>(null);
  if (data.status === "loading") return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  const { list, settings } = data.data;
  const total = list.reduce((t, d) => t + d.debt, 0);
  return (
    <>
      <PageHead title="Qarzdorlar" sub={list.length ? `${list.length} kishi · muddati o'tgan qarz ${formatSom(total)}` : undefined} />
      {list.length === 0 ? <Empty>Kechikkan to'lov yo'q.</Empty> : (
        <div>
          {list.map((d) => {
            const text = reminderText({ name: d.name, firmName: settings.firmName, apartmentNumber: d.apartmentNumber, buildingName: d.buildingName, debt: d.debt, since: d.since });
            const key = `${d.clientId}-${d.apartmentNumber}`;
            return (
              <div key={key} className={s.debtor}>
                <div style={{ display: "grid", gap: 4, alignContent: "start" }}>
                  <h2><Link to={`/mijozlar/${d.clientId}`}>{d.name}</Link></h2>
                  <p className="small num">{d.phone} · {d.buildingName}, {d.apartmentNumber}-xonadon</p>
                  <p><b className="num" style={{ color: "var(--danger)" }}>{d.daysLate} kun</b> kechikkan, {formatDate(d.since)} dan beri</p>
                  <p>Qarz: <b className="num">{formatSom(d.debt)}</b></p>
                </div>
                <div style={{ display: "grid", gap: 6 }}>
                  <Pre>{text}</Pre>
                  <div className={s.row}>
                    <Button size="small" onClick={async () => setCopied((await copyText(text)) ? key : "fail")}>Matnni nusxalash</Button>
                    <span className="small muted" role="status">{copied === key ? "Nusxalandi" : copied === "fail" ? "Nusxalab bo'lmadi, matnni qo'lda belgilang" : ""}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
