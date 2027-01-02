import { expect, it } from "vitest";

import { PushFailure, within } from "@/lib/warten";

it("wartet nicht ewig und reicht Antworten und Fehler durch", async () => {
  await expect(within(new Promise(() => {}), 5, "zu lange")).rejects.toEqual(new PushFailure("zu lange"));
  await expect(within(Promise.resolve("ja"), 1000, "zu lange")).resolves.toBe("ja");
  await expect(within(Promise.reject(new Error("nein")), 1000, "zu lange")).rejects.toThrow("nein");
});
