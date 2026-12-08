import { afterEach, expect, it, vi } from "vitest";

import { seedLocalDemoAccounts } from "../src/lib/localDemo";
import { readStockUsers } from "../src/lib/stockUsers";

afterEach(() => {
  vi.unstubAllEnvs();
  localStorage.clear();
});

it("seeds only the public, empty demo profile and never overwrites it", () => {
  vi.stubEnv("VITE_TANGWESTA_STATIC_DEMO", "1");
  seedLocalDemoAccounts();
  const first = readStockUsers();
  expect(first.active_id).toBeNull();
  expect(first.users).toHaveLength(1);
  expect(first.users[0]).toMatchObject({
    name: "Demo", positions: [], demo_origin: "empty", credentials: { login: "admin" },
  });
  seedLocalDemoAccounts();
  expect(readStockUsers()).toEqual(first);
  expect(Object.keys(localStorage)).toEqual(["quantops.stock-users.v1"]);
});
