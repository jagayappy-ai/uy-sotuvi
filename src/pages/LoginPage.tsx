import { useState } from "react";
import { useNavigate } from "react-router";
import { useApp } from "../context";
import { DemoNotice } from "../components/Layout";
import { Button, ErrorBox } from "../components/ui";
import type { Actor } from "../data/schema";
import s from "./Login.module.css";

export function LoginPage() {
  const { setRole, repo } = useApp();
  const nav = useNavigate();
  const [err, setErr] = useState<unknown>(null);
  const enter = (r: Actor) => { setRole(r); nav("/"); };
  const buyer = async () => {
    try {
      const code = await repo.getDemoBuyerCode();
      if (code) nav(`/x/${code}`);
    } catch (e) { setErr(e); }
  };
  return (
    <div className={s.page}>
      <DemoNotice />
      <div className={s.box}>
        <span className={s.stamp}>Namuna rejimi</span>
        <h1>Uy sotish tizimi</h1>
        <p className="muted">Parol yo'q. Kim sifatida ko'rishni tanlang. Ma'lumot faqat shu brauzerda saqlanadi.</p>
        <div className={s.roles}>
          <div className={s.role}><b>Direktor</b><p>Hamma narsa: hisobot, narx, sozlamalar, jurnal.</p><Button variant="primary" onClick={() => enter("director")}>Kirish</Button></div>
          <div className={s.role}><b>Menejer</b><p>Band qilish, sotuv, to'lov. Narx va umumiy tushum yopiq.</p><Button onClick={() => enter("manager")}>Kirish</Button></div>
          <div className={s.role}><b>Xaridor</b><p>Faqat o'z xonadoni. Telefon uchun.</p><Button onClick={buyer}>Ochish</Button></div>
        </div>
        {!!err && <ErrorBox error={err} />}
      </div>
    </div>
  );
}
