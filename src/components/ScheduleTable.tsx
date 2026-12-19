import { formatDate } from "../lib/dates";
import type { LedgerRow } from "../lib/ledger";
import type { Installment } from "../lib/schedule";
import { formatSom } from "../lib/money";

export function ScheduleTable({ rows, today }: { rows: (Installment | LedgerRow)[]; today?: string }) {
  const withPaid = rows.length > 0 && "paid" in rows[0]!;
  const total = rows.reduce((t, r) => t + r.amount, 0);
  return (
    <div className="tableWrap">
      <table className="table">
        <thead>
          <tr>
            <th>№</th>
            <th>Sana</th>
            <th className="r">Summa</th>
            {withPaid && <th className="r">To'landi</th>}
            {withPaid && <th className="r">Qoldi</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const lr = r as LedgerRow;
            const late = withPaid && today && lr.remaining > 0 && r.dueDate < today;
            return (
              <tr key={r.no}>
                <td className="num">{r.no === 0 ? "Boshl." : r.no}</td>
                <td className="num">{formatDate(r.dueDate)}{late && <span style={{ color: "var(--danger)" }}> · kechikkan</span>}</td>
                <td className="r num">{formatSom(r.amount)}</td>
                {withPaid && <td className="r num">{lr.paid ? formatSom(lr.paid) : "—"}</td>}
                {withPaid && <td className="r num">{lr.remaining ? formatSom(lr.remaining) : "yopildi"}</td>}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>Jami</td>
            <td className="r num">{formatSom(total)}</td>
            {withPaid && <td className="r num">{formatSom((rows as LedgerRow[]).reduce((t, r) => t + r.paid, 0))}</td>}
            {withPaid && <td className="r num">{formatSom((rows as LedgerRow[]).reduce((t, r) => t + r.remaining, 0))}</td>}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
