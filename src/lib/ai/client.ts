import "server-only";
import OpenAI from "openai";

export function createAIClient() {
  const apiKey = process.env.AICREDITS_API_KEY?.trim();
  const model = process.env.AICREDITS_MODEL?.trim();
  if (!apiKey || !model) return null;

  return {
    model,
    client: new OpenAI({
      apiKey,
      baseURL:
        process.env.AICREDITS_BASE_URL?.trim() || "https://api.aicredits.in/v1",
      timeout: 60_000,
      maxRetries: 0,
    }),
  };
}
