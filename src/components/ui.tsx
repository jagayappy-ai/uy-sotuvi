import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { formatSom } from "../lib/money";
import { useApp } from "../context";
import type { ApartmentStatus } from "../data/schema";
import s from "./ui.module.css";

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "danger" | "quiet"; size?: "small" };
export function Button({ variant, size, className, ...rest }: BtnProps) {
  const cls = [s.btn, variant && s[variant], size && s.small, className].filter(Boolean).join(" ");
  return <button type="button" {...rest} className={cls} />;
}
export const btnClass = (variant?: "primary" | "quiet") => [s.btn, variant && s[variant]].filter(Boolean).join(" ");

export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={`num ${className ?? ""}`}>{formatSom(value)}</span>;
}

export function Field({ label, hint, error, children, id }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; id?: string }) {
  return (
    <div className={s.field}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <span className={s.hint}>{hint}</span>}
      {error && <span className={s.err} role="alert">{error}</span>}
    </div>
  );
}

/** Pul kiritish: faqat raqam, ko'rinishi 12 250 000. */
export function MoneyInput({ value, onChange, id, ...rest }: { value: number | null; onChange: (v: number | null) => void; id?: string; "aria-describedby"?: string; required?: boolean }) {
  const [text, setText] = useState(value === null ? "" : group(value));
  useEffect(() => {
    const cur = text.replace(/\D/g, "");
    if ((value === null && cur !== "") || (value !== null && Number(cur) !== value)) setText(value === null ? "" : group(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      {...rest}
      id={id}
      inputMode="numeric"
      autoComplete="off"
      className="num"
      value={text}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "").slice(0, 15);
        setText(digits ? group(Number(digits)) : "");
        onChange(digits ? Number(digits) : null);
      }}
    />
  );
}
const group = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

const STATUS_TEXT: Record<ApartmentStatus, string> = { free: "bo'sh", reserved: "band", sold: "sotilgan" };
export const statusText = (st: ApartmentStatus) => STATUS_TEXT[st];
export function StatusTag({ status }: { status: ApartmentStatus }) {
  return <span className={`${s.tag} ${s[`tag_${status}`]}`}>{STATUS_TEXT[status]}</span>;
}
export function LateTag({ days }: { days: number }) {
  return <span className={`${s.tag} ${s.tag_late}`}>{days} kun kechikkan</span>;
}

export function Loading({ text = "Yuklanmoqda…" }: { text?: string }) {
  return <div className={s.state} role="status" aria-live="polite">{text}</div>;
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className={s.state}>{children}</div>;
}
export function ErrorBox({ error, children }: { error: unknown; children?: ReactNode }) {
  return (
    <div className={s.errorBox} role="alert">
      {errorText(error)}
      {children}
      {error instanceof Error && error.name === "CorruptDataError" && <ResetButton />}
    </div>
  );
}
export function OkBox({ children }: { children: ReactNode }) {
  return <div className={s.okBox} role="status">{children}</div>;
}
export function errorText(e: unknown): string {
  if (e instanceof Error && e.name !== "Error") return e.message;
  return "Kutilmagan xato yuz berdi. Sahifani yangilab ko'ring.";
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section className={s.section} aria-labelledby={id}>
      <div className={s.sectionHead}>
        <h2 id={id}>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function KV({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className={s.kv}>
      {rows.map(([k, v], i) => (
        <div key={i} style={{ display: "contents" }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function RadioRow<T extends string>({ name, value, options, onChange, legend }: { name: string; value: T; options: [T, string][]; onChange: (v: T) => void; legend: string }) {
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="small muted" style={{ padding: 0, marginBottom: 4 }}>{legend}</legend>
      <div className={s.radioRow}>
        {options.map(([v, label]) => (
          <label key={v}>
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Pre({ children }: { children: string }) {
  return <pre className={s.pre}>{children}</pre>;
}

function ResetButton() {
  const { repo, bump } = useApp();
  return (
    <div style={{ marginTop: 8 }}>
      <Button variant="danger" onClick={async () => { await repo.resetDemo("director"); bump(); }}>Namunani qayta yaratish</Button>
    </div>
  );
}
