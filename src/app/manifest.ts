import type { MetadataRoute } from "next";

import { currentFigure, manifestFor } from "@/lib/figur";

// Die Figur steht in der Datenbank, und die gibt es beim Build noch nicht.
export const dynamic = "force-dynamic";

export default function manifest(): MetadataRoute.Manifest {
  return manifestFor(currentFigure());
}
