import { beforeEach, describe, expect, it, vi } from "vitest";

import { createWorkDesk, waitingTitle, type WorkScene } from "@/wohnung/werktisch";

type Fake = ReturnType<typeof element>;
const classes = new Set<string>(), rect = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height });
const element = () => ({ className: "", style: {} as Record<string, string>, append: vi.fn(), remove: vi.fn(), getBoundingClientRect: () => rect(100, 50, 800, 600), querySelectorAll: vi.fn(() => [] as unknown[]), classList: { toggle: (name: string, on: boolean) => void (on ? classes.add(name) : classes.delete(name)) } });
const scene = (more: Partial<WorkScene> = {}): WorkScene => ({ projects: [{ id: "tbc", waits: 2, next: null, rows: [] }, { id: "event", waits: 1, next: null, rows: [] }], active: "tbc", open: false, covers: false, ...more });

describe("der Tisch zwischen Zimmer und Tickets", () => {
  beforeEach(() => { classes.clear(); vi.stubGlobal("document", { createElement: element }); });
  const make = () => createWorkDesk(element() as unknown as HTMLElement);

  it("meldet sich nur, wenn sich etwas geändert hat", () => {
    const table = make(), show = vi.fn(), stop = table.desk.watch(show);
    table.tells({ here: false }); expect(show).not.toHaveBeenCalled();
    table.tells({ here: true }); table.tells({ here: true }); expect(show).toHaveBeenCalledTimes(1);
    stop(); table.tells({ near: true }); expect(show).toHaveBeenCalledTimes(1); expect(table.desk.view()).toMatchObject({ here: true, near: true });
  });
  it("meldet jeden Tipp, auch zweimal auf denselben Schirm", () => {
    const table = make(), show = vi.fn(); table.desk.watch(show);
    table.asks(1); table.asks(1); expect(show).toHaveBeenCalledTimes(2); expect(table.view).toMatchObject({ asked: 2, which: 1 });
  });
  it("sitzt nur vor dem Schirm, solange wir im Zimmer sind", () => {
    const table = make(); table.desk.lay(scene({ open: true, covers: true }));
    expect([table.open, table.covers]).toEqual([false, false]); expect(classes.size).toBe(0);
    table.tells({ here: true }); expect([table.open, table.covers]).toEqual([true, true]); expect([...classes].sort()).toEqual(["wo-am-schirm", "wo-vor-werk"]);
    table.desk.lay(scene({ covers: true })); expect([table.open, table.covers]).toEqual([false, false]); expect([...classes]).toEqual(["wo-vor-werk"]);
    table.tells({ here: false }); expect(classes.size).toBe(0);
  });
  it("weiss erst, wie viel wartet, wenn die Tickets da sind", () => {
    const table = make(); expect(table.waits).toBeNull();
    table.desk.lay(scene()); expect(table.waits).toBe(3);
  });
  it("rutscht mit dem Zimmer zur Seite und wird dabei blasser", () => {
    const table = make(), { style } = table.desk.host as unknown as Fake;
    table.moves(200, 1000); expect(style.transform).toBe("translateX(200px)"); expect(Number(style.opacity)).toBeCloseTo(0.66);
    table.moves(-900, 1000); expect(Number(style.opacity)).toBe(0);
    table.moves(0, 1000); expect(style).toMatchObject({ transform: "", opacity: "" });
  });
  it("misst nur ab und zu, was unten verdeckt ist, und nur im Zimmer", () => {
    const table = make(), host = table.desk.host as unknown as Fake; host.querySelectorAll.mockReturnValue([{ getBoundingClientRect: () => rect(120, 550, 400, 80) }]);
    expect(table.covered(1000)).toEqual([]); expect(host.querySelectorAll).not.toHaveBeenCalled();
    table.tells({ here: true }); expect(table.covered(1000)).toEqual([{ l: 20, r: 420, t: 500, b: 580 }]);
    table.covered(1200); expect(host.querySelectorAll).toHaveBeenCalledTimes(1);
    table.covered(1300); expect(host.querySelectorAll).toHaveBeenCalledTimes(2);
    // Liegt etwas Neues da, wird gleich wieder gemessen.
    table.desk.lay(scene()); table.covered(1310); expect(host.querySelectorAll).toHaveBeenCalledTimes(3);
  });
  it("räumt hinter sich auf", () => {
    const table = make(), show = vi.fn(); table.desk.watch(show); table.stop(); table.tells({ here: true });
    expect(show).not.toHaveBeenCalled(); expect((table.desk.host as unknown as Fake).remove).toHaveBeenCalled();
  });
});

it("zählt die Tickets in der Zeile oben richtig", () => {
  expect(waitingTitle(0)).toMatchObject({ big: "", low: "nichts wartet" });
  expect(waitingTitle(1).spoken).toBe("1 Ticket wartet auf dich"); expect(waitingTitle(16)).toEqual({ big: "16", top: "Tickets", low: "warten auf dich", spoken: "16 Tickets warten auf dich" });
});
