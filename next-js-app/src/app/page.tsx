"use client";

import { useCompletion } from "@ai-sdk/react";
import { useEffect, useState, useRef, useCallback } from "react";
import {
  PromptInput,
  PromptInputBody,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputTools,
  PromptInputSubmit,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";

/* ─────────────── Types ─────────────── */
type Message = { id: string; role: "user" | "assistant"; content: string };

type TableDef = {
  headers: string[];
  rows: string[][];
};

type Attachments = {
  image: { name: string; base64: string } | null;
  table: TableDef | null;
  pdf: { name: string; base64: string } | null;
};

/* ─────────────── Constants ─────────────── */
const staticEmails = [
  "shivam.gupta@beyblade.com",
  "tyson.granger@beyblade.com",
  "kai.hiwatari@beyblade.com",
  "ray.kon@beyblade.com",
  "max.tate@beyblade.com",
  "yuvan.kanta@beyblade.com",
  ...Array.from({ length: 94 }).map((_, i) => `user.${i + 1}@beyblade.com`),
];
const mentionNames = staticEmails.map((e) => e.split("@")[0]);

const SLASH_COMMANDS = [
  { cmd: "image", icon: "🖼️", label: "Attach Image", desc: "Upload a local image" },
  { cmd: "table", icon: "📊", label: "Create Table", desc: "Build a custom table" },
  { cmd: "pdf", icon: "📄", label: "Attach PDF", desc: "Upload a PDF (base64)" },
];

/* ─────────────── Helpers ─────────────── */
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1]); // strip data URL prefix
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function extractMentions(text: string): string[] {
  const regex = /@(\w+(\.\w+)*)/g;
  const matches = text.match(regex);
  if (!matches) return [];
  return matches.map((m) => m.slice(1)).filter((n) => mentionNames.includes(n));
}

