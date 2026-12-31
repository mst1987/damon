import { describe, expect, it } from "vitest";

import { createSession, createThrottle, passwordMatches, sessionValid } from "@/lib/sitzung";

const env = { password: "ein langes passwort", secret: "x".repeat(32) };

describe("Anmeldung", () => {
  it("nimmt nur das richtige Passwort", async () => {
    expect(await passwordMatches("ein langes passwort", env)).toBe(true);
    expect(await passwordMatches("ein langes Passwort", env)).toBe(false);
    expect(await passwordMatches("", env)).toBe(false);
  });

  it("erkennt das eigene Cookie und verwirft fremde", async () => {
    const token = await createSession(env);
    expect(await sessionValid(token, env)).toBe(true);
    expect(await sessionValid(`${token}x`, env)).toBe(false);
    expect(await sessionValid(undefined, env)).toBe(false);
    expect(await sessionValid(token, { ...env, secret: "y".repeat(32) })).toBe(false);
  });

  it("meldet nach einem Passwortwechsel alle ab und lässt ohne Einrichtung niemanden herein", async () => {
    const token = await createSession(env);
    expect(await sessionValid(token, { ...env, password: "neu" })).toBe(false);
    expect(await sessionValid(token, null)).toBe(false);
  });

  it("bremst nach zu vielen Fehlversuchen und gibt wieder frei", () => {
    const throttle = createThrottle(2, 1000);
    throttle.fail(0);
    expect(throttle.blocked(1)).toBe(false);
    throttle.fail(1);
    expect(throttle.blocked(2)).toBe(true);
    expect(throttle.blocked(1500)).toBe(false);
  });
});
