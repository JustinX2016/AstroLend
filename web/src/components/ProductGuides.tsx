import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Coins,
  HardDrive,
  Lightbulb,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { Badge, Card, cx } from "./ui";
import { ProductStepVisual } from "./ProductStepVisual";
import { useI18n } from "../lib/i18n";
import { USER_GUIDES, type ProductGuideId } from "../lib/i18n/userGuidesData";
import type { DocsTab, PageTab } from "../lib/router";

const PRODUCT_ICONS: Record<ProductGuideId, typeof Sparkles> = {
  vault: Sparkles,
  markets: Coins,
  leverage: Zap,
  storage: HardDrive,
};

export function ProductGuidesView({
  initialProduct = "vault",
  onNavigate,
}: {
  initialProduct?: ProductGuideId;
  onNavigate?: (tab: PageTab, opts?: { docsTab?: DocsTab }) => void;
}) {
  const { locale } = useI18n();
  const copy = USER_GUIDES[locale] ?? USER_GUIDES.en;
  const [selectedId, setSelectedId] = useState<ProductGuideId>(initialProduct);

  const product = copy.products.find((p) => p.id === selectedId) ?? copy.products[0];

  return (
    <div className="space-y-7">
      {/* Intro & 4-Product Selector Tabs */}
      <div className="space-y-4">
        <div>
          <Badge tone="info">
            <BookOpen size={12} /> {copy.sectionBadge}
          </Badge>
          <h2 className="mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl">{copy.sectionTitle}</h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">{copy.sectionSubtitle}</p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {copy.products.map((p) => {
            const Icon = PRODUCT_ICONS[p.id];
            const active = p.id === selectedId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className={cx(
                  "flex items-center gap-3 rounded-2xl border p-3.5 text-left transition",
                  active
                    ? "border-[#0B63F6] bg-[#EFF6FF] shadow-xs"
                    : "border-slate-200 bg-white hover:border-[#BFDBFE] hover:bg-[#F8FAFF]"
                )}
              >
                <span
                  className={cx(
                    "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                    active ? "bg-[#0B63F6] text-white" : "bg-[#EFF6FF] text-[#0B63F6]"
                  )}
                >
                  <Icon size={17} />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-slate-900">{p.title}</div>
                  <div className="truncate text-[11px] font-medium text-slate-500">{p.badge}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Product Cover + Overview Banner */}
      <section className="grid items-center gap-6 rounded-3xl border border-[#BFDBFE] bg-linear-to-br from-[#F4F8FF] via-white to-[#EFF6FF] p-5 sm:p-8 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-4">
          <Badge tone="info">{product.badge}</Badge>
          <h3 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{product.title}</h3>
          <p className="text-sm leading-relaxed text-slate-600 sm:text-base">{product.tagline}</p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#DBEAFE] bg-white p-3.5">
              <div className="label text-[#0B63F6]">{copy.whoForLabel}</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">{product.whoFor}</p>
            </div>
            <div className="rounded-xl border border-[#DBEAFE] bg-white p-3.5">
              <div className="label text-emerald-700">{copy.youNeedLabel}</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">{product.youNeed}</p>
            </div>
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate(product.targetTab)}
              className="btn-primary px-5 py-2.5 text-sm"
            >
              {product.ctaLabel} <ArrowRight size={15} />
            </button>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#BFDBFE] bg-white shadow-[0_20px_50px_-24px_rgba(11,99,246,0.24)]">
          <div className="aspect-video w-full overflow-hidden bg-[#F4F8FF]">
            <img
              src={product.coverImage}
              alt={product.coverAlt}
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 4 Illustrated Steps */}
      <div className="space-y-5">
        {product.steps.map((s) => (
          <Card key={`${product.id}-${s.step}`} className="border-slate-200/90 p-5 sm:p-6">
            <div className="grid items-center gap-6 lg:grid-cols-[1.15fr_1fr]">
              <div className="space-y-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="num grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#0B63F6] text-xs font-extrabold text-white">
                    {s.step}
                  </span>
                  <h4 className="text-lg font-extrabold text-slate-900">{s.title}</h4>
                </div>
                <p className="text-sm leading-relaxed text-slate-600">{s.summary}</p>
                <ul className="space-y-2">
                  {s.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-xs leading-relaxed text-slate-700 sm:text-sm">
                      <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#0B63F6]" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
                  <Lightbulb size={15} className="mt-0.5 shrink-0 text-amber-600" />
                  <span>
                    <strong className="font-bold">{copy.tipLabel}:</strong> {s.tip}
                  </span>
                </div>
              </div>

              <ProductStepVisual
                visualKey={s.visualKey}
                stepLabel={`${copy.stepPrefix} ${s.step}`}
                labels={copy.uiLabels}
                callouts={s.callouts}
              />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function ProductGuideModal({
  open,
  onClose,
  initialProduct,
  onOpenFullGuides,
}: {
  open: boolean;
  onClose: () => void;
  initialProduct: ProductGuideId;
  onOpenFullGuides?: () => void;
}) {
  const { locale } = useI18n();
  const copy = USER_GUIDES[locale] ?? USER_GUIDES.en;
  const [productId, setProductId] = useState<ProductGuideId>(initialProduct);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setProductId(initialProduct);
      setStepIdx(0);
    }
  }, [open, initialProduct]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const product = copy.products.find((p) => p.id === productId) ?? copy.products[0];
  const step = product.steps[stepIdx] ?? product.steps[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="fade-up flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[#BFDBFE] bg-white shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-[#F8FAFF] px-5 py-3.5">
          <div className="flex flex-1 flex-wrap items-center gap-1.5">
            {copy.products.map((p) => {
              const Icon = PRODUCT_ICONS[p.id];
              const active = p.id === productId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setProductId(p.id);
                    setStepIdx(0);
                  }}
                  className={cx(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition",
                    active
                      ? "bg-[#0B63F6] text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-[#BFDBFE] hover:text-[#0B63F6]"
                  )}
                >
                  <Icon size={12} /> {p.title}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-label="Close guide"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-slate-800"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Step Content */}
        <div className="overflow-y-auto p-5 sm:p-6">
          {/* Step Progress Tabs */}
          <div className="grid grid-cols-4 gap-2">
            {product.steps.map((s, idx) => (
              <button
                key={s.step}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={cx(
                  "rounded-xl border px-2.5 py-2 text-left transition",
                  idx === stepIdx
                    ? "border-[#0B63F6] bg-[#EFF6FF]"
                    : "border-slate-200 bg-white hover:border-[#BFDBFE]"
                )}
              >
                <div className={cx("num text-[10px] font-extrabold", idx === stepIdx ? "text-[#0B63F6]" : "text-slate-400")}>
                  {copy.stepPrefix} {s.step}
                </div>
                <div className="mt-0.5 truncate text-[11px] font-bold text-slate-800">{s.title}</div>
              </button>
            ))}
          </div>

          {/* Active Step Body + Visual */}
          <div className="mt-5 grid items-center gap-5 md:grid-cols-[1.05fr_1fr]">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#0B63F6] text-xs font-extrabold text-white">
                  {step.step}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">{step.title}</h3>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">{step.summary}</p>
              <ul className="space-y-2">
                {step.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2 text-xs leading-relaxed text-slate-700">
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#0B63F6]" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
                <Lightbulb size={14} className="mt-0.5 shrink-0 text-amber-600" />
                <span>
                  <strong>{copy.tipLabel}:</strong> {step.tip}
                </span>
              </div>
            </div>

            <ProductStepVisual
              visualKey={step.visualKey}
              stepLabel={`${copy.stepPrefix} ${step.step}`}
              labels={copy.uiLabels}
              callouts={step.callouts}
            />
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
          {onOpenFullGuides ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullGuides();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B63F6] hover:underline"
            >
              <BookOpen size={13} /> {copy.fullGuidesLinkLabel}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-40"
            >
              <ArrowLeft size={13} /> {copy.prevStep}
            </button>
            {stepIdx < product.steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(product.steps.length - 1, i + 1))}
                className="btn-primary px-3.5 py-1.5 text-xs"
              >
                {copy.nextStep} <ArrowRight size={13} />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="btn-primary px-3.5 py-1.5 text-xs"
              >
                {copy.uiLabels.confirmBtn}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
