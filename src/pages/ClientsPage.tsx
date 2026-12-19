import { useState } from "react";
import { Link } from "react-router";
import { useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { Empty, ErrorBox, Field, LateTag, Loading } from "../components/ui";
import { formatSom } from "../lib/money";
import s from "./pages.module.css";

export function ClientsPage() {
  const data = useLoad((r) => r.listClients());
  const [q, setQ] = useState("");
  if (data.status === "loading") return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  const needle = q.trim().toLowerCase();
  const list = data.data.filter((c) => !needle || c.client.name.toLowerCase().includes(needle) || c.client.phone.replace(/\D/g, "").includes(needle.replace(/\D/g, "") || "§") || c.apartmentNumbers.some((n) => String(n) === needle));
  return (
    <>
      <PageHead title="Mijozlar" sub={`${data.data.length} ta xaridor`} />
      <div className={s.toolbar}>
        <Field label="Qidirish" id="q" hint="Ism, telefon yoki xonadon raqami"><input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
      </div>
      {list.length === 0 ? <Empty>{data.data.length ? "Hech kim topilmadi." : "Hali xaridor yo'q. Birinchi sotuv kalkulyator sahifasidan qilinadi."}</Empty> : (
        <div className="tableWrap">
          <table className="table">
            <thead><tr><th>Mijoz</th><th>Telefon</th><th>Xonadon</th><th className="r">To'landi</th><th className="r">Qoldi</th><th>Holat</th></tr></thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.client.id}>
                  <td><Link to={`/mijozlar/${c.client.id}`}>{c.client.name}</Link></td>
                  <td className="num">{c.client.phone}</td>
                  <td className="num">{c.apartmentNumbers.map((n) => `№${n}`).join(", ") || "—"}</td>
                  <td className="r num">{formatSom(c.totalPaid)}</td>
                  <td className="r num">{formatSom(c.remaining)}</td>
                  <td>{c.overdueDebt > 0 ? <LateTag days={c.daysLate} /> : <span className="small muted">{c.remaining === 0 ? "to'liq to'langan" : "o'z vaqtida"}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
