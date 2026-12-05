import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { Note, NoteSummary, deleteNote, getNote, listNotes, newId, putNote } from "./notes";

const NoteId = z
  .string()
  .regex(/^n_[0-9a-f]{8}$/, "A note id looks like 'n_3f9c1a2b'. Call list_notes to find it.")
  .describe("The note's id, as returned by list_notes or create_note, for example 'n_3f9c1a2b'");

/** A recoverable error the model can read and act on, instead of a thrown exception. */
const fail = (text: string) => ({ isError: true as const, content: [{ type: "text" as const, text }] });

/**
 * Builds a fresh McpServer for one request. The KV binding comes from this
 * request's env, so nothing here outlives the request it answers.
 */
export function buildServer(env: Env): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-02", version: "1.0.0" });

  server.registerTool(
    "list_notes",
    {
      title: "List notes",
      description:
        "List the saved account notes, newest first within a page, as id, title and tags (not the full text). Use this to see what notes exist or to find a note's id before reading or deleting it. To read one note in full, use get_note.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(50).default(20).describe("How many notes to return, 1 to 50. Default 20."),
        cursor: z.string().max(1000).optional().describe("The nextCursor from a previous list_notes call, to get the next page"),
      }),
      outputSchema: z.object({ notes: z.array(NoteSummary), nextCursor: z.string().optional() }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ limit, cursor }) => {
      const page = await listNotes(env.NOTES, { limit, cursor });
      page.notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const lines = page.notes.map((n) => `- ${n.id}: ${n.title}${n.tags.length ? ` [${n.tags.join(", ")}]` : ""}`);
      const text = page.notes.length
        ? `${page.notes.length} note(s):\n${lines.join("\n")}${page.nextCursor ? "\nMore notes exist: call list_notes again with nextCursor." : ""}`
        : "There are no notes yet. Use create_note to add one.";
      return { content: [{ type: "text", text }], structuredContent: page };
    },
  );

  server.registerTool(
    "get_note",
    {
      title: "Read a note",
      description:
        "Read one account note in full (title, body, tags) by its id. Use this when the user wants the content of a specific note. If you don't know the id, call list_notes first.",
      inputSchema: z.object({ id: NoteId }),
      outputSchema: Note,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      const note = await getNote(env.NOTES, id);
      if (!note) return fail(`No note has the id "${id}". Call list_notes to see the notes that exist and their ids.`);
      return { content: [{ type: "text", text: `${note.title}\n\n${note.body}` }], structuredContent: note };
    },
  );

  server.registerTool(
    "create_note",
    {
      title: "Create a note",
      description:
        "Save a new account note, for example what a customer said on a call or a follow-up to remember. Use this when the user asks to note, save or remember something. Returns the new note with its id.",
      inputSchema: z.object({
        title: z.string().trim().min(1).max(120).describe("A short title, up to 120 characters, for example 'Call with Al-Fatah Traders'"),
        body: z.string().trim().min(1).max(5000).describe("The note's text, up to 5,000 characters"),
        tags: z
          .array(z.string().trim().toLowerCase().min(1).max(30))
          .max(5)
          .default([])
          .describe("Up to 5 short lowercase tags, for example ['follow-up', 'pricing']"),
      }),
      outputSchema: Note,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ title, body, tags }) => {
      const note: Note = { id: newId(), title, body, tags: [...new Set(tags)], createdAt: new Date().toISOString() };
      await putNote(env.NOTES, note);
      return { content: [{ type: "text", text: `Saved note ${note.id}: ${note.title}` }], structuredContent: note };
    },
  );

  server.registerTool(
    "delete_note",
    {
      title: "Delete a note",
      description:
        "Permanently delete one account note by its id. This cannot be undone, so only use it when the user clearly asks to delete that note. If you don't know the id, call list_notes first.",
      inputSchema: z.object({ id: NoteId }),
      outputSchema: z.object({ deleted: z.literal(true), id: z.string(), title: z.string() }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      const note = await getNote(env.NOTES, id);
      if (!note) return fail(`No note has the id "${id}", so nothing was deleted. Call list_notes to see the notes that exist.`);
      await deleteNote(env.NOTES, id);
      return {
        content: [{ type: "text", text: `Deleted note ${id}: ${note.title}` }],
        structuredContent: { deleted: true as const, id, title: note.title },
      };
    },
  );

  return server;
}
