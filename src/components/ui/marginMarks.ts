import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as ProseNode } from "@tiptap/pm/model";

export type MarginMarkKind = "action" | "decision" | "question";

// Marks live in the text itself ("Decision: ship Friday"), so the saved
// markdown stays plain and every other app reads it the same way.
const PREFIX = /^\s*(action|decision|question)s?\s*[:\-–—]/i;

export function marginMarkFor(node: ProseNode): MarginMarkKind | null {
  if (node.type.name !== "paragraph") return null;
  const match = PREFIX.exec(node.textContent);
  return match ? (match[1].toLowerCase() as MarginMarkKind) : null;
}

// A marked paragraph inside a list marks its list item, so the glyph clears
// the bullet; anywhere else it marks the paragraph itself.
function buildDecorations(doc: ProseNode): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos, parent) => {
    const kind = marginMarkFor(node);
    if (!kind) return;
    const inItem = parent?.type.name === "listItem";
    const target = inItem ? doc.resolve(pos).before() : pos;
    const targetNode = inItem ? doc.nodeAt(target)! : node;
    decorations.push(
      Decoration.node(target, target + targetNode.nodeSize, {
        class: inItem ? "margin-mark margin-mark--item" : "margin-mark",
        "data-mark": kind,
      }),
    );
  });
  return DecorationSet.create(doc, decorations);
}

const key = new PluginKey("marginMarks");

export const MarginMarks = Extension.create({
  name: "marginMarks",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key,
        state: {
          init: (_, { doc }) => buildDecorations(doc),
          apply: (tr, old) => (tr.docChanged ? buildDecorations(tr.doc) : old),
        },
        props: {
          decorations(state) {
            return key.getState(state);
          },
        },
      }),
    ];
  },
});
