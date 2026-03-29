# 📄 PDF RAG — Chat with Your PDF using Claude AI

A lightweight Retrieval-Augmented Generation (RAG) system that lets you ask questions about any PDF — no external vector database required.

---

## 🏗️ Project Structure

```
pdf-rag/
├── src/
│   └── index.js        ← Main RAG application
├── uploads/            ← Drop your PDF files here
├── .vscode/
│   ├── launch.json     ← VS Code run config
│   └── settings.json
├── .env.example        ← Copy to .env and add your API key
├── .gitignore
├── package.json
└── README.md
```

---

## ⚡ Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Set your Anthropic API key
```bash
cp .env.example .env
# Edit .env and paste your key from https://console.anthropic.com
```

Or export it directly in the terminal:
```bash
export ANTHROPIC_API_KEY=your_key_here
```

### 3. Add your PDF
```bash
# Copy your PDF into the uploads/ folder
cp /path/to/your/document.pdf uploads/
```

### 4. Run the RAG
```bash
node src/index.js ./uploads/your-document.pdf
```

---

## 🖥️ Running in VS Code

1. Open `.vscode/launch.json`
2. Replace `your-document.pdf` with your actual filename
3. Replace `your_api_key_here` with your Anthropic API key
4. Press **F5** or go to **Run → Start Debugging**

The integrated terminal will open with an interactive chat prompt.

---

## 💬 Example Session

```
📄 Loading PDF: research-paper.pdf
✅ Extracted 12 page(s) of text.
🔪 Split into 34 chunk(s).
🗂️  Building in-memory vector store…
✅ Vector store ready (vocab size: 4821).

🤖 PDF RAG is ready! Ask anything about your document.
Type "exit" or "quit" to stop.

You: What is the main conclusion of this paper?
Assistant: Based on Chunk 3, the paper concludes that...

You: Can you explain the methodology used?
Assistant: According to Chunks 1 and 2, the methodology involves...

You: exit
👋 Goodbye!
```

---

## 🔧 How It Works

```
PDF File
   │
   ▼
[PDF Parser]         — Extracts raw text from all pages
   │
   ▼
[Text Chunker]       — Splits into overlapping windows (1500 chars, 200 overlap)
   │
   ▼
[TF-IDF Vectorizer]  — Builds term-frequency vectors for each chunk
   │
   ▼
[Vector Store]       — In-memory store, no external DB needed
   │
   ▼  ← Your Question
[Retriever]          — Cosine similarity search, returns top-4 chunks
   │
   ▼
[Claude claude-sonnet-4-20250514]    — Answers strictly from retrieved context
   │
   ▼
Answer ✅
```

---

## ⚙️ Configuration (in `src/index.js`)

| Parameter | Default | Description |
|-----------|---------|-------------|
| `chunkSize` | 1500 | Characters per chunk |
| `overlap` | 200 | Overlap between chunks |
| `topK` | 4 | Number of chunks retrieved per query |
| `max_tokens` | 1024 | Max tokens in Claude's response |

---

## 📦 Dependencies

- [`@anthropic-ai/sdk`](https://www.npmjs.com/package/@anthropic-ai/sdk) — Claude API client
- [`pdf-parse`](https://www.npmjs.com/package/pdf-parse) — PDF text extraction
- [`chalk`](https://www.npmjs.com/package/chalk) — Colored terminal output
