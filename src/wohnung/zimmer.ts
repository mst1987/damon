import { join, rgb, type Mesh } from "@/figur3d/formen";
import { toWorld } from "@/wohnung/bauen";
import { balconyOf, baseOf, shellOf, stairsOf } from "@/wohnung/huelle";
import { climbs, HOUSE, joined, panesOf, RISE, roomAt, standOf, wallsOf, type House } from "@/wohnung/lageplan";
import { furnish } from "@/wohnung/moebel";
import { GAZES } from "@/wohnung/oben";
import type { RoomLook } from "@/wohnung/welt";

const holder = (storey: number, house: House) => { const [x0, x1, z0, z1] = house.stairs!.rect; return roomAt((x0 + x1) / 2, (z0 + z1) / 2, storey, house) ?? house.rooms.find((one) => one.storey === storey); };

/**
 * Die Zimmer, wie die Zeichnung sie braucht, in der Reihenfolge des Hausplans:
 * Möbel, Hülle, Boden und Fenster, in Einheiten der Welt. Sockel und Balkon
 * bekommt das erste Zimmer seiner Etage mit, die Treppe das, in dem sie steht.
 */
export function buildRooms(house: House = HOUSE): RoomLook[] {
  const walls = wallsOf(house), first = new Set<number>();
  return house.rooms.map((room): RoomLook => {
    const { stands, hangs, lid } = furnish(room.name, standOf(room)), { look, storey } = room, lead = !first.has(storey); first.add(storey);
    // Ohne Wand dazwischen scheint die Sonne auch durch die Fenster nebenan herein.
    const panes = house.rooms.filter((one) => one.storey === storey && joined(one, room)).flatMap((one) => panesOf(walls, one)), shell = shellOf(room, { house, walls, panes, hangs, lids: lid });
    const outside: Mesh[] = lead ? [...(house.balconies ?? []).filter((one) => one.storey === storey).flatMap(({ rect, at }) => balconyOf(rect, at))] : [], stairs = climbs(house) && holder(storey, house) === room ? stairsOf(house, storey, RISE) : [], all = [...stands, ...stairs];
    return { name: room.name, storey, gazes: GAZES, mesh: all.length ? toWorld(join(...all)) : null, rect: room.rect, floors: shell.floors, floor: [rgb(look.floor[0]), rgb(look.floor[1])], tiles: look.tiles ?? 0, dim: look.dim, panes, walls: shell.walls, lid: shell.lid, canopy: shell.canopy, facade: shell.facade, light: shell.light, base: lead ? baseOf(storey, house) : null, balcony: outside.length ? toWorld(join(...outside)) : null };
  });
}
