import { describe, expect, it } from "vitest";
import { parseComponentSearchResult } from "./21st-component-discovery.js";

describe("parseComponentSearchResult", () => {
  it("reads components from structured content", () => {
    const result = {
      content: [],
      structuredContent: {
        results: [
          { name: "Pricing table", description: "Three tiers", url: "https://example.test/p" },
          { title: "Hero", link: "http://insecure.test/h", install_command: "npx add hero" },
          { id: 3 },
        ],
      },
    };
    expect(parseComponentSearchResult(result, 5)).toEqual([
      { name: "Pricing table", description: "Three tiers", url: "https://example.test/p" },
      { name: "Hero", install: "npx add hero" },
    ]);
  });

  it("reads JSON from text blocks and keeps the limit", () => {
    const items = Array.from({ length: 4 }, (_, index) => ({ name: `Card ${index}` }));
    const result = { content: [{ type: "text", text: JSON.stringify({ items }) }] };
    expect(parseComponentSearchResult(result, 2).map((item) => item.name)).toEqual([
      "Card 0",
      "Card 1",
    ]);
  });

  it("keeps a plain text answer as one suggestion", () => {
    const result = { content: [{ type: "text", text: "No components matched." }] };
    expect(parseComponentSearchResult(result, 5)).toEqual([
      { name: "Search results", description: "No components matched." },
    ]);
  });
});
