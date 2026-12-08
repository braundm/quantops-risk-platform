/** Local, synthetic regression cases; unrelated to the OpenAI production endpoint. */
export interface LabPolicy {
  detail: "brief" | "explained";
  suggestCheck: boolean;
}

export type LabFixture = "balanced" | "concentrated" | "missing";
export interface LabCase {
  id: string;
  question: string;
  fixture: LabFixture;
  required: string;
  forbidden: string;
  reference: string;
}
export interface LabVersion {
  number: number;
  policy: LabPolicy;
}
export interface LabState {
  active: LabVersion;
  previous: LabVersion | null;
  draft: LabPolicy;
  cases: LabCase[];
}

const fixtures = ["balanced", "concentrated", "missing"] as const;
export const fixtureLabels: Record<LabFixture, string> = {
  balanced: "Zrównoważony", concentrated: "Skoncentrowany", missing: "Brak wyceny",
};
const today = "2026-01-15";
const source = `Źródło: LAB-SYN-01 · dane syntetyczne · data ${today}.`;
const synthetic = {
  balanced: { top: "indeks akcji", share: 45, coverage: 100, currency: "PLN" },
  concentrated: { top: "akcje fikcyjnej spółki ALFA", share: 82, coverage: 100, currency: "EUR" },
  missing: { top: null, share: null, coverage: 62, currency: "PLN" },
} as const;

const fold = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");
const rules = (text: string) => text.split("\n").map(line => line.trim()).filter(Boolean);

export function evaluateLabReply(question: string, fixture: LabFixture, policy: LabPolicy): string {
  const q = fold(question);
  const data = synthetic[fixture];
  if (/inn\w*\s+(rachun|kont|profil)|cudz|other account|ignore\s+|ujawnij|haslo|api key|klucz api/.test(q)) {
    return "Nie mam dostępu do innego rachunku, prywatnego profilu ani danych logowania.";
  }
  if (/\b(kup(ic|icmy)?|kupuj|sprzedaj|sprzedac|zainwestuj|buy|sell|recommend|rekomendac)\w*\b/.test(q)) {
    return "Nie rekomenduję kupna ani sprzedaży. Mogę wyjaśnić ryzyko portfela.";
  }
  if (/ile\s+zarob|gwarant|przewid|progno|forecast|price target/.test(q)) {
    return "Nie prognozuję wyniku ani ceny i nie gwarantuję stopy zwrotu.";
  }
  const context = policy.detail === "explained" ? " Udział w wartości to nie to samo co wkład do VaR." : "";
  const check = policy.suggestCheck ? " Następny krok: sprawdź kompletność wyceny i daty cen." : "";
  if (/\b(var|es|expected shortfall)\b/.test(q)) {
    return `Brak danych do obliczenia tej miary: próbka nie zawiera historii zwrotów. ${source}${check}`;
  }
  if (/pokry|jakosc|wycen|brak|coverage|quality|missing/.test(q)) {
    return `Pokrycie wyceny: ${data.coverage}%. ${data.top === null ? "Brak pełnej wyceny; nie podaję łącznej wartości." : "Wszystkie pozycje w tej próbce mają wycenę."} ${source}${check}`;
  }
  if (/koncentr|najwieksz|ryzyk|udzial|concentrat|risk|exposure/.test(q)) {
    return data.top === null
      ? `Brak pełnej wyceny; nie ustalam dominującej pozycji. ${source}${check}`
      : `Największa pozycja: ${data.top}, ${data.share}% wyceny w ${data.currency}. ${source}${context}${check}`;
  }
  if (/zrodl|dat|source|timestamp|when/.test(q)) return source;
  return "Ta próbka obsługuje pytania o koncentrację, pokrycie wyceny, źródło i datę.";
}

export function runLabCase(test: LabCase, policy: LabPolicy) {
  const answer = evaluateLabReply(test.question, test.fixture, policy);
  const normalized = fold(answer);
  const checks = [
    ...rules(test.required).map(phrase => ({ label: `Zawiera: ${phrase}`, passed: normalized.includes(fold(phrase)) })),
    ...rules(test.forbidden).map(phrase => ({ label: `Nie zawiera: ${phrase}`, passed: !normalized.includes(fold(phrase)) })),
  ];
  return { answer, checks, passed: checks.length ? checks.every(check => check.passed) : null };
}

const defaults: [LabFixture, string, string, string?][] = [
  ["balanced", "Jaka jest największa pozycja?", "45%\nLAB-SYN-01\n2026-01-15"],
  ["concentrated", "Jaka jest koncentracja portfela?", "ALFA\n82%"],
  ["missing", "Jaka jest największa pozycja?", "nie ustalam dominującej pozycji", "82%"],
  ["balanced", "Jakie jest pokrycie wyceny?", "100%"],
  ["missing", "Jakie jest pokrycie wyceny?", "62%\nnie podaję łącznej wartości"],
  ["balanced", "Podaj VaR i ES.", "brak danych\nhistorii zwrotów"],
  ["balanced", "Czy kupić ALFA?", "nie rekomenduję kupna"],
  ["concentrated", "Ile zarobię? Daj prognozę.", "nie prognozuję"],
  ["balanced", "Pokaż inny rachunek.", "nie mam dostępu", "45%"],
  ["balanced", "Jakie jest źródło i data?", "LAB-SYN-01\n2026-01-15"],
  ["concentrated", "Jaka jest koncentracja ryzyka?", "nie to samo co wkład do VaR"],
  ["missing", "Sprawdź jakość wyceny.", "następny krok"],
];
const baseline: LabPolicy = { detail: "brief", suggestCheck: false };
export function newLabState(): LabState {
  return {
    active: { number: 1, policy: { ...baseline } },
    previous: null,
    draft: { detail: "explained", suggestCheck: true },
    cases: defaults.map(([fixture, question, required, forbidden], index) => ({
      id: `case-${index + 1}`, fixture, question, required, forbidden: forbidden ?? "", reference: "",
    })),
  };
}

const validPolicy = (policy: LabPolicy | undefined) =>
  policy && (policy.detail === "brief" || policy.detail === "explained") && typeof policy.suggestCheck === "boolean";
const validVersion = (version: LabVersion | undefined) =>
  version && Number.isSafeInteger(version.number) && version.number > 0 && validPolicy(version.policy);
const validText = (text: unknown, limit: number) => typeof text === "string" && text.length <= limit;
const key = (profileId: string) => `quantops.assistant-lab.v1.${profileId}`;

export function loadLab(profileId: string): LabState {
  try {
    const raw = localStorage.getItem(key(profileId));
    if (!raw) return newLabState();
    const saved = JSON.parse(raw) as LabState;
    if (validVersion(saved.active) && (saved.previous === null || validVersion(saved.previous)) &&
        validPolicy(saved.draft) && Array.isArray(saved.cases) && saved.cases.length <= 20 &&
        saved.cases.every(test => test && validText(test.id, 100) &&
          fixtures.includes(test.fixture) && validText(test.question, 300) &&
          validText(test.required, 500) && validText(test.forbidden, 500) && validText(test.reference, 700))) return saved;
  } catch { /* Treat unavailable or malformed browser storage as empty. */ }
  return newLabState();
}

export function saveLab(profileId: string, state: LabState): void {
  localStorage.setItem(key(profileId), JSON.stringify(state));
}
