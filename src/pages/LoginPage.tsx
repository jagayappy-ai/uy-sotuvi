import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { useApp } from "../context";
import { DemoNotice } from "../components/Layout";
import { Button, ErrorBox, Field } from "../components/ui";
import s from "./Login.module.css";

export function LoginPage() {
  const { role, login: doLogin } = useApp();
  const nav = useNavigate();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  if (role) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await doLogin(login, password);
      nav("/");
    } catch (e2) {
      setErr(e2);
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.page}>
      <DemoNotice />
      <div className={s.box}>
        <h1>Uy sotish tizimi</h1>
        <p className="muted">Xodimlar uchun kirish</p>
        <form onSubmit={submit} className={s.form}>
          <Field label="Login" id="l-login">
            <input id="l-login" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
          </Field>
          <Field label="Parol" id="l-pass">
            <div style={{ display: "flex", gap: 6 }}>
              <input id="l-pass" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
              <Button variant="quiet" onClick={() => setShow(!show)} aria-pressed={show}>{show ? "Yashirish" : "Ko'rsatish"}</Button>
            </div>
          </Field>
          {!!err && <ErrorBox error={err} />}
          <Button type="submit" variant="primary" disabled={busy}>{busy ? "Tekshirilmoqda…" : "Kirish"}</Button>
        </form>
        <p className="small muted">Xaridorlar o'z sahifasini sotuvchi yuborgan shaxsiy havola orqali ochadi, ularga login kerak emas.</p>
      </div>
    </div>
  );
}
