import { describe, expect, it } from "vitest";
import { friendInvite, ownerInvite, pushText } from "../shared/chat";

describe("share invites", () => {
  it("owner invites in first person", () => {
    const t = ownerInvite(10);
    expect(t.startsWith("🏡 Mahallamga kirib ko'ring")).toBe(true);
    expect(t).toContain("O'zim haqimda 10 ta savol");
  });

  it("friend shares their score and invites to their own mahalla", () => {
    const t = friendInvite("Ali", 8);
    expect(t).toContain("Men Alini 8/10 bildim");
    expect(t).toContain("mahallamga kirib ko'ring");
  });
});

describe("owner push", () => {
  it("counts down to the choyxona", () => {
    const t = pushText("Ali", 8, "Ko'chadosh", 1);
    expect(t).toContain("🏡 Ali mahallangizga ko'chib keldi!");
    expect(t).toContain("🎯 8/10 · ko'chadosh");
    expect(t).toContain("yana 2 ta qo'shni qoldi");
  });

  it("announces the choyxona opening at 3", () => {
    expect(pushText("Ali", 8, "Ko'chadosh", 3)).toContain("🫖 Choyxona ochildi!");
  });

  it("points at the new wish after that", () => {
    expect(pushText("Ali", 8, "Ko'chadosh", 9)).toContain("💌 Yangi tilak ham bor");
  });
});
