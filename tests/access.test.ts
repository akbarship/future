import { describe, expect, it } from "vitest";
import { isAdmin, parseSearch } from "../server/access";

describe("isAdmin", () => {
  const env = { ADMIN_IDS: " 111, 222 ,abc," };

  it("accepts listed ids and trims spaces", () => {
    expect(isAdmin(env, 111)).toBe(true);
    expect(isAdmin(env, 222)).toBe(true);
  });

  it("refuses everyone else", () => {
    expect(isAdmin(env, 333)).toBe(false);
    expect(isAdmin(env, undefined)).toBe(false);
    expect(isAdmin({}, 111)).toBe(false);
    expect(isAdmin({ ADMIN_IDS: "" }, 0)).toBe(false);
  });
});

describe("parseSearch", () => {
  it("is empty for blank input", () => {
    expect(parseSearch("  ")).toEqual({ code: null, tgId: null, like: null });
  });

  it("reads a Telegram id", () => {
    expect(parseSearch("12345").tgId).toBe(12345);
    expect(parseSearch("12345").code).toBeNull();
  });

  it("reads a mahalla code", () => {
    expect(parseSearch("Ab3dEf7h").code).toBe("ab3def7h");
  });

  it("strips @ and escapes LIKE wildcards", () => {
    const s = parseSearch("@ali_100%");
    expect(s.like).toBe("%ali\\_100\\%%");
    expect(s.tgId).toBeNull();
  });
});
