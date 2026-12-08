import { useId, useRef, useState, type FormEvent } from "react";

import { answerSelectedAccount, type AssistantAccountSummary, type DockAnswer } from "../lib/assistantDock";
import { evaluateLabReply, loadLab, newLabState } from "../lib/assistantLab";
import "../styles/assistantDock.css";

export type { AssistantAccountSummary } from "../lib/assistantDock";

interface DockProps {
  account?: AssistantAccountSummary;
  profileId?: string;
  allowServer?: boolean;
}

interface Turn {
  id: number;
  question: string;
  answer: DockAnswer;
}

function DockConversation({ account, profileId, allowServer }: DockProps) {
  const [history, setHistory] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const transcript = useRef<HTMLOListElement>(null);
  const sequence = useRef(0);
  const id = useId();
  const prompt = account ? "Co najbardziej podbija moje ryzyko?" : "Co podbija ryzyko przykładowego portfela?";

  function show() {
    dialog.current?.showModal();
    setOpen(true);
    input.current?.focus();
  }

  function handleClose() {
    setOpen(false);
    launcher.current?.focus();
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = draft.trim();
    if (!question) return;
    let policy = newLabState().active.policy;
    if (profileId) {
      try { policy = loadLab(profileId).active.policy; }
      catch { /* The baseline still works when browser storage is unavailable. */ }
    }
    const answer: DockAnswer = account
      ? answerSelectedAccount(question, account)
      : { text: evaluateLabReply(question, "balanced", policy) };
    if (account && answer.source && policy.detail === "explained") {
      answer.text += " Odpowiadam tylko na podstawie danych z wybranego rachunku dostępnych w tym panelu.";
    }
    if (account && answer.source && policy.suggestCheck) {
      answer.text += " Następny krok: sprawdź zakres i datę danych w sekcji Analiza ryzyka.";
    }
    const turn = { id: sequence.current++, question, answer };
    setHistory((previous) => [...previous.slice(-19), turn]);
    setDraft("");
    requestAnimationFrame(() => { if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight; });
  }

  return (
    <>
      <button ref={launcher} type="button" className="tw-ad-launch" aria-haspopup="dialog"
        aria-expanded={open} aria-controls={`tw-ad-panel-${id}`} onClick={show}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.3-3.1A7.5 7.5 0 1 1 20 11.5Z" />
          <path d="M9 11.5h7m-7 3h4" />
        </svg>
        Asystent
      </button>
      <dialog ref={dialog} id={`tw-ad-panel-${id}`} className="tw-ad-panel" aria-labelledby={`tw-ad-title-${id}`} onClose={handleClose}>
        <header className="tw-ad-top">
          <div><p>TANGWESTA · ASYSTENT PORTFELA</p><h2 id={`tw-ad-title-${id}`}>{account?.label ?? "Portfel demonstracyjny"}</h2></div>
          <button type="button" className="tw-ad-close" aria-label="Zamknij asystenta" onClick={() => dialog.current?.close()}>×</button>
        </header>
        <p className="tw-ad-scope">{account ? "Wybrany rachunek · odpowiedzi lokalne. Dane nie są wysyłane do OpenAI." : "Próbka laboratorium · dane syntetyczne. Bez dostępu do Twoich rachunków."}</p>
        <ol className="tw-ad-transcript" ref={transcript} role="log" aria-live="polite" aria-label="Rozmowa z asystentem">
          {!history.length && <li className="tw-ad-reply"><p>{account ? "Zapytaj o ekspozycję, wyniki analizy lub datę danych tego rachunku." : "Zapytaj o koncentrację lub jakość danych przykładowego portfela."}</p>
            <button type="button" className="tw-ad-example" onClick={() => { setDraft(prompt); input.current?.focus(); }}>{prompt}</button></li>}
          {history.map(({ id: turnId, question, answer }) => <li className="tw-ad-exchange" key={turnId}>
            <p className="tw-ad-question"><strong>Ty</strong><br />{question}</p>
            <article className="tw-ad-reply" aria-label="Odpowiedź asystenta">
              <p>{answer.text}</p>
              {answer.source && <small>Źródło: {answer.source}</small>}
            </article>
          </li>)}
        </ol>
        <form className="tw-ad-form" onSubmit={send}>
          <label htmlFor={`tw-ad-input-${id}`}>Twoje pytanie</label>
          <div>
            <textarea ref={input} id={`tw-ad-input-${id}`} value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1000} rows={2} required />
            <button type="submit" disabled={!draft.trim()}>Zapytaj</button>
          </div>
          {allowServer && <a href="/evidence#risk-assistant-title">Tryb serwerowy · tylko dane demo</a>}
        </form>
      </dialog>
    </>
  );
}

export function AssistantDock(props: DockProps) {
  // Reset the draft, transcript, and dialog when either account or profile changes.
  return <DockConversation key={JSON.stringify([props.profileId, props.account?.id])} {...props} />;
}
