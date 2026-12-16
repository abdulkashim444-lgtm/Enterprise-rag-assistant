import { generateEmbeddings, streamChatCompletion } from "@lovable.dev/ai-gateway";

function normalize(vector: number[]) {
  const magnitude = Math.hypot(...vector) || 1;
  return vector.map((value) => value / magnitude);
}

async function embed(texts: string[]): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let index = 0; index < texts.length; index += 50) {
    const response = await generateEmbeddings({
      model: "google/gemini-embedding-2",
      input: texts.slice(index, index + 50),
      dimensions: 768,
      encoding_format: "float",
    });
    const ordered = [...response.data].sort((a, b) => a.index - b.index);
    for (const item of ordered) {
      if (!Array.isArray(item.embedding)) throw new Error("The embedding service returned an unreadable vector.");
      vectors.push(normalize(item.embedding));
    }
  }
  return vectors;
}

export const embedDocuments = (title: string, texts: string[]) =>
  embed(texts.map((text) => `title: ${title} | text: ${text}`));

export const embedQuery = async (query: string) => {
  const vectors = await embed([`task: search result | query: ${query}`]);
  const vector = vectors[0];
  if (!vector) throw new Error("The embedding service returned no query vector.");
  return vector;
};

export async function generateJson<T>(system: string, prompt: string, schema: { [key: string]: unknown }): Promise<T> {
  const stream = await streamChatCompletion({
    model: "google/gemini-3.8-flash",
    messages: [
      { role: "system", content: `${system}\nReturn only JSON that matches the requested schema.` },
      { role: "user", content: prompt },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "docquery_response", schema, strict: true },
    },
  });

  let text = "";
  for await (const event of stream) {
    for (const choice of event.choices) text += choice.delta.content ?? "";
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("The model returned an unreadable response. Please retry.");
  }
}
