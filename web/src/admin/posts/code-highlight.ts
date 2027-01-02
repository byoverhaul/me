import { Extension } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { syntaxTokens, type SyntaxToken } from '@/lib/highlight'

/** Nodes never change in place, so typing only reads the edited block again. */
const cache = new WeakMap<Node, SyntaxToken[]>()

function blockTokens(block: Node) {
  let tokens = cache.get(block)
  if (!tokens) {
    const language: unknown = block.attrs.language
    tokens =
      typeof language === 'string'
        ? syntaxTokens(block.textContent, language)
        : []
    cache.set(block, tokens)
  }
  return tokens
}

function decorate(doc: Node) {
  const decorations: Decoration[] = []
  doc.descendants((node, position) => {
    if (node.type.name !== 'codeBlock') return
    const start = position + 1
    for (const { from, to, className } of blockTokens(node)) {
      decorations.push(
        Decoration.inline(start + from, start + to, { class: className }),
      )
    }
  })
  return DecorationSet.create(doc, decorations)
}

const key = new PluginKey<DecorationSet>('codeHighlight')

/** Colors code blocks on screen only; the document and its schema stay as is. */
export const CodeHighlight = Extension.create({
  name: 'codeHighlight',
  addProseMirrorPlugins: () => [
    new Plugin({
      key,
      state: {
        init: (_, { doc }) => decorate(doc),
        apply: (transaction, current) =>
          transaction.docChanged ? decorate(transaction.doc) : current,
      },
      props: { decorations: (state) => key.getState(state) },
    }),
  ],
})
