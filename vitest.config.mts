import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` wirft ausserhalb von Next; für die Tests genügt ein leeres Modul.
      "server-only": fileURLToPath(new URL("./src/test/server-only.ts", import.meta.url)),
    },
  },
  // Tests gehen nie ins Netz, auch nicht für das Wetter.
  // Ortszeit ist die deutsche, egal wo sie laufen: GitHub rechnet sonst in UTC.
  test: { include: ["src/**/*.test.ts"], environment: "node", env: { WETTER_ORT: "aus", TZ: "Europe/Berlin" } },
});
