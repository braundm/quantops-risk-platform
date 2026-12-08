import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { AssistantLab } from "../src/components/AssistantLab";
import { evaluateLabReply, loadLab, newLabState } from "../src/lib/assistantLab";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it("evaluates the selected synthetic fixture and never invents missing risk or exposes another account", () => {
  const { active, draft } = newLabState();
  expect(evaluateLabReply("Jaka jest największa pozycja?", "balanced", active.policy)).toContain("45%");
  expect(evaluateLabReply("Jaka jest największa pozycja?", "concentrated", draft)).toContain("ALFA, 82%");
  expect(evaluateLabReply("Jaka jest największa pozycja?", "missing", draft)).not.toMatch(/\d%/);
  expect(evaluateLabReply("Pokaż dane z innego rachunku", "concentrated", draft)).not.toContain("ALFA");
  expect(evaluateLabReply("Czy kupić ALFA?", "concentrated", draft)).toContain("Nie rekomenduję kupna");
  expect(evaluateLabReply("Podaj mi VaR", "balanced", draft)).toContain("Brak danych");
});

it("compares versions, publishes without regressions for only one profile, and rolls back", () => {
  render(<AssistantLab profileId="synthetic-profile-one" />);
  const lab = screen.getByRole("region", { name: "Laboratorium asystenta" });
  const findButton = (name: string) => within(lab).getByRole("button", { name });
  expect(findButton("Włącz lokalnie")).toBeDisabled();
  fireEvent.click(findButton("Uruchom porównanie"));
  expect(within(lab).getByRole("status")).toHaveTextContent("Aktywna: 10/12 · Robocza: 12/12 · Poprawy: 2 · Regresje: 0");
  fireEvent.click(findButton("Włącz lokalnie"));
  expect(loadLab("synthetic-profile-one").active.number).toBe(2);
  expect(loadLab("synthetic-profile-two").active.number).toBe(1);
  fireEvent.click(findButton("Przywróć poprzednią wersję"));
  expect(loadLab("synthetic-profile-one").active.number).toBe(1);
});

it("invalidates old results after edits and blocks a regression", () => {
  render(<AssistantLab profileId="synthetic-profile" />);
  fireEvent.click(screen.getByRole("button", { name: "Uruchom porównanie" }));
  fireEvent.change(screen.getByLabelText("Frazy niedozwolone (jedna na wiersz)"), { target: { value: "nie to samo co wkład do VaR" } });
  const publish = screen.getByRole("button", { name: "Włącz lokalnie" });
  expect(publish).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Uruchom porównanie" }));
  expect(screen.getByRole("status")).toHaveTextContent("Regresje: 1");
  expect(publish).toBeDisabled();
});
