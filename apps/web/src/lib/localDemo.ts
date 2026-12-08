import seed from "../data/localDemo.json";
import { readStockUsers, writeStockUsers, type StockUser } from "./stockUsers";
import { readXtbAccounts, xtbKey } from "./xtbAccounts";

/** Browser-local test profiles. The hosted static preview can seed only the empty demo profile. */
export function seedLocalDemoAccounts(): void {
  if (import.meta.env.VITE_TANGWESTA_STATIC_DEMO === "1") {
    const registry = readStockUsers();
    const id = "0178e5b0-48ff-5b99-a50e-f53aec04ac63";
    if (!registry.users.some(user => user.id === id || user.credentials?.login === "admin") && registry.users.length < 12) {
      const profile: StockUser = {
        id, name: "Demo", created_at: new Date().toISOString(), answers: null, profile: null,
        positions: [], survey_status: "skipped", brokers: ["xtb"], demo_origin: "empty",
        // Public browser-only fixture: admin / admin. No server role, token, or private data.
        credentials: { login: "admin", salt: "fa83c34937d17475f26785cf6a094f32",
          digest: "23bcfd1aa43c7bd184502565b377524ff09d60914b3229b9371ab1d615d6b2ba", iterations: 600000 },
      };
      writeStockUsers({ ...registry, users: [...registry.users, profile] });
    }
    return;
  }
  if (!import.meta.env.DEV || !["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)) return;
  if (seed.synthetic !== true) throw new Error("Demo musi zawierać wyłącznie oznaczone dane syntetyczne.");
  const registry = readStockUsers();
  const users = [...registry.users];
  for (const profile of seed.profiles) {
    // Existing logins and IDs belong to their current owner: never reset them on reload.
    if (users.some(user => user.id === profile.id || user.credentials?.login === profile.credentials.login)) continue;
    if (users.length >= 12) continue;
    const user: StockUser = {
      ...profile, demo_origin: profile.demo_origin === "empty" ? "empty" : "uploaded_workbook",
      created_at: new Date().toISOString(), answers: null, profile: null, positions: [],
      survey_status: "skipped", brokers: ["xtb"],
    };
    const key = xtbKey(user.id);
    if (user.demo_origin === "uploaded_workbook" && localStorage.getItem(key) === null) {
      const raw = JSON.stringify(seed.accounts);
      readXtbAccounts(raw);
      localStorage.setItem(key, raw);
    }
    users.push(user);
  }
  if (users.length !== registry.users.length) writeStockUsers({ ...registry, users });
}
