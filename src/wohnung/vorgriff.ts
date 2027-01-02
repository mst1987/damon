import type { Call, HomeState, Slip } from "@/wohnung/vertrag";

/**
 * Was man antippt, soll sofort zu sehen sein, nicht erst, wenn der Server
 * geantwortet hat. `ahead` zeigt den Stand so, als wären die laufenden
 * Handlungen schon getan. Geht etwas schief, lässt man sie einfach weg, und
 * alles hängt wieder, wo es war.
 */
type Changes = Partial<Pick<Slip, "done" | "day" | "time" | "head" | "late" | "area">>;
type Effect = { id: string; to: Changes | "weg" };

function effectOf(call: Call, { now }: HomeState): Effect | null {
  switch (call.do) {
    case "complete": return { id: call.id, to: { done: true, late: false } };
    case "reopen": return { id: call.id, to: { done: false } };
    case "cart": return { id: call.id, to: { done: call.cart } };
    case "skip": return { id: call.id, to: "weg" };
    case "schedule": return { id: call.id, to: { time: call.time, head: call.time, late: call.time < now.time } };
    case "move": return { id: call.id, to: { day: call.day, late: false } };
    case "area": return { id: call.id, to: { area: call.area } };
    // „remove“ fragt erst nach, und wohin „later“ führt, rechnet der Server aus.
    default: return null;
  }
}
const byTime = (a: Slip, b: Slip) => (a.time ?? "99").localeCompare(b.time ?? "99");

function change(state: HomeState, { id, to }: Effect): HomeState {
  const { now: { day: today } } = state, touch = (slips: readonly Slip[]) => slips.flatMap((slip) => (slip.id !== id ? [slip] : to === "weg" ? [] : [{ ...slip, ...to }]));
  if (to !== "weg" && to.day) {
    const { day } = to, moved = [...state.today, ...state.later, ...state.calendar.flatMap(({ slips }) => slips)].find((slip) => slip.id === id);
    if (!moved) return state;
    const slip = { ...moved, ...to }, without = (slips: readonly Slip[]) => slips.filter((one) => one.id !== id), sorted = (slips: readonly Slip[]) => [...without(slips), slip].sort(byTime);
    return { ...state, later: without(state.later), today: day === today ? sorted(state.today) : without(state.today), calendar: state.calendar.map((entry) => ({ ...entry, slips: entry.day === day ? sorted(entry.slips) : without(entry.slips) })) };
  }
  const { shopping } = state, all = touch([...shopping.open, ...shopping.cart]), timed = to !== "weg" && to.time !== undefined;
  const slipsOf = (slips: readonly Slip[]) => (timed ? touch(slips).sort(byTime) : touch(slips));
  return {
    ...state, today: slipsOf(state.today), later: touch(state.later), routines: touch(state.routines),
    // Eine Routine steht an vielen Tagen; gemeint ist immer die von heute.
    calendar: state.calendar.map((entry) => (entry.slips.some((slip) => slip.id === id) && !(entry.day !== today && entry.slips.some((slip) => slip.id === id && slip.routine)) ? { ...entry, slips: slipsOf(entry.slips) } : entry)),
    shopping: { ...shopping, open: all.filter((slip) => !slip.done), cart: all.filter((slip) => slip.done) },
  };
}

export const ahead = (state: HomeState, calls: readonly Call[]): HomeState => calls.reduce((now, call) => { const effect = effectOf(call, now); return effect ? change(now, effect) : now; }, state);
