import { useState } from "react";
import { ChevronDown } from "../icons";
import { cn } from "../lib/utils";

interface Notice {
  name: string;
  license: string;
  holder?: string;
}

// Licences checked against each package's own metadata. Not exhaustive: the
// full transitive list ships with the app's dependency licence files.
const NOTICES: Notice[] = [
  { name: "Electron", license: "MIT" },
  { name: "React", license: "MIT" },
  { name: "Tailwind CSS", license: "MIT" },
  { name: "Radix UI", license: "MIT" },
  { name: "better-sqlite3", license: "MIT" },
  { name: "Firebase JS SDK", license: "Apache-2.0" },
  { name: "Qdrant JS client", license: "Apache-2.0" },
  { name: "Hanken Grotesk (font)", license: "SIL OFL 1.1" },
  { name: "Source Serif 4 (font)", license: "SIL OFL 1.1" },
  { name: "JetBrains Mono (font)", license: "SIL OFL 1.1" },
];

const OPENWHISPR_MIT = `MIT License

Copyright (c) 2024 OpenWhispr Team

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

export default function OpenSourceLicenses() {
  const [open, setOpen] = useState(false);

  return (
    <section aria-labelledby="oss-licenses-title" className="rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="oss-licenses-body"
        className="flex w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span>
          <span id="oss-licenses-title" className="block text-sm font-medium text-foreground">
            Open source licenses
          </span>
          <span className="block text-xs text-muted-foreground">
            Void is built on OpenWhispr (MIT) and other open source software.
          </span>
        </span>
        <ChevronDown
          size={16}
          className={cn("shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div id="oss-licenses-body" className="space-y-4 border-t border-border px-4 py-4">
          <div>
            <h4 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Based on OpenWhispr
            </h4>
            <pre
              tabIndex={0}
              className="max-h-56 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-surface-1 p-3 font-mono text-[11px] leading-relaxed text-foreground/85 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {OPENWHISPR_MIT}
            </pre>
          </div>

          <div>
            <h4 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Included software
            </h4>
            <ul className="divide-y divide-border rounded-md border border-border">
              {NOTICES.map((n) => (
                <li key={n.name} className="flex items-center justify-between px-3 py-1.5 text-xs">
                  <span className="text-foreground">{n.name}</span>
                  <span className="font-mono text-muted-foreground">{n.license}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
