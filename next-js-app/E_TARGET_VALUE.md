# How `e.target.value` Powers Custom Slash Commands & @Mentions

## The Core Idea

`PromptInputTextarea` from `@ai-sdk/ui-utils` (elements.ai-sdk.dev) renders a `<textarea>`. Like any controlled input, every keystroke fires an `onChange` event. The `e.target.value` on that event holds the full current string in the textarea — and that single string is all we need to detect `/commands` and `@mentions` in real time.

---

## The Override Pattern

```tsx
<PromptInputTextarea
  value={input}
  onChange={onInputChange}          // ← our custom handler intercepts here
  placeholder="Ask anything…"
/>
```

`PromptInputTextarea` spreads all standard `<textarea>` props onto the underlying DOM element, so passing `onChange` gives us a normal `React.ChangeEvent<HTMLTextAreaElement>`. No monkey-patching or wrapping required — we just own the handler.

---

## The Handler — Step by Step

```ts
// page.tsx
const onInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
  handleInputChange(e as unknown as React.ChangeEvent<HTMLInputElement>); // sync to useCompletion
  const val = e.target.value;   // ← the full textarea string, every keystroke

  // ── 1. Slash command detection ──────────────────────────────────────────
  const lastSlashPos = val.lastIndexOf("/");
  if (
    lastSlashPos !== -1 &&
    (lastSlashPos === 0 || val[lastSlashPos - 1] === " ")
  ) {
    const query = val.slice(lastSlashPos + 1);   // text after the /
    if (!query.includes(" ")) {                  // still mid-token
      const filtered = SLASH_COMMANDS.filter((c) =>
        c.cmd.toLowerCase().includes(query.toLowerCase())
      );
      setSlashSuggestions(filtered);
      setShowSlashMenu(filtered.length > 0);
      setShowSuggestions(false);
      return;
    }
  }
  setShowSlashMenu(false);

  // ── 2. @mention detection ────────────────────────────────────────────────
  const lastAtPos = val.lastIndexOf("@");
  if (
    lastAtPos !== -1 &&
    (lastAtPos === 0 || val[lastAtPos - 1] === " ")
  ) {
    const query = val.slice(lastAtPos + 1);      // text after the @
    if (!query.includes(" ")) {
      const filtered = mentionNames
        .filter((n) => n.toLowerCase().includes(query.toLowerCase()))
        .slice(0, 5);
      setSuggestions(filtered);
      setShowSuggestions(filtered.length > 0);
      return;
    }
  }
  setShowSuggestions(false);
};
```

### Why two checks per trigger character?

| Condition | What it prevents |
|---|---|
| `lastSlashPos !== -1` | no `/` in string → skip entirely |
| `lastSlashPos === 0 \|\| val[lastSlashPos - 1] === " "` | `/` inside a word (e.g. `http://`) doesn't open menu |
| `!query.includes(" ")` | user typed a space after `/cmd` → they finished, close menu |

The same three-guard pattern applies to `@`.

---

## What Happens After Selection

### Slash command selected

```ts
const handleSlashCmdClick = (cmd: string) => {
  const lastSlashPos = input.lastIndexOf("/");
  const newInput = lastSlashPos !== -1 ? input.slice(0, lastSlashPos) : input;
  setInput(newInput);        // strip the /cmd token from the textarea
  setShowSlashMenu(false);

  if (cmd === "image")  imageInputRef.current?.click();   // open file picker
  if (cmd === "table")  setShowTableBuilder(true);        // open modal
  if (cmd === "pdf")    pdfInputRef.current?.click();
};
```

`setInput` from `useCompletion` writes back into the controlled `value` prop, so the textarea clears the `/cmd` text.

### @mention selected

```ts
const handleSuggestionClick = (name: string) => {
  const lastAtPos = input.lastIndexOf("@");
  if (lastAtPos !== -1) {
    setInput(input.slice(0, lastAtPos) + `@${name} `);  // replace partial @query
    setShowSuggestions(false);
  }
};
```

The partial `@sh` becomes `@shivam.gupta ` — note the trailing space so the user can keep typing.

---

## On Submit — Extracting Mentions from `e.target.value`

When the form submits, `extractMentions` runs over the final `input` string (the same value that lived in `e.target.value` throughout):

```ts
function extractMentions(text: string): string[] {
  const regex = /@(\w+(\.\w+)*)/g;
  return (text.match(regex) ?? [])
    .map((m) => m.slice(1))                        // strip leading @
    .filter((n) => mentionNames.includes(n));      // validate against known names
}
```

The result is attached to the API payload:

```ts
const payload = {
  raw_text: input,
  mentions: extractMentions(input),   // ← ["shivam.gupta"]
  images:   ...,
  tables:   ...,
  pdfs:     ...,
};
```

---

## Data Flow Diagram

```
User types in PromptInputTextarea
        │
        ▼  onChange fires
   onInputChange(e)
        │
        ├─ e.target.value ──► slash check ──► setSlashSuggestions / setShowSlashMenu
        │
        ├─ e.target.value ──► @mention check ──► setSuggestions / setShowSuggestions
        │
        └─ handleInputChange(e) ──► useCompletion updates `input` state
                                          │
                                          ▼
                              value={input} on PromptInputTextarea
                              (controlled — React owns the DOM)

On submit:
   input (string) ──► extractMentions() ──► payload.mentions
                 └──► payload.raw_text
```

---

## Key Constraint: Controlled Component

Because `value={input}` is always set, React owns the textarea's content. `e.target.value` is reliable — it always equals `input` from the previous render plus whatever the user just typed. This means:

- Reading `e.target.value` is safe mid-keystroke (no async lag)
- `setInput("")` on submit immediately clears the textarea
- `form.reset()` inside `PromptInput` has no effect — React re-syncs the DOM to the controlled value instantly
