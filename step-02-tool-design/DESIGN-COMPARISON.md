# Bad tool design vs good tool design

`src/bad-design.ts` holds one deliberately bad tool, `notes`, that is **not** registered on the server. This compares it with the four real tools in `src/server.ts`.

| | Bad: `notes(action, data)` | Good: `list_notes`, `get_note`, `create_note`, `delete_note` |
| --- | --- | --- |
| **Name** | One vague noun for four jobs. The model can't tell from the name what will happen. | A verb and a noun per job, so the name alone says what the call does. |
| **Description** | None. The model has to guess when to call it. | Says what the tool does, **when** to use it and which tool to use instead (for example "If you don't know the id, call list_notes first"). |
| **Input schema** | `action` is any string and `data` is `any`. The model invents values such as `"remove"` or `"delete"`, which fail. | Required fields, length limits, a pattern for ids and a default page size. The model sees the exact shape in the JSON Schema. |
| **Annotations** | None, so the client can't warn the user that one action deletes data. | `readOnlyHint` on the read tools, `destructiveHint` on `delete_note`, so Claude and ChatGPT can ask before deleting. |
| **Output** | `"ok"` whatever happened. The model can't confirm or quote what changed. | A short text summary plus `structuredContent` that matches an `outputSchema`. |
| **Errors** | Throws, so the model sees an opaque failure and usually gives up. | Returns `isError: true` with the next step to take ("Call list_notes to see the notes that exist"), so the model can fix the call and retry. |

**Why the good version gets called correctly more often:** the model chooses a tool only from its name, description and input schema. Each good tool answers the three questions the model has before calling it: is this the right tool, what do I pass, and what do I do if it fails. The bad tool answers none of them, so every call is a guess.
