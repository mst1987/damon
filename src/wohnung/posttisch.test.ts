import { beforeEach, describe, expect, it, vi } from "vitest";

import { createPostDesk, mouthing, type PostScene } from "@/wohnung/posttisch";

const classes = new Set<string>(), element = () => ({ className: "", style: { setProperty: vi.fn() }, append: vi.fn(), remove: vi.fn(), querySelectorAll: () => [], classList: { toggle: (name: string, on: boolean) => void (on ? classes.add(name) : classes.delete(name)) } });
const scene = (more: Partial<PostScene> = {}): PostScene => ({ count: 3, note: "nichts eilig", empty: false, open: false, says: { n: 1, long: 20 }, ...more });

describe("der Tisch zwischen Zimmer und Post", () => {
  beforeEach(() => { classes.clear(); vi.stubGlobal("document", { createElement: element }); });
  const make = () => createPostDesk(element() as unknown as HTMLElement);

  it("meldet sich nur, wenn sich etwas geändert hat", () => {
    const table = make(), show = vi.fn(), stop = table.desk.watch(show);
    table.tells({ here: false }); expect(show).not.toHaveBeenCalled();
    table.tells({ here: true }); table.tells({ here: true }); expect(show).toHaveBeenCalledTimes(1);
    stop(); table.tells({ shelves: 1 }); expect(show).toHaveBeenCalledTimes(1);
  });
  it("nimmt das Feld unten nur weg, solange wir davor stehen, und die Zeile oben nur über einem offenen Brief", () => {
    const table = make(); table.desk.lay(scene({ open: true }));
    table.speaks(0.1); expect(table.open).toBe(false); expect(classes.size).toBe(0);
    table.tells({ here: true }); table.speaks(0.1); expect(table.open).toBe(true); expect([...classes].sort()).toEqual(["wo-brief-offen", "wo-vor-post"]);
    table.tells({ here: false }); table.speaks(0.1); expect(classes.size).toBe(0);
  });
  it("bewegt seinen Mund nur bei einem neuen Satz, und nicht ewig", () => {
    const table = make(); table.tells({ here: true }); table.desk.lay(scene());
    expect(table.speaks(0.1)).toBe(true); expect(table.speaks(5)).toBe(false);
    table.desk.lay(scene({ count: 2 })); expect(table.speaks(0.1)).toBe(false);
    table.desk.lay(scene({ says: { n: 2, long: 0 } })); expect(table.speaks(0.1)).toBe(false);
    table.desk.lay(scene({ says: { n: 3, long: 9000 } })); expect(mouthing(9000)).toBeLessThan(5); expect(table.speaks(0.1)).toBe(true);
  });
});
