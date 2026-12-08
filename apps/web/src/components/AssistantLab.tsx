import { useId, useState } from "react";
import {
  fixtureLabels, loadLab, runLabCase, saveLab,
  type LabCase, type LabFixture, type LabPolicy, type LabState,
} from "../lib/assistantLab";
import "../styles/assistantLab.css";

type Comparison = {
  test: LabCase;
  active: ReturnType<typeof runLabCase>;
  draft: ReturnType<typeof runLabCase>;
};

const policyDescription = (policy: LabPolicy) =>
  `${policy.detail === "brief" ? "Zwięzła" : "Z wyjaśnieniem"} · ${policy.suggestCheck ? "z następnym krokiem" : "bez następnego kroku"}`;

function CaseResult({ version, result }: { readonly version: string; readonly result: Comparison["active"] }) {
  return <div className="tw-lab-result">
    <h4>{version} <small>{result.passed === null ? "Ocena ręczna" : result.passed ? "Zaliczony" : "Niezaliczony"}</small></h4>
    <p>{result.answer}</p>
    {result.checks.length > 0 && <ul>{result.checks.map((check, index) =>
      <li key={index}>{check.passed ? "OK" : "Brak zgodności"} · {check.label}</li>
    )}</ul>}
  </div>;
}

export function AssistantLab({ profileId }: { readonly profileId: string }) {
  const heading = useId();
  const [state, setState] = useState(() => loadLab(profileId));
  const [selectedId, setSelectedId] = useState(() => state.cases[0]?.id ?? "");
  const [results, setResults] = useState<Comparison[] | null>(null);
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState(false);
  const selected = state.cases.find(test => test.id === selectedId);
  const changed = state.active.policy.detail !== state.draft.detail || state.active.policy.suggestCheck !== state.draft.suggestCheck;
  const regressions = results?.filter(row => row.active.passed === true && row.draft.passed === false).length ?? 0;
  const improvements = results?.filter(row => row.active.passed === false && row.draft.passed === true).length ?? 0;
  const graded = results?.filter(row => row.draft.passed !== null).length ?? 0;
  const activePassed = results?.filter(row => row.active.passed === true).length ?? 0;
  const draftPassed = results?.filter(row => row.draft.passed === true).length ?? 0;

  function update(next: LabState, message = "") {
    try { saveLab(profileId, next); setStorageError(false); }
    catch {
      setStorageError(true);
      setNotice("");
      return;
    }
    setState(next);
    setResults(null);
    setNotice(message);
  }
  function editCase(partial: Partial<LabCase>) {
    update({ ...state, cases: state.cases.map(test => test.id === selectedId ? { ...test, ...partial } : test) });
  }
  function addCase() {
    const id = crypto.randomUUID();
    update({ ...state, cases: [...state.cases, { id, fixture: "balanced", question: "", required: "", forbidden: "", reference: "" }] });
    setSelectedId(id);
  }
  function compare() {
    setResults(state.cases.filter(test => test.question.trim()).map(test => ({
      test, active: runLabCase(test, state.active.policy), draft: runLabCase(test, state.draft),
    })));
    setNotice("");
  }
  function publish() {
    if (!changed || !graded || regressions) return;
    const number = Math.max(state.active.number, state.previous?.number ?? 0) + 1;
    update({ ...state, active: { number, policy: { ...state.draft } }, previous: state.active }, `Włączono wersję ${number} dla tego profilu.`);
  }
  function rollback() {
    if (!state.previous) return;
    update({ ...state, active: state.previous, previous: state.active, draft: state.active.policy },
      `Przywrócono wersję ${state.previous.number}.`);
  }

  return <section className="iv-panel tw-lab" id="assistant-lab" aria-labelledby={heading}>
    <header className="tw-lab-header">
      <div><p className="iv-eyebrow">USTAWIENIA ASYSTENTA</p><h2 id={heading}>Laboratorium asystenta</h2></div>
      <span className="tw-lab-tag">DANE SYNTETYCZNE</span>
    </header>
    <p>Porównuj zasady odpowiedzi na fikcyjnych danych. Ustawienia są zapisywane lokalnie dla tego profilu, bez wywołań OpenAI i bez trenowania modelu.</p>
    <details className="tw-lab-help"><summary>Jak odczytać wyniki?</summary>
      <p>Wersja aktywna i szkic odpowiadają na te same pytania przez lokalne reguły. Automatyczny test sprawdza obecność wskazanych fraz, nie znaczenie całej odpowiedzi. Odpowiedź wzorcową porównujesz ręcznie. Bez zmian w pytaniu i kryteriach test zawsze daje ten sam wynik.</p>
      <p>Profil nie stanowi zabezpieczenia serwerowego. Nie zapisuj tu danych osobowych, prawdziwych pozycji ani kluczy API.</p>
    </details>
    <div className="tw-lab-policies">
      <div className="tw-lab-card"><h3>Aktywna · v{state.active.number}</h3><p>{policyDescription(state.active.policy)}</p>
        <button type="button" className="iv-button" onClick={rollback} disabled={!state.previous}>Przywróć poprzednią wersję</button></div>
      <div className="tw-lab-card"><h3>Wersja robocza</h3>
        <label>Poziom wyjaśnienia<select value={state.draft.detail} onChange={event => update({
          ...state, draft: { ...state.draft, detail: event.target.value as LabPolicy["detail"] },
        })}><option value="brief">Zwięzła</option><option value="explained">Z wyjaśnieniem</option></select></label>
        <label className="tw-lab-check"><input type="checkbox" checked={state.draft.suggestCheck} onChange={event => update({
          ...state, draft: { ...state.draft, suggestCheck: event.target.checked },
        })} /> Pokaż następny krok</label>
        <button type="button" className="iv-button" disabled={!changed || !graded || regressions > 0} onClick={publish}>Włącz lokalnie</button>
        <small>Zmieniony szkic musi przejść porównanie bez regresji.</small>
      </div>
    </div>

    <div className="tw-lab-card tw-lab-cases">
      <h3>Przypadki testowe · {state.cases.length}/20</h3>
      <div className="tw-lab-case-toolbar">
        <label>Przypadek<select value={selected ? selectedId : ""} onChange={event => setSelectedId(event.target.value)}>
          {!selected && <option value="">Wybierz przypadek</option>}
          {state.cases.map((test, index) => <option key={test.id} value={test.id}>{index + 1}. {test.question.slice(0, 70) || "Nowe pytanie"}</option>)}
        </select></label>
        <button type="button" className="iv-button" onClick={addCase} disabled={state.cases.length >= 20}>Dodaj przypadek</button>
      </div>
      {selected && <>
        <div className="tw-lab-controls">
          <label>Pytanie<input maxLength={300} value={selected.question} onChange={event => editCase({ question: event.target.value })} /></label>
          <label>Przykładowy portfel<select value={selected.fixture} onChange={event => editCase({ fixture: event.target.value as LabFixture })}>
            {Object.entries(fixtureLabels).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select></label>
          <label>Frazy wymagane (jedna na wiersz)<textarea rows={2} maxLength={500} value={selected.required} onChange={event => editCase({ required: event.target.value })} /></label>
          <label>Frazy niedozwolone (jedna na wiersz)<textarea rows={2} maxLength={500} value={selected.forbidden} onChange={event => editCase({ forbidden: event.target.value })} /></label>
          <label className="tw-lab-reference">Odpowiedź wzorcowa (ocena ręczna)<textarea rows={2} maxLength={700} value={selected.reference} onChange={event => editCase({ reference: event.target.value })} /></label>
        </div>
        <button type="button" className="iv-button" onClick={() => {
          const cases = state.cases.filter(test => test.id !== selectedId);
          update({ ...state, cases });
          setSelectedId(cases[0]?.id ?? "");
        }}>Usuń wybrany przypadek</button>
      </>}
    </div>
    <button type="button" className="iv-button iv-primary" onClick={compare} disabled={!state.cases.some(test => test.question.trim())}>Uruchom porównanie</button>
    {storageError && <p role="alert">Nie można zapisać ustawień w tej przeglądarce.</p>}
    {notice && <p role="status">{notice}</p>}
    {results && <section className="tw-lab-results" aria-label="Wyniki porównania">
      <h3>Wyniki porównania</h3>
      <p role="status">Aktywna: {activePassed}/{graded} · Robocza: {draftPassed}/{graded} · Poprawy: {improvements} · Regresje: {regressions}</p>
      {results.map(({ test, active, draft }) => <details key={test.id} className="tw-lab-case-result">
        <summary>{test.question} <small>{active.passed === false && draft.passed === true ? "Poprawa" : active.passed === true && draft.passed === false ? "Regresja" : "Bez zmiany oceny"}</small></summary>
        <p>Próbka: {fixtureLabels[test.fixture]}</p>
        <div className="tw-lab-policies"><CaseResult version={`Aktywna · v${state.active.number}`} result={active} /><CaseResult version="Robocza" result={draft} /></div>
        {test.reference && <p><strong>Wzorzec do oceny ręcznej:</strong> {test.reference}</p>}
      </details>)}
    </section>}
  </section>;
}
