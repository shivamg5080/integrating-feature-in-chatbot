import { streamText } from "ai";
import { openai } from "@ai-sdk/openai";
import { appendFile } from "fs/promises";
import path from "path";

export async function POST(req: Request) {
  const { prompt } = await req.json();

  let finalPrompt = prompt || "Explain what an LLM is in simple terms";
  let payloadToStore = null;

  try {
    const parsed = JSON.parse(prompt);
    if (parsed.raw_text) {
      payloadToStore = parsed;
      finalPrompt = `The user sent a structured message:\n\nText: ${parsed.raw_text}\nMentions: ${parsed.mentions?.join(", ") || "None"}\nImages: ${parsed.images ? "Attached" : "None"}\nTables: ${parsed.tables ? "Attached" : "None"}\n\nRespond to the user's text and briefly acknowledge the attachments/mentions if relevant.`;
      
      // Store to local file
      const filePath = path.join(process.cwd(), "chat_history.jsonl");
      const logEntry = JSON.stringify({ timestamp: new Date().toISOString(), ...payloadToStore }) + "\n";
      appendFile(filePath, logEntry).catch(err => console.error("Failed to save to file:", err));
    }
  } catch (e) {
    // Not JSON, use as is
  }

  const result = streamText({
    model: openai("gpt-4-turbo"),
    prompt: finalPrompt,
  });

  return result.toTextStreamResponse();
}