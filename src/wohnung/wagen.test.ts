import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Call, HomeState, Slip } from "@/wohnung/vertrag";
import { Keeper, outstanding, parseWishes, TRIES, wished, type Sent } from "@/wohnung/wagen";

const good = (id: string, done = false): Slip => ({ id: `ware:${id}`, title: id, head: "", note: "", picture: { kind: "ware", name: "tasche" }, tone: "#fff", day: null, time: null, done, late: false, routine: false, can: [done ? "reopen" : "done"] });
const shop = (open: string[], cart: string[] = [], status: "da" | "fehler" = "da"): HomeState => ({
  now: { day: "2027-01-05", time: "17:00" }, closed: false, today: [], later: [], blocks: [], due: null, calendar: [], shopping: { status, reason: "", open: open.map((id) => good(id)), cart: cart.map((id) => good(id, true)), usual: [] },
  routines: [], streak: { weeks: 0, done: 0, due: 0, grid: [] }, remarks: [], talk: { ready: false, reason: "" }, focus: null, room: "kueche",
} as HomeState);
const seen = ({ shopping: { open, cart } }: HomeState) => [open.map(({ title }) => title).join(), cart.map(({ title }) => title).join()];

/** Ein Server mit Liste, den man vom Netz nehmen kann. */
function world(open: string[], cart: string[] = []) {
  const server = { open: new Set(open), cart: new Set(cart), online: true, calls: [] as Call[], refuses: false }, kept = { text: null as string | null }, changed = vi.fn();
  const send = async (call: Call): Promise<Sent> => {
    await Promise.resolve();
    if (!server.online) return { ok: false, text: "weg", lost: true };
    server.calls.push(call);
    if (server.refuses) return { ok: false, text: "Der Haushaltshilfer hat nicht geantwortet." };
    if (call.do === "clearCart") server.cart.clear();
    if (call.do === "cart") { const id = call.id.slice(5); server.open.delete(id); server.cart.delete(id); (call.cart ? server.cart : server.open).add(id); }
    return { ok: true, text: "gut" };
  };
  const make = () => new Keeper(send, changed, { read: () => kept.text, write: (text) => { kept.text = text; } });
  return { server, kept, changed, make, state: () => shop([...server.open], [...server.cart]) };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("wished", () => {
  it("zeigt Aufgeschriebenes so, als wäre es schon geschehen", () => {
    expect(seen(wished(shop(["Milch", "Ei"], ["Brot"]), { marks: { "ware:Milch": true, "ware:Brot": false }, clear: false }))).toEqual(["Ei,Brot", "Milch"]);
    expect(seen(wished(shop(["Milch", "Ei"], ["Brot"]), { marks: { "ware:Milch": true }, clear: true }))).toEqual(["Ei", ""]);
  });
  it("rührt ohne Wunsch nichts an", () => { const state = shop(["Milch"]); expect(wished(state, { marks: {}, clear: false })).toBe(state); });
});

describe("outstanding", () => {
  const wishes = { marks: { "ware:Milch": true, "ware:Ei": true, "ware:Weg": true }, clear: true };
  it("streicht, was der Stand schon zeigt oder gar nicht mehr kennt", () => { expect(outstanding(wishes, shop(["Ei"], ["Milch"]))).toEqual({ marks: { "ware:Ei": true }, clear: true }); });
  it("behält alles, solange die Liste nicht zu lesen ist", () => { expect(outstanding(wishes, shop([], [], "fehler"))).toEqual(wishes); });
});

describe("parseWishes", () => {
  it("nimmt nur, was es selbst geschrieben haben kann", () => {
    expect(parseWishes('{"marks":{"ware:1":true,"damon:2":true,"ware:3":"ja"},"clear":1}')).toEqual({ marks: { "ware:1": true }, clear: false });
    for (const text of [null, "", "kaputt", "null", "[]", '{"marks":null}']) expect(parseWishes(text)).toEqual({ marks: {}, clear: false });
  });
});

describe("Keeper", () => {
  it("gilt sofort, geht an den Server und ist erledigt, wenn der Stand es zeigt", async () => {
    const { server, make, state, kept } = world(["Milch", "Ei"]), before = state(), keeper = make(), said = keeper.mark("ware:Milch", true);
    expect(seen(keeper.over(before))).toEqual(["Ei", "Milch"]);
    await expect(said).resolves.toMatchObject({ ok: true, text: "gut" });
    // Der alte Stand hängt noch da: Es darf nicht zurückspringen.
    expect(seen(keeper.over(before))).toEqual(["Ei", "Milch"]);
    expect(keeper.waiting).toBe(0);
    keeper.arrived(state());
    expect(parseWishes(kept.text)).toEqual({ marks: {}, clear: false });
    expect(server.calls).toHaveLength(1);
  });
  it("merkt sich alles im Funkloch und trägt es nach, sobald es wieder geht", async () => {
    const { server, make, state } = world(["Milch", "Ei", "Brot"]), keeper = make(); server.online = false;
    await expect(keeper.mark("ware:Milch", true)).resolves.toMatchObject({ ok: true, text: expect.stringMatching(/kein Empfang/) });
    await keeper.mark("ware:Ei", true); await keeper.mark("ware:Ei", false); await keeper.mark("ware:Brot", true);
    expect([keeper.lost, keeper.stuck, keeper.waiting]).toEqual([true, true, 3]);
    keeper.arrived(state());
    expect(seen(keeper.over(state()))[1].split(",").sort()).toEqual(["Brot", "Milch"]);
    server.online = true; await vi.advanceTimersByTimeAsync(60_000);
    expect([...server.cart]).toEqual(["Milch", "Brot"]);
    expect([keeper.lost, keeper.waiting]).toEqual([false, 0]);
  });
  it("vergisst auch nichts, wenn die App dazwischen zugeht", async () => {
    const { server, make } = world(["Milch"]); server.online = false;
    const first = make(); await first.mark("ware:Milch", true); first.stop();
    server.online = true; const second = make(); expect(second.waiting).toBe(1); await second.flush();
    expect([...server.cart]).toEqual(["Milch"]);
  });
  it("räumt erst auf, wenn jeder Haken angekommen ist, und nur einmal", async () => {
    const { server, make, state } = world(["Milch", "Ei"], ["Brot"]), keeper = make(); server.online = false;
    await keeper.mark("ware:Milch", true); await keeper.clear();
    expect(seen(keeper.over(state()))).toEqual(["Ei", ""]);
    server.online = true; await keeper.flush();
    expect(server.calls.map((call) => call.do)).toEqual(["cart", "clearCart"]);
    // Inzwischen legt jemand anders etwas hinein: Das bleibt liegen.
    server.cart.add("Saft"); keeper.arrived(state()); await vi.advanceTimersByTimeAsync(60_000);
    expect(server.calls).toHaveLength(2); expect(seen(keeper.over(state()))[1]).toBe("Saft");
  });
  it("räumt nicht auf, wenn man nach „Fertig“ doch weiter einkauft", async () => {
    const { server, make } = world(["Milch", "Ei"], ["Brot"]), keeper = make(); server.online = false;
    await keeper.clear(); await keeper.mark("ware:Ei", true);
    server.online = true; await keeper.flush();
    expect(server.calls.map((call) => call.do)).toEqual(["cart"]);
  });
  it("versucht es auch nach einem Nein noch ein paarmal, und lässt dann den Server recht haben", async () => {
    const { server, make, state } = world(["Milch"]), keeper = make(); server.refuses = true;
    await expect(keeper.mark("ware:Milch", true)).resolves.toMatchObject({ ok: false });
    expect(seen(keeper.over(state()))[1]).toBe("Milch");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(server.calls).toHaveLength(TRIES.length); expect(seen(keeper.over(state()))).toEqual(["Milch", ""]);
  });
  it("kommt nicht durcheinander, wenn man schnell hintereinander tippt", async () => {
    const { server, make, state } = world(["A", "B", "C"]), keeper = make();
    await Promise.all([keeper.mark("ware:A", true), keeper.mark("ware:B", true), keeper.mark("ware:A", false), keeper.mark("ware:C", true)]);
    expect([[...server.open], [...server.cart]]).toEqual([["A"], ["B", "C"]]);
    keeper.arrived(state()); expect(seen(keeper.over(state()))).toEqual(["A", "B,C"]);
  });
});
