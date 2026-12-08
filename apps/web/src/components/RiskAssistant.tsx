import { useState, type FormEvent } from "react";

import "./riskAssistant.css";

interface BriefResponse {
  id: string;
  provider: "deterministic-risk-brief-v1" | "openai-compatible-v1";
  brief: {
    answer_type: string;
    summary: string;
    main_factors: { statement: string; evidence_ids: string[] }[];
    uncertainties: { statement: string; evidence_ids: string[] }[];
    recommended_checks: string[];
    refusal: { safe_alternative: string } | null;
  };
  evidence: { evidence_id: string; title: string; source_timestamp: string }[];
  trace: { fallback_used: boolean };
}

interface Exchange { question: string; result: BriefResponse }

const prompt = "Explain the latest portfolio risk and its main factors.";

export function RiskAssistant({ portfolioId }: { readonly portfolioId: string }) {
  const [question, setQuestion] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<Exchange[]>([]);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitted = question.trim();
    if (busy || !submitted) return;
    setBusy(true);
    setError("");
    try {
      const requestId = globalThis.crypto?.randomUUID?.() ?? `brief-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const headers = { "Content-Type": "application/json", "Idempotency-Key": requestId,
        "X-QuantOps-Demo-Token": token.trim() || "replace-with-a-local-random-token" };
      const response = await fetch(`/api/v1/portfolios/${encodeURIComponent(portfolioId)}/risk-briefs`, {
        method: "POST",
        headers,
        body: JSON.stringify({ question: submitted }),
        signal: AbortSignal.timeout(25_000),
      });
      if (response.status === 401) throw new Error("Enter the Tangwesta access token and retry.");
      if (response.status === 429) throw new Error("Too many requests. Wait a minute and retry.");
      if (!response.ok) throw new Error("Could not generate a brief. Check that the Tangwesta API is running.");
      const result = await response.json() as BriefResponse;
      setHistory((previous) => [...previous.slice(-9), { question: submitted, result }]);
      setQuestion("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The assistant is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="brief-panel risk-assistant" aria-labelledby="risk-assistant-title">
      <p className="panel-kicker">Synthetic portfolio · Read only</p>
      <h2 id="risk-assistant-title">Tangwesta risk assistant</h2>
      <p>Ask in English about risk, concentration, or data quality. Each question is evaluated independently. When OpenAI is enabled, your question and relevant synthetic evidence are sent to its API. Do not enter personal information or API keys.</p>
      {history.length > 0 && <ol className="risk-assistant-history" aria-label="Recent questions and answers">
        {history.map(({ question: asked, result }) => (
          <li key={result.id}>
            <p><strong>You:</strong> {asked}</p>
            <article aria-label="Assistant answer">
              <p className="panel-kicker">{result.brief.answer_type === "refusal"
                ? "Scope check"
                : result.provider === "openai-compatible-v1" ? "OpenAI · validated"
                : result.trace.fallback_used ? "Deterministic fallback" : "Deterministic demo"}</p>
              <p>{result.brief.summary}</p>
              {result.brief.refusal && <p>{result.brief.refusal.safe_alternative}</p>}
              {[...result.brief.main_factors, ...result.brief.uncertainties].map((factor, index) => (
                <p key={index}>{factor.statement} {factor.evidence_ids.map((id) => {
                  const position = result.evidence.findIndex((evidence) => evidence.evidence_id === id);
                  return position < 0 ? null : <a key={id} href={`#brief-${result.id}-evidence-${position}`} aria-label={`Evidence ${position + 1}`}> [{position + 1}]</a>;
                })}</p>
              ))}
              {result.brief.recommended_checks.length > 0 && <ul>{result.brief.recommended_checks.map((check, index) => <li key={index}>{check}</li>)}</ul>}
              {result.evidence.length > 0 && <ol aria-label="Sources">{result.evidence.map((evidence, index) => (
                <li key={evidence.evidence_id} id={`brief-${result.id}-evidence-${index}`}>{evidence.title} · synthetic</li>
              ))}</ol>}
            </article>
          </li>
        ))}
      </ol>}
      <form onSubmit={(event) => { void ask(event); }} className="risk-assistant-form">
        <label htmlFor="risk-assistant-question">Your question</label>
        <textarea id="risk-assistant-question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={prompt} maxLength={1000} rows={2} disabled={busy} required />
        <details>
          <summary>Tangwesta access token (for a configured server)</summary>
          <label htmlFor="risk-assistant-token">Tangwesta access token, not your OpenAI key</label>
          <input id="risk-assistant-token" type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} disabled={busy} />
        </details>
        <div className="risk-assistant-actions">
          <button type="button" className="button" disabled={busy} onClick={() => setQuestion(prompt)}>Use an example</button>
          <button type="submit" className="button button-primary" disabled={busy || !question.trim()}>Ask assistant</button>
        </div>
      </form>
      {busy && <p role="status">Analyzing the synthetic portfolio…</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
