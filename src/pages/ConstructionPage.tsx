import { useRef, useState, type FormEvent } from "react";
import { useActor, useApp, useLoad } from "../context";
import { PageHead } from "../components/Layout";
import { Button, Empty, ErrorBox, Field, Loading, OkBox, Section } from "../components/ui";
import type { News } from "../data/schema";
import { shrinkPhoto } from "../lib/browser";
import { formatDate, todayISO } from "../lib/dates";
import s from "./pages.module.css";

export function NewsList({ news }: { news: News[] }) {
  if (news.length === 0) return <Empty>Hali yangilik yo'q.</Empty>;
  return (
    <div className={s.news}>
      {news.map((n) => (
        <article key={n.id} className={s.newsItem}>
          <div><b className="num">{formatDate(n.date)}</b>{n.floor > 0 && <p className="small muted">{n.floor}-qavat</p>}</div>
          <p>{n.note}</p>
          {n.photo ? <img src={n.photo} alt={`Qurilish, ${formatDate(n.date)}`} loading="lazy" /> : <div className={s.noPhoto}>rasm yo'q</div>}
        </article>
      ))}
    </div>
  );
}

export function ConstructionPage() {
  const actor = useActor();
  const { repo, bump } = useApp();
  const data = useLoad((r) => r.listNews());
  const [date, setDate] = useState(todayISO());
  const [floor, setFloor] = useState("9");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [ok, setOk] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (f: File | undefined) => {
    setErr(null); setPhoto(null);
    if (!f) return;
    setBusy(true);
    try { setPhoto(await shrinkPhoto(f)); } catch (e) { setErr(e); if (fileRef.current) fileRef.current.value = ""; } finally { setBusy(false); }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null); setOk(false);
    try {
      await repo.addNews(actor, { date, floor: Number(floor), note, photo });
      setNote(""); setPhoto(null); if (fileRef.current) fileRef.current.value = "";
      setOk(true); bump();
    } catch (e2) { setErr(e2); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHead title="Qurilish jarayoni" sub="Haftalik yangiliklar xaridorlarning “Uyim qurilyapti” lentasida ko'rinadi." />
      <Section title="Yangilik qo'shish">
        <form onSubmit={submit} style={{ display: "grid", gap: 10, maxWidth: 620 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Field label="Sana" id="n-date"><input id="n-date" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} required /></Field>
            <Field label="Qavat" id="n-floor">
              <select id="n-floor" value={floor} onChange={(e) => setFloor(e.target.value)}>
                <option value="0">Umumiy</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={n}>{n}-qavat</option>)}
              </select>
            </Field>
          </div>
          <Field label="Izoh" id="n-note"><textarea id="n-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} required /></Field>
          <Field label="Rasm (ixtiyoriy)" id="n-photo" hint="JPG, PNG yoki WebP, 5 MB gacha. Brauzerda kichraytiriladi.">
            <input ref={fileRef} id="n-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onFile(e.target.files?.[0])} />
          </Field>
          {photo && <img src={photo} alt="Tanlangan rasm" style={{ maxWidth: 220, border: "1px solid var(--line)" }} />}
          {!!err && <ErrorBox error={err} />}
          {ok && <OkBox>Yangilik qo'shildi.</OkBox>}
          <div><Button type="submit" variant="primary" disabled={busy}>{busy ? "Kuting…" : "Qo'shish"}</Button></div>
        </form>
      </Section>
      <Section title="Lenta">
        {data.status === "loading" && <Loading />}
        {data.status === "error" && <ErrorBox error={data.error} />}
        {data.status === "ok" && <NewsList news={data.data} />}
      </Section>
    </>
  );
}
