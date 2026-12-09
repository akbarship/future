import { describe, expect, it } from "vitest";
import { signInitData, validateInitData } from "../server/auth";

const TOKEN = "123456:TEST";
const now = 1_800_000_000_000;
const fields = {
  auth_date: String(now / 1000 - 60),
  query_id: "AAA",
  start_param: "r_abc123",
  user: JSON.stringify({ id: 42, first_name: "Ali" }),
};

describe("validateInitData", () => {
  it("accepts a correctly signed payload", async () => {
    const raw = await signInitData(fields, TOKEN);
    const d = await validateInitData(raw, TOKEN, 86400, now);
    expect(d?.user.id).toBe(42);
    expect(d?.start_param).toBe("r_abc123");
  });
  it("rejects a wrong token", async () => {
    const raw = await signInitData(fields, TOKEN);
    expect(await validateInitData(raw, "999:OTHER", 86400, now)).toBeNull();
  });
  it("rejects a tampered user", async () => {
    const raw = await signInitData(fields, TOKEN);
    const tampered = raw.replace(encodeURIComponent('"id":42'), encodeURIComponent('"id":43'));
    expect(tampered).not.toBe(raw);
    expect(await validateInitData(tampered, TOKEN, 86400, now)).toBeNull();
  });
  it("rejects stale auth_date", async () => {
    const raw = await signInitData({ ...fields, auth_date: String(now / 1000 - 90000) }, TOKEN);
    expect(await validateInitData(raw, TOKEN, 86400, now)).toBeNull();
  });
});
