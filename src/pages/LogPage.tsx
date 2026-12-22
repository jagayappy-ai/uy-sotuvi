import { useState } from "react";
import { useActor, useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { Empty, ErrorBox, Field, Loading } from "../components/ui";
import { roleName } from "../data/localRepository";
import { formatDateTime } from "../lib/dates";

const ACTIONS: Record<string, string> = {
  sale: "Sotuv", payment: "To'lov", payment_cancel: "To'lov bekor", price_change: "Narx", settings: "Sozlama",
  reserve: "Band", reserve_cancel: "Band bekor", reserve_expire: "Band tugadi", news: "Yangilik", backup_restore: "Zaxira", demo_reset: "Tozalash / namuna",
  structure: "Bino tuzilishi", apartment_edit: "Xonadon tahriri", client_edit: "Mijoz tahriri", sale_cancel: "Sotuv bekor",
};

export function LogPage() {
  const actor = useActor();
  const data = useLoad((r) => r.listLog(actor));
  const [type, setType] = useState("");
  if (data.status === "loading") return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  const list = data.data.filter((l) => !type || l.action === type);
  return (
    <>
      <PageHead title="Jurnal" sub="Kim, qachon, nima qildi. Yozuvlar o'chirilmaydi." />
      <div style={{ maxWidth: 260 }}>
        <Field label="Turi" id="l-type">
          <select id="l-type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Hammasi</option>
            {Object.entries(ACTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
      </div>
      {list.length === 0 ? <Empty>Yozuv yo'q.</Empty> : (
        <div className="tableWrap">
          <table className="table">
            <thead><tr><th>Vaqt</th><th>Kim</th><th>Turi</th><th>Nima</th></tr></thead>
            <tbody>
              {list.slice(0, 300).map((l) => (
                <tr key={l.id}><td className="num">{formatDateTime(l.at)}</td><td>{roleName(l.actor)}</td><td>{ACTIONS[l.action]}</td><td>{l.text}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
