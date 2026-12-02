// End-to-end test: starts the built server over stdio with a temporary data folder
// and calls every tool like Claude would. Run: npm test (after npm run build).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "plumbws-mcp-test-"));
if (process.env.SEED) fs.copyFileSync(process.env.SEED, path.join(dir, "PlumbWS-workspace.json"));
const transport = new StdioClientTransport({ command: process.execPath, args: [path.join(here, "../dist/plumbws-mcp.mjs")], env: { ...process.env, PLUMBWS_DIR: dir }, stderr: "ignore" });
const client = new Client({ name: "smoke", version: "1" });
await client.connect(transport);

let failed = 0;
async function call(name, args = {}, expectError = false) {
  const r = await client.callTool({ name, arguments: args });
  const t = r.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
  const ok = !!r.isError === expectError;
  if (!ok) failed++;
  console.log(`${ok ? "✔" : "✘"} ${name}${expectError ? " (expected error)" : ""}: ${t.split("\n")[0].slice(0, 110)}${r.content.some((c) => c.type === "image") ? "  [+PNG image]" : ""}`);
  return { r, t };
}
const idOf = (t) => t.match(/id: (\w+)/)?.[1];

const tools = (await client.listTools()).tools.map((t) => t.name);
console.log(`${tools.length} tools: ${tools.join(", ")}`);
await call("workspace_overview");
const doc = await call("create_document", {
  title: "MCP test: TCP handshake",
  folder: "Networking/Basics",
  markdown: `Intro with **bold**, *italic*, \`code\` and a [link](https://example.com).\n\n## Steps\n1. SYN\n2. SYN-ACK\n3. ACK\n\n- [ ] read RFC 793\n- [x] draw it\n\n| Flag | Meaning |\n| --- | --- |\n| SYN | start |\n\n\`\`\`plumb-sequence\nClient > Server: SYN\nServer > Client: SYN-ACK\nClient > Server: ACK\n\`\`\`\n\nWhat does SYN mean? :: Synchronize sequence numbers\nHow many steps? :: Three`,
});
const id = idOf(doc.t);
await call("read_document", { document: id });
await call("search", { query: "syn-ack" });
await call("update_document", { document: "MCP test: TCP handshake", markdown: "See also [[Other page]].", mode: "append" });
await call("add_flashcards", { document: id, cards: [{ question: "Port of HTTPS?", answer: "443" }, { question: "How many steps?", answer: "Three" }] });
const cards = await call("list_flashcards", {});
const cardId = cards.t.match(/\[(\w+)\]/)?.[1];
await call("grade_flashcard", { card_id: cardId, grade: "good" });
await call("diagram_syntax", { type: "flowchart" });
await call("render_diagram", { type: "flowchart", code: "Start [shape: oval] > Middle > End" });
await call("render_diagram", { type: "flowchart", code: "Group {\n  A" }, true);
await call("add_diagram", { document: id, type: "architecture", code: "Web [icon: globe]\nAPI [icon: server]\nDB [icon: database]\nWeb > API > DB", heading: "Architecture" });
await call("update_diagram", { document: id, diagram: "Diagram 2", code: "Web [icon: globe]\nDB [icon: database]\nWeb > DB" });
const proj = await call("create_project", { title: "MCP Test Project", description: "made by the test", pages: [{ title: "Overview", markdown: "[toc]\n\n# Goals\nShip it.", children: [{ title: "Details", markdown: "Q1 :: A1" }] }] });
await call("create_document", { title: "Extra page", markdown: "hi", project: "MCP Test Project", parent_page: "Overview" });
await call("list_projects", {});
await call("create_board", { title: "MCP Board", tasks: [{ title: "Write docs", due: "2026-12-10" }] });
await call("add_task", { board: "MCP Board", title: "Test", priority: "high", document: id });
await call("update_task", { board: "MCP Board", task: "Write docs", column: "Done" });
await call("list_boards", {});
await call("create_course", { title: "MCP Course", lessons: [{ document: id }, { title: "Lesson 2", markdown: "Body" }] });
await call("mark_lesson", { course: "MCP Course", lesson: "1" });
await call("list_courses", {});
await call("list_documents", { folder: "Networking" });
await call("move_to_trash", { document: id });
await call("list_documents", { trash: true });
await call("move_to_trash", { document: id, restore: true });
await call("read_document", { document: "does not exist" }, true);
const res = await client.listResources();
console.log(`✔ resources: ${res.resources.length} listed`);
const prompts = await client.listPrompts();
console.log(`✔ prompts: ${prompts.prompts.map((p) => p.name).join(", ")}`);

// the file must still be a valid PlumbWS workspace
const ws = JSON.parse(fs.readFileSync(path.join(dir, "PlumbWS-workspace.json"), "utf8"));
console.log(`workspace: app=${ws.app} device=${ws.device} files=${ws.files.length} cards=${ws.cards.length} boards=${ws.boards.length} projects=${ws.projects.length}`);
if (process.env.KEEP) console.log("kept at " + dir);
else fs.rmSync(dir, { recursive: true, force: true });
await client.close();
if (failed) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
console.log("All checks passed.");
