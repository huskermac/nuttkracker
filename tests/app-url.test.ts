import { describe, expect, it } from "vitest";
import { deriveAppPassword } from "@/db/app-url";

describe("derived app-role password", () => {
  it("is stable for the same owner password and changes when it rotates", () => {
    const a = deriveAppPassword("postgresql://postgres:secretA@host:5432/railway");
    expect(a).toBe(deriveAppPassword("postgresql://postgres:secretA@other:6543/x"));
    expect(a).not.toBe(deriveAppPassword("postgresql://postgres:secretB@host:5432/railway"));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
});
