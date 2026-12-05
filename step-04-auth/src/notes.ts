import { z } from "zod";

/** One note as stored in KV and returned to the model. */
export const Note = z.object({
  id: z.string().describe("The note's id, for example 'n_3f9c1a2b'"),
  title: z.string(),
  body: z.string(),
  tags: z.array(z.string()),
  createdAt: z.string().describe("ISO 8601 timestamp"),
});
export type Note = z.infer<typeof Note>;

/** The short form list_notes returns, so a long list stays small. */
export const NoteSummary = Note.pick({ id: true, title: true, tags: true, createdAt: true });
export type NoteSummary = z.infer<typeof NoteSummary>;

/** Whose notes we are touching: always from the verified token, never from tool input. */
export interface Owner {
  orgId: string;
  userId: string;
}

// Every key starts with the company and the user, so listing one prefix can
// only ever return that user's notes in that company.
const prefix = (o: Owner) => `org:${o.orgId}:user:${o.userId}:note:`;
const key = (o: Owner, id: string) => `${prefix(o)}${id}`;

export const newId = () => `n_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;

export async function putNote(kv: KVNamespace, owner: Owner, note: Note): Promise<void> {
  // The summary goes in KV metadata, so listing never reads every note body.
  const summary: NoteSummary = { id: note.id, title: note.title, tags: note.tags, createdAt: note.createdAt };
  await kv.put(key(owner, note.id), JSON.stringify(note), { metadata: summary });
}

export async function getNote(kv: KVNamespace, owner: Owner, id: string): Promise<Note | null> {
  const raw = await kv.get(key(owner, id));
  return raw === null ? null : Note.parse(JSON.parse(raw));
}

export async function deleteNote(kv: KVNamespace, owner: Owner, id: string): Promise<void> {
  await kv.delete(key(owner, id));
}

export async function listNotes(
  kv: KVNamespace,
  owner: Owner,
  opts: { limit: number; cursor?: string },
): Promise<{ notes: NoteSummary[]; nextCursor?: string }> {
  const page = await kv.list<NoteSummary>({ prefix: prefix(owner), limit: opts.limit, cursor: opts.cursor });
  const notes = page.keys.flatMap((k) => (k.metadata ? [k.metadata] : []));
  return { notes, nextCursor: page.list_complete ? undefined : page.cursor };
}
