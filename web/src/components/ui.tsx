import type { ReactNode } from "react";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function Badge({
  tone = "info",
  children,
}: {
  tone?: "info" | "ok" | "warn" | "danger" | "muted";
  children: ReactNode;
}) {
  const styles: Record<string, string> = {
    info: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
    ok: "border-emerald-200 bg-emerald-50 text-emerald-700",
    warn: "border-amber-200 bg-amber-50 text-amber-800",
    danger: "border-rose-200 bg-rose-50 text-rose-700",
    muted: "border-slate-200 bg-slate-100 text-slate-600",
  };
  return <span className={cx("chip whitespace-nowrap", styles[tone])}>{children}</span>;
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cx("card card-pad", className)}>{children}</div>;
}

export type StatTileTone = "default" | "brand" | "ok" | "warn" | "danger";

export function StatTile({
  label,
  value,
  sub,
  tone = "default",
  highlight,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: StatTileTone;
  highlight?: string;
}) {
  const shellStyles: Record<StatTileTone, string> = {
    default: "card",
    brand: "card border-[#BFDBFE] bg-linear-to-b from-[#F4F8FF] to-white",
    ok: "card border-emerald-200 bg-linear-to-b from-emerald-50/70 to-white",
    warn: "card border-amber-200 bg-linear-to-b from-amber-50/70 to-white",
    danger: "card border-rose-200 bg-linear-to-b from-rose-50/75 to-white",
  };
  const valStyles: Record<StatTileTone, string> = {
    default: "text-slate-950",
    brand: "text-[#0B63F6]",
    ok: "text-emerald-700",
    warn: "text-amber-700",
    danger: "text-rose-700",
  };
  const pillStyles: Record<StatTileTone, string> = {
    default: "border-slate-200 bg-slate-100 text-slate-700",
    brand: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
    ok: "border-emerald-200 bg-emerald-50 text-emerald-700",
    warn: "border-amber-200 bg-amber-50 text-amber-800",
    danger: "border-rose-200 bg-rose-100 text-rose-700",
  };

  return (
    <div className={cx(shellStyles[tone], "p-5")}>
      <div className="flex items-center justify-between gap-2">
        <div className="label">{label}</div>
        {highlight && (
          <span
            className={cx(
              "num inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold",
              pillStyles[tone]
            )}
          >
            {highlight}
          </span>
        )}
      </div>
      <div className={cx("num mt-2 text-2xl font-extrabold tracking-tight leading-tight sm:text-[26px]", valStyles[tone])}>
        {value}
      </div>
      {sub && <div className="mt-1.5 text-xs leading-snug text-slate-500">{sub}</div>}
    </div>
  );
}

export function shortAddr(addr: string): string {
  if (!addr || addr.length < 16) return addr;
  return `${addr.slice(0, 8)}…${addr.slice(-6)}`;
}
