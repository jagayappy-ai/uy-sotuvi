import { NavLink, Outlet, useNavigate } from "react-router";
import { useApp, useLoad } from "../context";
import { Button } from "./ui";
import s from "./Layout.module.css";
import type { ReactNode } from "react";

export function DemoNotice() {
  return <div className={`${s.notice} no-print`}>Namuna, haqiqiy mijoz ma'lumotini kiritmang</div>;
}

export function Layout() {
  const { role, setRole } = useApp();
  const nav = useNavigate();
  const st = useLoad((r) => r.getSettings());
  const links: [string, string, boolean][] = [
    ["/", "Bino", true],
    ["/kalkulyator", "Kalkulyator", true],
    ["/mijozlar", "Mijozlar", true],
    ["/qarzdorlar", "Qarzdorlar", true],
    ["/direktor", "Hisobot", role === "director"],
    ["/qurilish", "Qurilish", true],
    ["/telegram", "Telegram (namuna)", true],
    ["/jurnal", "Jurnal", role === "director"],
    ["/sozlamalar", "Sozlamalar", role === "director"],
  ];
  return (
    <div className={s.shell}>
      <DemoNotice />
      <header className={s.header}>
        <div className={s.headInner}>
          <div className={s.brand}>
            <b>{st.status === "ok" ? st.data.firmName : "…"}</b>
            <span>{st.status === "ok" ? st.data.buildingName : ""}</span>
          </div>
          <div className={s.who}>
            <span>{role === "director" ? "Direktor" : "Menejer"}</span>
            <Button size="small" variant="quiet" onClick={() => { setRole(null); nav("/kirish"); }}>Chiqish</Button>
          </div>
        </div>
        <nav className={s.nav} aria-label="Asosiy menyu">
          {links.filter((l) => l[2]).map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/"}>{label}</NavLink>
          ))}
        </nav>
      </header>
      <main className={s.main} id="main">
        <Outlet />
      </main>
    </div>
  );
}

export function PageHead({ title, sub, aside }: { title: string; sub?: ReactNode; aside?: ReactNode }) {
  return (
    <div className={s.pageHead}>
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {aside}
    </div>
  );
}
