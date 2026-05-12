import { streamText } from "ai";
import { openai } from "@ai-sdk/openai";

export async function POST(req: Request) {
  const { messages } = await req.json();

  // Optionally alter the final message if we want GPT to explicitly acknowledge the structure!
  const lastMsg = messages[messages.length - 1];
  try {
    const parsed = JSON.parse(lastMsg.content);
    if (parsed.raw_text) {
      lastMsg.content = `The user sent this structured JSON payload:\n\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\`\n\nAcknowledge receipt of this structure and explain it briefly. Answer any questions from 'raw_text'.`;
    }
  } catch (e) {
    // If not json, do nothing
  }

  const result = streamText({
    model: openai("gpt-4-turbo"),
    messages,
  });

  return result.toTextStreamResponse();
}
