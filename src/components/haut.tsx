"use client";

import { createContext, useContext } from "react";

import type { FigureName } from "@/components/kopf";

const Chosen = createContext<FigureName>("damon");

/** Welche Figur die App begleitet. Gewählt wird sie unter „Mehr“. */
export function FigureChoice({ figure, children }: { figure: FigureName; children: React.ReactNode }) {
  return <Chosen value={figure}>{children}</Chosen>;
}

export const useFigure = () => useContext(Chosen);
