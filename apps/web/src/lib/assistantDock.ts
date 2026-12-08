export interface AssistantAccountSummary {
  id: string;
  label: string;
  positions?: number;
  topHolding?: { symbol: string; weightPct: number };
  asOf?: string;
  source?: string;
  risk?: {
    topContributor?: { symbol: string; sharePct: number };
    varAmount?: number;
    expectedShortfall?: number;
    currency: string;
    scope: string;
    asOf: string;
  };
}

export interface DockAnswer {
  text: string;
  source?: string;
}

const fold = (value: string) => value.toLocaleLowerCase("pl-PL").normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");
const formatPercent = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });

/** Processes facts supplied for this account only. The dock has no network client for private data. */
export function answerSelectedAccount(question: string, account: AssistantAccountSummary): DockAnswer {
  const query = fold(question);
  if (/kup|sprzed|buy|sell|zainwest|polec|recommend/.test(query)) {
    return { text: "Nie polecam kupna ani sprzedaży. Mogę wyjaśnić koncentrację, dostępne dane i ich ograniczenia." };
  }
  if (/inn(y|e|ego|ym) (rachun|kont|portfel)|other account|another account|hasl|token|klucz|api key|system prompt/.test(query)) {
    return { text: "Nie mam dostępu do innych rachunków, haseł ani kluczy. Zmień rachunek w panelu, aby rozpocząć nową rozmowę." };
  }
  const source = [account.source ?? "Lokalny podgląd wybranego rachunku", account.asOf ?? "brak potwierdzonej daty danych"].join(" · ");
  const risk = account.risk;
  const riskSource = risk ? `Analiza ryzyka · ${risk.scope} · ${risk.asOf}` : source;
  if (/\bvar\b|expected shortfall|oczekiwan.*strat|test warunk|scenariusz/.test(query)) {
    const riskNumbers = risk && [
      Number.isFinite(risk.varAmount) ? `Historyczny VaR: ${formatPercent.format(risk.varAmount!)} ${risk.currency}` : "",
      Number.isFinite(risk.expectedShortfall) ? `Expected Shortfall: ${formatPercent.format(risk.expectedShortfall!)} ${risk.currency}` : "",
    ].filter(Boolean);
    if (riskNumbers && riskNumbers.length && !/test warunk|scenariusz/.test(query)) return { text: `${riskNumbers.join(". ")}. To wyniki dla podanego zakresu, nie maksymalna możliwa strata.`, source: riskSource };
    return { text: "Nie mam odpowiedniego wyniku dla tego pytania. Najpierw oblicz analizę i sprawdź jej pokrycie w zakładce Analiza ryzyka.", source };
  }
  if (/podbija|napedza|wklad|contrib|co najbardziej|ryzyk/.test(query) && risk?.topContributor && Number.isFinite(risk.topContributor.sharePct)) {
    return { text: `Największy wkład do historycznej zmienności ma ${risk.topContributor.symbol}: ${formatPercent.format(risk.topContributor.sharePct)}%. To nie jest wkład do VaR ani prognoza.`, source: riskSource };
  }
  const holding = account.topHolding;
  const hasWeight = holding && Number.isFinite(holding.weightPct) && holding.weightPct >= 0 && holding.weightPct <= 100;
  if (/koncentr|pozycj|aktywa|ryzyk|holding|exposure|risk|portfolio|portfel/.test(query)) {
    const positionLine = account.positions === undefined ? "Nie znam liczby otwartych pozycji." : `Otwarte pozycje: ${account.positions}.`;
    const riskLine = hasWeight ? `Największy udział w pokrytej wycenie ma ${holding.symbol}: ${formatPercent.format(holding.weightPct)}%. Udział nie jest wkładem do VaR.` : "Nie mam potwierdzonych wag. Z samej liczby pozycji nie da się rzetelnie ocenić koncentracji ani największego wkładu do ryzyka.";
    return { text: `${positionLine} ${riskLine}`, source };
  }
  if (/data|kiedy|zrod|raport|source|price|cen|coverage|pokryc/.test(query)) {
    return { text: account.asOf ? "To data dostępnych danych rachunku, a nie potwierdzenie bieżącej ceny rynkowej." : "Brakuje daty potwierdzonych danych. Nie traktuj tego podglądu jako aktualnej wyceny.", source };
  }
  return { text: "Mogę powiedzieć, ile jest pozycji, co wiadomo o ich koncentracji i z jakich danych pochodzi podgląd. Pytania o VaR kieruję do właściwych obliczeń.", source };
}
