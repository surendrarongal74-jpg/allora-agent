import { describe, expect, it } from "vitest";
import { ALLORA_SERVER, isRetiredAlloraServer, RETIRED_ALLORA_SERVERS } from "./server-config";

describe("isRetiredAlloraServer", () => {
  it("lets a saved retired ALLORA server give way to the current one", () => {
    expect(isRetiredAlloraServer(`${RETIRED_ALLORA_SERVERS[0]}/`)).toBe(true);
  });

  it("keeps the current server and any custom server the person chose", () => {
    expect(isRetiredAlloraServer(ALLORA_SERVER)).toBe(false);
    expect(isRetiredAlloraServer("https://allora.example.com")).toBe(false);
    expect(isRetiredAlloraServer("not a url")).toBe(false);
  });
});
