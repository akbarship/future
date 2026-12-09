import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../web/src/styles.css", import.meta.url), "utf8");

function rule(selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, `rule ${selector}`).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf("}", at));
}

describe("town map css", () => {
  // Mid-gesture the layer is moved by a transform; the mounted margin must paint, not clip to a blank strip.
  it("lets the moving layer's svg paint outside its box", () => {
    expect(rule(".town-layer > svg")).toMatch(/overflow:\s*visible/);
  });
});
