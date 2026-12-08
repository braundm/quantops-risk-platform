import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AssistantDock } from "../src/components/AssistantDock";
import { answerSelectedAccount } from "../src/lib/assistantDock";

const account = {
  id: "current",
  label: "Rachunek bieżący",
  positions: 5,
  risk: {
    topContributor: { symbol: "PRIVATE", sharePct: 47.15 },
    varAmount: 381,
    currency: "PLN",
    scope: "same papiery wartościowe",
    asOf: "2026-12-07",
  },
};

beforeEach(() => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: function(this: HTMLDialogElement) { this.setAttribute("open", ""); } },
    close: { configurable: true, value: function(this: HTMLDialogElement) { this.removeAttribute("open"); this.dispatchEvent(new Event("close")); } },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Tangwesta assistant dock", () => {
  it("uses validated volatility and VaR without claiming contribution to VaR", () => {
    expect(answerSelectedAccount("Co najbardziej podbija moje ryzyko?", account)).toEqual({
      text: "Największy wkład do historycznej zmienności ma PRIVATE: 47,15%. To nie jest wkład do VaR ani prognoza.",
      source: "Analiza ryzyka · same papiery wartościowe · 2026-12-07",
    });
    expect(answerSelectedAccount("Podaj VaR", account).text).toContain("381 PLN");
    expect(answerSelectedAccount("Podaj VaR", { id: "empty", label: "Pusty" }).text).toContain("Nie mam odpowiedniego wyniku");
  });

  it("keeps answers local and destroys the transcript on account switch", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { rerender } = render(<AssistantDock profileId="p1" account={account} />);
    fireEvent.click(screen.getByRole("button", { name: "Asystent" }));
    let panel = screen.getByRole("dialog", { name: "Rachunek bieżący" });
    fireEvent.change(within(panel).getByLabelText("Twoje pytanie"), { target: { value: "Co najbardziej podbija moje ryzyko?" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Zapytaj" }));
    expect(within(panel).getByText(/historycznej zmienności ma PRIVATE/)).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();

    rerender(<AssistantDock profileId="p1" account={{ id: "other", label: "Drugi rachunek" }} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Asystent" }));
    panel = screen.getByRole("dialog", { name: "Drugi rachunek" });
    expect(within(panel).queryByText(/PRIVATE/)).toBeNull();
  });

  it("answers on synthetic data without a server", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<AssistantDock />);
    fireEvent.click(screen.getByRole("button", { name: "Asystent" }));
    const panel = screen.getByRole("dialog", { name: "Portfel demonstracyjny" });
    fireEvent.change(within(panel).getByLabelText("Twoje pytanie"), { target: { value: "Jakie jest VaR?" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Zapytaj" }));
    expect(within(panel).getByRole("article", { name: "Odpowiedź asystenta" })).toHaveTextContent(/LAB-SYN-01/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
