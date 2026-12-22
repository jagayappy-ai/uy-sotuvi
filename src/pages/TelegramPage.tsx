import { useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { ErrorBox, Loading } from "../components/ui";
import { formatDate } from "../lib/dates";
import { reminderText } from "../lib/messages";
import { formatSom } from "../lib/money";
import s from "./TelegramPage.module.css";

export function TelegramPage() {
  const data = useLoad(async (r) => ({ st: await r.getSettings(), debtors: await r.listDebtors(), news: await r.listNews(), clients: await r.listClients() }));
  if (data.status === "loading") return <Loading />;
  if (data.status === "error") return <ErrorBox error={data.error} />;
  const { st, debtors, news, clients } = data.data;
  const d = debtors[0];
  const c = clients.find((x) => x.overdueDebt === 0 && x.remaining > 0);
  const n = news[0];
  const chats: { title: string; to: string; text: string; button?: string }[] = [];
  if (d) chats.push({ title: "To'lov eslatmasi", to: d.name, text: reminderText({ name: d.name, firmName: st.firmName, apartmentNumber: d.apartmentNumber, buildingName: d.buildingName, debt: d.debt, since: d.since }), button: "To'lov jadvalim" });
  if (c) chats.push({ title: "To'lov qabul qilindi", to: c.client.name, text: `${c.client.name}, to'lovingiz qabul qilindi. Rahmat!\n\nJami to'langan: ${formatSom(c.totalPaid)}\nQoldi: ${formatSom(c.remaining)}`, button: "Uyim sahifasi" });
  if (n) chats.push({ title: "Uyim qurilyapti", to: "barcha xaridorlar", text: `${st.buildingName}: haftalik yangilik, ${formatDate(n.date)}\n\n${n.floor ? `${n.floor}-qavat. ` : ""}${n.note}`, button: "Lentani ochish" });
  return (
    <>
      <PageHead title="Telegram xabarlari" sub="Bot hali ulanmagan. Xabarlar shunday ko'rinadi." aside={<span className={s.stamp}>namuna</span>} />
      <div className={s.grid}>
        {chats.map((ch) => (
          <div key={ch.title} className={s.chat}>
            <div className={s.chatHead}><b>{ch.title}</b><span>→ {ch.to}</span></div>
            <div className={s.msg}>{ch.text}<time>18:00</time></div>
            {ch.button && <div className={s.btn} aria-hidden="true">{ch.button}</div>}
          </div>
        ))}
      </div>
      <p className="small muted">Keyin bu sahifa Telegram Mini App bo'ladi: xaridor botdagi tugma orqali o'z sahifasini ochadi.</p>
    </>
  );
}
