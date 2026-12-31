export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startWecker } = await import("@/lib/wecker");
    startWecker();
  }
}
