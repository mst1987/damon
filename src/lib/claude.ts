import Anthropic from "@anthropic-ai/sdk";

/** Der Zugang zu Claude, für Gespräch (`gespraech.ts`) und Ideen (`ideen.ts`). */

export const CHAT_MODEL = "claude-sonnet-5-6";

const key = () => process.env.ANTHROPIC_API_KEY?.trim();
export const hasClaude = () => Boolean(key());

/** In den Tests steht hier eine Attrappe: Sie rufen Claude nie auf. */
export type Ask = (
  params: Anthropic.Messages.MessageCreateParamsNonStreaming,
  onText?: (piece: string) => void
) => Promise<Pick<Anthropic.Messages.Message, "content" | "stop_reason">>;

export const askClaude: Ask = (params, onText) => {
  const stream = new Anthropic({ apiKey: key(), timeout: 120_000, maxRetries: 1 }).messages.stream(params);
  if (onText) stream.on("text", onText);
  return stream.finalMessage();
};