/* ─────────────── Table Builder Modal ─────────────── */
function TableBuilderModal({
  onConfirm,
  onClose,
}: {
  onConfirm: (table: TableDef) => void;
  onClose: () => void;
}) {
  const [cols, setCols] = useState(3);
  const [rowCount, setRowCount] = useState(2);
  const [headers, setHeaders] = useState<string[]>(["Col A", "Col B", "Col C"]);
  const [rows, setRows] = useState<string[][]>([
    ["", "", ""],
    ["", "", ""],
  ]);

  const rebuildMatrix = (newCols: number, newRows: number) => {
    const newHeaders = Array.from({ length: newCols }, (_, i) => headers[i] ?? `Col ${String.fromCharCode(65 + i)}`);
    const newMatrix = Array.from({ length: newRows }, (_, ri) =>
      Array.from({ length: newCols }, (_, ci) => rows[ri]?.[ci] ?? "")
    );
    setHeaders(newHeaders);
    setRows(newMatrix);
  };

  const handleColChange = (n: number) => {
    const c = Math.max(1, Math.min(10, n));
    setCols(c);
    rebuildMatrix(c, rowCount);
  };

  const handleRowChange = (n: number) => {
    const r = Math.max(1, Math.min(20, n));
    setRowCount(r);
    rebuildMatrix(cols, r);
  };

  const setHeader = (i: number, val: string) => {
    setHeaders((h) => h.map((v, idx) => (idx === i ? val : v)));
  };

  const setCell = (ri: number, ci: number, val: string) => {
    setRows((prev) => prev.map((row, r) => row.map((cell, c) => (r === ri && c === ci ? val : cell))));
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-2xl mx-4 flex flex-col max-h-[90vh] overflow-hidden border border-zinc-200 dark:border-zinc-700">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-700">
          <div className="flex items-center gap-2">
            <span className="text-xl">📊</span>
            <h2 className="text-lg font-bold text-zinc-800 dark:text-zinc-100">Table Builder</h2>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-red-500 text-2xl leading-none transition-colors"
          >
            ×
          </button>
        </div>

        {/* Controls */}
        <div className="flex gap-6 px-6 py-3 bg-zinc-50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-700">
          <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-300">
            Columns
            <input
              type="number"
              value={cols}
              min={1}
              max={10}
              onChange={(e) => handleColChange(parseInt(e.target.value) || 1)}
              className="w-16 border border-zinc-300 dark:border-zinc-600 rounded px-2 py-1 text-sm bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-300">
            Rows
            <input
              type="number"
              value={rowCount}
              min={1}
              max={20}
              onChange={(e) => handleRowChange(parseInt(e.target.value) || 1)}
              className="w-16 border border-zinc-300 dark:border-zinc-600 rounded px-2 py-1 text-sm bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </label>
        </div>

        {/* Table Editor */}
        <div className="flex-1 overflow-auto p-4">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                {headers.map((h, ci) => (
                  <th key={ci} className="p-0 border border-zinc-300 dark:border-zinc-600">
                    <input
                      value={h}
                      onChange={(e) => setHeader(ci, e.target.value)}
                      placeholder={`Header ${ci + 1}`}
                      className="w-full px-2 py-1.5 bg-blue-50 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200 font-semibold outline-none focus:bg-blue-100 dark:focus:bg-blue-900/50 placeholder-blue-300"
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri} className={ri % 2 === 0 ? "bg-white dark:bg-zinc-900" : "bg-zinc-50 dark:bg-zinc-800/50"}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="p-0 border border-zinc-300 dark:border-zinc-600">
                      <input
                        value={cell}
                        onChange={(e) => setCell(ri, ci, e.target.value)}
                        placeholder="..."
                        className="w-full px-2 py-1.5 bg-transparent outline-none focus:bg-blue-50 dark:focus:bg-blue-900/20 text-zinc-800 dark:text-zinc-200 placeholder-zinc-300 dark:placeholder-zinc-600"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-zinc-200 dark:border-zinc-700">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm({ headers, rows })}
            className="px-5 py-2 text-sm rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors shadow"
          >
            Attach Table
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────── Render table inline ─────────────── */
function InlineTable({ table }: { table: TableDef }) {
  return (
    <div className="mt-2 overflow-auto rounded-lg border border-white/20 text-xs">
      <table className="min-w-full border-collapse">
        <thead>
          <tr>
            {table.headers.map((h, i) => (
              <th key={i} className="px-2 py-1 bg-white/10 text-white/80 font-semibold border border-white/20 whitespace-nowrap">
                {h || `Col ${i + 1}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, ri) => (
            <tr key={ri}>
              {row.map((cell, ci) => (
                <td key={ci} className="px-2 py-1 border border-white/20 text-white/70">
                  {cell || "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ─────────────── Main Page ─────────────── */
export default function CompletionStreamPage() {
  const [mounted, setMounted] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [slashSuggestions, setSlashSuggestions] = useState<typeof SLASH_COMMANDS>([]);
  const [attachments, setAttachments] = useState<Attachments>({ image: null, table: null, pdf: null });
  const [showTableBuilder, setShowTableBuilder] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setMounted(true), []);

  const { completion, input, handleInputChange, isLoading, error, stop, setInput, complete } = useCompletion({
    api: "/api/completion",
    onFinish: (_prompt, completion) => {
      setMessages((prev) => [...prev, { id: Date.now().toString(), role: "assistant", content: completion }]);
    },
  });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, completion]);

  /* ── Input Change Handler ── */
  const onInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    handleInputChange(e as unknown as React.ChangeEvent<HTMLInputElement>);
    const val = e.target.value;

    // Slash command detection
    const lastSlashPos = val.lastIndexOf("/");
    if (lastSlashPos !== -1 && (lastSlashPos === 0 || val[lastSlashPos - 1] === " ")) {
      const query = val.slice(lastSlashPos + 1);
      if (!query.includes(" ")) {
        const filtered = SLASH_COMMANDS.filter((c) => c.cmd.toLowerCase().includes(query.toLowerCase()));
        setSlashSuggestions(filtered);
        setShowSlashMenu(filtered.length > 0);
        setShowSuggestions(false);
        return;
      }
    }
    setShowSlashMenu(false);

    // @mention detection
    const lastAtPos = val.lastIndexOf("@");
    if (lastAtPos !== -1 && (lastAtPos === 0 || val[lastAtPos - 1] === " ")) {
      const query = val.slice(lastAtPos + 1);
      if (!query.includes(" ")) {
        const filtered = mentionNames.filter((n) => n.toLowerCase().includes(query.toLowerCase())).slice(0, 5);
        setSuggestions(filtered);
        setShowSuggestions(filtered.length > 0);
        return;
      }
    }
    setShowSuggestions(false);
  };

  /* ── Mention Select ── */
  const handleSuggestionClick = (name: string) => {
    const lastAtPos = input.lastIndexOf("@");
    if (lastAtPos !== -1) {
      setInput(input.slice(0, lastAtPos) + `@${name} `);
      setShowSuggestions(false);
      inputRef.current?.focus();
    }
  };

  /* ── Slash Command Select ── */
  const handleSlashCmdClick = useCallback(
    (cmd: string) => {
      const lastSlashPos = input.lastIndexOf("/");
      const newInput = lastSlashPos !== -1 ? input.slice(0, lastSlashPos) : input;
      setInput(newInput);
      setShowSlashMenu(false);

      if (cmd === "image") {
        imageInputRef.current?.click();
      } else if (cmd === "table") {
        setShowTableBuilder(true);
      } else if (cmd === "pdf") {
        pdfInputRef.current?.click();
      }
      inputRef.current?.focus();
    },
    [input, setInput]
  );

  /* ── File Upload: Image ── */
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const base64 = await fileToBase64(file);
    setAttachments((prev) => ({ ...prev, image: { name: file.name, base64 } }));
    e.target.value = ""; // reset
  };

  /* ── File Upload: PDF ── */
  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const base64 = await fileToBase64(file);
    setAttachments((prev) => ({ ...prev, pdf: { name: file.name, base64 } }));
    e.target.value = "";
  };

  /* ── Table Confirm ── */
  const handleTableConfirm = (table: TableDef) => {
    setAttachments((prev) => ({ ...prev, table }));
    setShowTableBuilder(false);
    inputRef.current?.focus();
  };

  /* ── Submit ── */
  const handleSubmit = (_message: PromptInputMessage) => {
    const hasContent = input.trim() || attachments.image || attachments.table || attachments.pdf;
    if (!hasContent || isLoading) return;

    const payload = {
      raw_text: input,
      mentions: extractMentions(input),
      images: attachments.image ? { name: attachments.image.name, data: attachments.image.base64 } : undefined,
      tables: attachments.table ? attachments.table : undefined,
      pdfs: attachments.pdf ? { name: attachments.pdf.name, data: attachments.pdf.base64 } : undefined,
    };

    const strPayload = JSON.stringify(payload);
    setMessages((prev) => [...prev, { id: Date.now().toString(), role: "user", content: strPayload }]);
    complete(strPayload);

    setInput("");
    setAttachments({ image: null, table: null, pdf: null });
    setShowSuggestions(false);
    setShowSlashMenu(false);
  };

  if (!mounted) {
    return <div className="flex flex-col w-full max-w-md py-24 mx-auto">Loading...</div>;
  }

  return (
    <>
      {/* Hidden file inputs */}
      <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
      <input ref={pdfInputRef} type="file" accept="application/pdf" className="hidden" onChange={handlePdfUpload} />

      {/* Table Builder Modal */}
      {showTableBuilder && (
        <TableBuilderModal onConfirm={handleTableConfirm} onClose={() => setShowTableBuilder(false)} />
      )}

      <div className="flex flex-col w-full max-w-2xl h-screen mx-auto relative pt-10 pb-36">
        {/* ── Messages ── */}
        <div className="flex-1 overflow-y-auto px-4 space-y-4" ref={scrollRef}>
          {messages.length === 0 && (
            <div className="text-center text-zinc-400 mt-20 text-sm">
              <p className="text-2xl mb-2">💬</p>
              <p>No messages yet. Try <span className="font-mono bg-zinc-100 dark:bg-zinc-800 px-1 rounded">/image</span>, <span className="font-mono bg-zinc-100 dark:bg-zinc-800 px-1 rounded">/table</span>, or <span className="font-mono bg-zinc-100 dark:bg-zinc-800 px-1 rounded">/pdf</span> to attach files!</p>
            </div>
          )}

          {messages.map((m) => {
            let content = m.content;
            let img: { name: string; base64: string } | null = null;
            let table: TableDef | null = null;
            let pdf: { name: string; base64: string } | null = null;

            if (m.role === "user") {
              try {
                const p = JSON.parse(m.content);
                content = p.raw_text;
                if (p.images) img = p.images;
                if (p.tables) table = p.tables;
                if (p.pdfs) pdf = p.pdfs;
              } catch {}
            }

            return (
              <div key={m.id} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm ${
                    m.role === "user"
                      ? "bg-blue-600 text-white"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  }`}
                >
                  {content && <div className="whitespace-pre-wrap text-sm">{content}</div>}

                  {/* Image preview */}
                  {img && (
                    <div className="mt-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`data:image/*;base64,${img.base64}`}
                        alt={img.name}
                        className="max-w-xs max-h-48 rounded-lg object-cover border border-white/20"
                      />
                      <p className="text-[10px] mt-1 text-white/60 font-mono">{img.name}</p>
                    </div>
                  )}

                  {/* Table preview */}
                  {table && <InlineTable table={table} />}

                  {/* PDF chip */}
                  {pdf && (
                    <div className="mt-2 flex items-center gap-2 bg-white/10 rounded-lg px-3 py-2">
                      <span className="text-lg">📄</span>
                      <div>
                        <p className="text-xs font-semibold text-white">{pdf.name}</p>
                        <p className="text-[10px] text-white/60">PDF · base64 encoded</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Streaming */}
          {isLoading && completion && (
            <div className="flex flex-col items-start">
              <div className="max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm whitespace-pre-wrap">
                {completion}
              </div>
            </div>
          )}
          {isLoading && !completion && (
            <div className="flex items-start gap-2">
              <div className="bg-zinc-100 dark:bg-zinc-800 rounded-2xl px-4 py-2.5 text-sm text-zinc-400 animate-pulse">
                AI is thinking…
              </div>
            </div>
          )}
          {error && <div className="text-red-500 text-sm px-4">{error.message}</div>}
        </div>

        {/* ── Input Area ── */}
        <div className="fixed bottom-0 w-full max-w-2xl mx-auto left-0 right-0 p-4 bg-zinc-50 dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 shadow-2xl z-50 flex flex-col gap-2">
          {/* Attachment Chips */}
          {(attachments.image || attachments.table || attachments.pdf) && (
            <div className="flex gap-2 flex-wrap">
              {attachments.image && (
                <div className="flex items-center gap-1.5 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700 text-blue-700 dark:text-blue-300 rounded-full px-3 py-1 text-xs font-medium">
                  🖼️
                  <span className="max-w-[120px] truncate">{attachments.image.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((p) => ({ ...p, image: null }))}
                    className="ml-1 text-blue-400 hover:text-red-500 font-bold text-sm leading-none"
                  >
                    ×
                  </button>
                </div>
              )}
              {attachments.table && (
                <div className="flex items-center gap-1.5 bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-700 text-green-700 dark:text-green-300 rounded-full px-3 py-1 text-xs font-medium">
                  📊
                  <span>{attachments.table.headers.length} cols × {attachments.table.rows.length} rows</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((p) => ({ ...p, table: null }))}
                    className="ml-1 text-green-400 hover:text-red-500 font-bold text-sm leading-none"
                  >
                    ×
                  </button>
                </div>
              )}
              {attachments.pdf && (
                <div className="flex items-center gap-1.5 bg-orange-50 dark:bg-orange-900/30 border border-orange-200 dark:border-orange-700 text-orange-700 dark:text-orange-300 rounded-full px-3 py-1 text-xs font-medium">
                  📄
                  <span className="max-w-[120px] truncate">{attachments.pdf.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((p) => ({ ...p, pdf: null }))}
                    className="ml-1 text-orange-400 hover:text-red-500 font-bold text-sm leading-none"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Menus + PromptInput wrapper */}
          <div className="relative">
            {/* Slash Command Menu */}
            {showSlashMenu && (
              <div className="absolute bottom-full left-0 right-0 mb-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-2xl overflow-hidden z-[60]">
                <div className="px-3 py-1.5 text-[10px] uppercase font-bold text-zinc-400 border-b border-zinc-100 dark:border-zinc-800 tracking-widest">
                  Slash Commands
                </div>
                <ul className="py-1">
                  {slashSuggestions.map((s) => (
                    <li
                      key={s.cmd}
                      className="px-3 py-2.5 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-3 transition-colors"
                      onMouseDown={(e) => { e.preventDefault(); handleSlashCmdClick(s.cmd); }}
                    >
                      <span className="text-xl w-7 text-center">{s.icon}</span>
                      <div>
                        <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                          <span className="text-blue-500 font-mono">/{s.cmd}</span>
                          {" — "}{s.label}
                        </div>
                        <div className="text-xs text-zinc-400">{s.desc}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* @Mention Menu */}
            {showSuggestions && (
              <div className="absolute bottom-full left-0 w-56 mb-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-2xl overflow-hidden z-[60]">
                <div className="px-3 py-1.5 text-[10px] uppercase font-bold text-zinc-400 border-b border-zinc-100 dark:border-zinc-800 tracking-widest">
                  Mention
                </div>
                <ul className="py-1">
                  {suggestions.map((name) => (
                    <li
                      key={name}
                      className="px-3 py-2 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm flex items-center gap-2 transition-colors"
                      onMouseDown={(e) => { e.preventDefault(); handleSuggestionClick(name); }}
                    >
                      <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400 text-xs flex items-center justify-center font-bold flex-shrink-0">
                        {name[0].toUpperCase()}
                      </div>
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">@{name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* PromptInput */}
            <PromptInput onSubmit={handleSubmit}>
              <PromptInputBody>
                <PromptInputTextarea
                  ref={inputRef}
                  value={input}
                  onChange={onInputChange}
                  placeholder="Ask anything… or type / for commands, @ to mention"
                  autoComplete="off"
                />
              </PromptInputBody>
              <PromptInputFooter>
                <PromptInputTools />
                <PromptInputSubmit
                  status={isLoading ? "streaming" : undefined}
                  onStop={stop}
                  disabled={!isLoading && !input.trim() && !attachments.image && !attachments.table && !attachments.pdf}
                />
              </PromptInputFooter>
            </PromptInput>
          </div>
        </div>
      </div>
    </>
  );
}