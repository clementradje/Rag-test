// ============================================================
//  PDF RAG — Chat with your PDF using Claude AI
//  File: src/index.js
// ============================================================

import Anthropic from "@anthropic-ai/sdk";
import fs from "fs";
import path from "path";
import readline from "readline";
import { fileURLToPath } from "url";

// ---------- helpers ----------
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Dynamic import for pdf-parse (CommonJS module)
async function parsePDF(buffer) {
  const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default;
  return pdfParse(buffer);
}

// ---------- chalk (ESM) ----------
let chalk;
try {
  chalk = (await import("chalk")).default;
} catch {
  // fallback: plain strings
  chalk = {
    green: (s) => s,
    cyan: (s) => s,
    yellow: (s) => s,
    red: (s) => s,
    gray: (s) => s,
    bold: { green: (s) => s, cyan: (s) => s },
  };
}

// ============================================================
//  1. PDF LOADER
// ============================================================
async function loadPDF(pdfPath) {
  console.log(chalk.cyan(`\n📄 Loading PDF: ${path.basename(pdfPath)}`));

  if (!fs.existsSync(pdfPath)) {
    throw new Error(`PDF not found at path: ${pdfPath}`);
  }

  const buffer = fs.readFileSync(pdfPath);
  const data = await parsePDF(buffer);

  console.log(chalk.green(`✅ Extracted ${data.numpages} page(s) of text.`));
  return data.text;
}

// ============================================================
//  2. TEXT CHUNKER
//     Splits text into overlapping windows so long PDFs still
//     fit inside the context while preserving continuity.
// ============================================================
function chunkText(text, chunkSize = 1500, overlap = 200) {
  const chunks = [];
  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    chunks.push(text.slice(start, end));
    start += chunkSize - overlap;
  }

  console.log(chalk.cyan(`🔪 Split into ${chunks.length} chunk(s).`));
  return chunks;
}

// ============================================================
//  3. SIMPLE IN-MEMORY VECTOR STORE
//     Uses cosine similarity on TF-IDF-style term vectors —
//     no external vector DB needed.
// ============================================================
function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2);
}

function buildTFVector(tokens, vocab) {
  const freq = {};
  for (const t of tokens) freq[t] = (freq[t] || 0) + 1;
  return vocab.map((word) => (freq[word] || 0) / tokens.length);
}

function cosineSimilarity(a, b) {
  const dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
  const magA = Math.sqrt(a.reduce((s, v) => s + v * v, 0));
  const magB = Math.sqrt(b.reduce((s, v) => s + v * v, 0));
  return magA && magB ? dot / (magA * magB) : 0;
}

function buildVectorStore(chunks) {
  console.log(chalk.cyan("🗂️  Building in-memory vector store…"));

  // Build shared vocabulary from all chunks
  const allTokens = chunks.flatMap(tokenize);
  const vocab = [...new Set(allTokens)];

  const store = chunks.map((chunk, i) => ({
    id: i,
    chunk,
    vector: buildTFVector(tokenize(chunk), vocab),
  }));

  console.log(chalk.green(`✅ Vector store ready (vocab size: ${vocab.length}).`));
  return { store, vocab };
}

// ============================================================
//  4. RETRIEVER
//     Given a query, returns the top-k most relevant chunks.
// ============================================================
function retrieve(query, store, vocab, topK = 4) {
  const qVec = buildTFVector(tokenize(query), vocab);

  const scored = store.map(({ id, chunk, vector }) => ({
    id,
    chunk,
    score: cosineSimilarity(qVec, vector),
  }));

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).filter((r) => r.score > 0);
}

// ============================================================
//  5. RAG PIPELINE
//     Retrieves relevant chunks, builds a grounded prompt,
//     and calls Claude.
// ============================================================
async function ragQuery(query, store, vocab, client, conversationHistory) {
  // 5a. Retrieve
  const results = retrieve(query, store, vocab);

  if (results.length === 0) {
    return "I couldn't find relevant information in the PDF for your question. Please try rephrasing.";
  }

  const context = results.map((r, i) => `[Chunk ${i + 1}]\n${r.chunk}`).join("\n\n");

  // 5b. Build message history for multi-turn conversation
  const systemPrompt = `You are a helpful, friendly assistant that answers questions strictly based on the PDF content provided.

RULES:
- Answer ONLY from the context below — never from prior training knowledge.
- If the answer is not in the context, say: "I don't find this in the provided PDF."
- Be clear, concise, and kind.
- Cite which chunk(s) you used when helpful.

--- PDF CONTEXT ---
${context}
--- END CONTEXT ---`;

  const messages = [
    ...conversationHistory,
    { role: "user", content: query },
  ];

  // 5c. Call Claude
  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    system: systemPrompt,
    messages,
  });

  return response.content[0].text;
}

// ============================================================
//  6. INTERACTIVE CLI CHAT LOOP
// ============================================================
async function startChat(pdfPath) {
  const client = new Anthropic(); // reads ANTHROPIC_API_KEY from env

  // --- Load & index the PDF ---
  const rawText = await loadPDF(pdfPath);
  const chunks = chunkText(rawText);
  const { store, vocab } = buildVectorStore(chunks);

  const conversationHistory = [];

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log(chalk.bold.green("\n🤖 PDF RAG is ready! Ask anything about your document."));
  console.log(chalk.gray('Type "exit" or "quit" to stop.\n'));

  const ask = () => {
    rl.question(chalk.yellow("You: "), async (input) => {
      const query = input.trim();

      if (!query) return ask();
      if (["exit", "quit"].includes(query.toLowerCase())) {
        console.log(chalk.cyan("\n👋 Goodbye!\n"));
        rl.close();
        return;
      }

      try {
        process.stdout.write(chalk.bold.cyan("\nAssistant: "));
        const answer = await ragQuery(query, store, vocab, client, conversationHistory);
        console.log(answer + "\n");

        // Keep conversation history for multi-turn context
        conversationHistory.push({ role: "user", content: query });
        conversationHistory.push({ role: "assistant", content: answer });
      } catch (err) {
        console.error(chalk.red(`\n❌ Error: ${err.message}\n`));
      }

      ask();
    });
  };

  ask();
}

// ============================================================
//  7. ENTRY POINT
//     Pass your PDF path as a CLI argument:
//      node src/index.js ./uploads/my-document.pdf
// ============================================================
const pdfPath = process.argv[2];

if (!pdfPath) {
  console.error(chalk.red("\n❌ Usage: node src/index.js <path-to-pdf>\n"));
  console.error(chalk.yellow("  Example: node src/index.js ./uploads/my-document.pdf\n"));
  process.exit(1);
}

startChat(path.resolve(pdfPath)).catch((err) => {
  console.error(chalk.red(`\n❌ Fatal error: ${err.message}`));
  process.exit(1);
});
