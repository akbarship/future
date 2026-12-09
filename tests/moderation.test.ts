import { describe, expect, it } from "vitest";
import { checkCustomQuestion, checkText, checkWish } from "../shared/moderation";

describe("checkText", () => {
  it("passes normal text and money amounts", () => {
    expect(checkText("2027 da qaysi konsertga boraman?")).toBeNull();
    expect(checkText("1 000 000 so'm")).toBeNull();
    expect(checkText("4–6 soat")).toBeNull();
  });
  it("blocks links, mentions and phones", () => {
    expect(checkText("t.me/kanal")).not.toBeNull();
    expect(checkText("kun.uz ga kir")).not.toBeNull();
    expect(checkText("yoz @akbar_uz")).not.toBeNull();
    expect(checkText("+998 90 123 45 67")).not.toBeNull();
    expect(checkText("90 123 45 67")).not.toBeNull();
    expect(checkText("901234567")).not.toBeNull();
  });
  it("blocks profanity including digit swaps", () => {
    expect(checkText("Сука")).not.toBeNull();
    expect(checkText("qo`taq")).not.toBeNull();
  });
});

describe("checkCustomQuestion", () => {
  it("accepts a valid question", () => {
    expect(checkCustomQuestion({ q: "Qaysi konsert?", options: ["Ha", "Yo'q"] })).toBeNull();
  });
  it("rejects bad shapes", () => {
    expect(checkCustomQuestion({ q: "", options: ["a", "b"] })).not.toBeNull();
    expect(checkCustomQuestion({ q: "Q?", options: ["a"] })).not.toBeNull();
    expect(checkCustomQuestion({ q: "Q?", options: ["a", "b", "c", "d", "e"] })).not.toBeNull();
    expect(checkCustomQuestion({ q: "Q?", options: ["a", "A"] })).not.toBeNull();
    expect(checkCustomQuestion({ q: "x".repeat(81), options: ["a", "b"] })).not.toBeNull();
    expect(checkCustomQuestion({ q: "Q?", options: ["a", " "] })).not.toBeNull();
  });
});

describe("checkWish", () => {
  it("requires text within the limit", () => {
    expect(checkWish("Omad!")).toBeNull();
    expect(checkWish("  ")).not.toBeNull();
    expect(checkWish("x".repeat(201))).not.toBeNull();
  });
});
