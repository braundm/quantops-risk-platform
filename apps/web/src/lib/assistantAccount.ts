import type { RiskResult } from "../data/portfolioRiskApi";
import type { XtbAnalysis } from "../data/xtbApi";
import type { XtbAccount } from "./xtbAccounts";

function finite(raw: string | null): number | undefined {
  if (!raw?.trim()) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

/** Project only reviewed outputs for the currently selected account; never pass the broker book. */
export function summarizeAssistantAccount(account: XtbAccount, analysis: XtbAnalysis | null, result: RiskResult | null) {
  const positions = analysis && ["snapshot", "reconstructed"].includes(analysis.holdings_status)
    ? new Set(analysis.holdings.map(row => row.symbol)).size : undefined;
  const allocation = result?.before;
  const date = result?.valuation_date;
  const verified = result?.status === "complete" && allocation && date && allocation.risk.status === "ok";
  const largest = verified ? Object.entries(allocation.weights)
    .map(([symbol, raw]) => ({ symbol, weightPct: (finite(raw) ?? 0) * 100 }))
    .filter(row => row.weightPct > 0).sort((a, b) => b.weightPct - a.weightPct)[0] : undefined;
  const contributor = verified ? Object.entries(allocation.risk.risk_shares)
    .flatMap(([symbol, share]) => share !== null && Number.isFinite(share) && share > 0
      ? [{ symbol, sharePct: share * 100 }] : [])
    .sort((a, b) => b.sharePct - a.sharePct)[0] : undefined;
  return {
    id: account.id, label: account.label, positions, topHolding: largest,
    asOf: account.book.open_snapshot_at?.slice(0, 10),
    source: "Raport XTB zapisany w tym profilu",
    risk: verified ? {
      topContributor: contributor, varAmount: finite(allocation.var_amount),
      expectedShortfall: finite(allocation.es_amount), currency: result.base_currency, asOf: date,
      scope: result.asset_scope === "equities_only" ? "tylko analizowane akcje" : result.scope === "securities_only"
        ? "analizowane instrumenty, bez gotówki" : "analizowany rachunek",
    } : undefined,
  };
}
