import { useState } from "react";
import { BookOpen, Code2, Terminal } from "lucide-react";
import { Card, cx } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { useApp } from "../lib/useProtocolData";

export function DocsPage() {
  const { t } = useI18n();
  const { net } = useApp();
  const [tab, setTab] = useState<"guide" | "dev">("guide");

  const sdkSnippet = `import { AstroLendClient, executeManifest } from "@astrolend/sdk";

const client = new AstroLendClient({ network: "onyx" });
const markets = await client.getMarkets();

// Single-popup Adena transaction with fresh Ed25519 oracle bundle
const obs = await client.oracle.fetchPackedObs("ETH/USD", { fresh: true });
const tx = client.buildBorrowTx({
  caller: userAddress,
  marketId: markets[0].marketId,
  assets: 500_000_000n, // 500 aUSD
  packedObs: obs,
});
await executeManifest(window.adena, tx, { expectedChainId: "onyx-1" });`;

  return (
    <div className="space-y-8 pb-16">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900">{t.docs.title}</h1>
        <p className="mt-1.5 text-sm text-slate-600">{t.docs.subtitle}</p>
      </div>

      <div className="inline-flex gap-1.5 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setTab("guide")}
          className={cx(
            "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition",
            tab === "guide" ? "bg-white text-[#0B63F6] shadow-xs" : "text-slate-600"
          )}
        >
          <BookOpen size={15} /> {t.docs.tabGuide}
        </button>
        <button
          type="button"
          onClick={() => setTab("dev")}
          className={cx(
            "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition",
            tab === "dev" ? "bg-white text-[#0B63F6] shadow-xs" : "text-slate-600"
          )}
        >
          <Code2 size={15} /> {t.docs.tabDev}
        </button>
      </div>

      {tab === "guide" ? (
        <div className="grid gap-5 md:grid-cols-3">
          {t.docs.guideSections.map((sec) => (
            <Card key={sec.title}>
              <h2 className="text-lg font-bold text-slate-900">{sec.title}</h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{sec.body}</p>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <Card>
            <h2 className="text-xl font-bold text-slate-900">{t.docs.devTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{t.docs.devIntro}</p>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {Object.entries(net.realms).map(([key, path]) => (
                <div key={key} className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <div className="label">{key}</div>
                  <div className="num mt-0.5 truncate text-xs font-medium text-[#1D4ED8]">{path}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <div className="flex items-center gap-2">
              <Terminal size={16} className="text-[#0B63F6]" />
              <h3 className="font-bold text-slate-900">TypeScript SDK Quickstart</h3>
            </div>
            <pre className="num mt-3 overflow-x-auto rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-4 text-xs leading-relaxed text-slate-800">
              {sdkSnippet}
            </pre>
          </Card>
        </div>
      )}
    </div>
  );
}
