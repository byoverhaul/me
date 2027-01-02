import type { Editor } from '@tiptap/core'
import { findCodeLanguage } from '@/lib/code-languages'

/** Shown while the cursor is outside a code block. */
const NO_BLOCK = 'none'
/** Stands for a language that is not in the list, such as one from an AI draft. */
const OTHER = 'other'

const isOpen = (select: HTMLSelectElement) =>
  CSS.supports('selector(:open)') && select.matches(':open')

/**
 * Sets the language of the current code block. Outside one, a choice first
 * turns the current text into a code block. Returns the function that updates
 * the picker from the selection.
 */
export function mountLanguagePicker(select: HTMLSelectElement, editor: Editor) {
  const other = select.querySelector<HTMLOptionElement>(`[value="${OTHER}"]`)!

  function sync() {
    if (!editor.isActive('codeBlock')) {
      select.value = NO_BLOCK
      return
    }
    const name = String(editor.getAttributes('codeBlock').language ?? '')
    const known = name === '' ? '' : findCodeLanguage(name)?.value
    if (known === undefined) other.textContent = name
    select.value = known ?? OTHER
  }

  select.addEventListener('change', () => {
    const language = select.value || null
    const chain = editor.chain().focus()
    if (editor.isActive('codeBlock')) {
      chain.updateAttributes('codeBlock', { language }).run()
    } else {
      chain.setNode('codeBlock', { language }).run()
    }
    sync()
  })

  // A closed select changes its value on arrows and letters, which would edit
  // the post on every press, and Enter submits the form. Open the list instead.
  select.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isOpen(select)) return
    if (!/^(?:Enter|ArrowUp|ArrowDown|.)$/u.test(event.key)) return
    event.preventDefault()
    select.showPicker()
  })
  // Keep an open list's own keys away from the toolbar's roving focus.
  select.addEventListener('keydown', (event) => {
    if (isOpen(select)) event.stopPropagation()
  })

  return sync
}
