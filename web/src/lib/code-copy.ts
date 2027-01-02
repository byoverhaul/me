import { COPY_FEEDBACK_DURATION_MS } from './constants'

/** Shows and wires the copy button of every block from `renderCodeBlocks`. */
export function mountCodeCopy(root: ParentNode = document) {
  // The clipboard needs a secure page; without it the code can be selected.
  if (!navigator.clipboard) return
  root.querySelectorAll<HTMLElement>('.code-block').forEach((block) => {
    const button = block.querySelector<HTMLButtonElement>('.code-copy')
    const status = block.querySelector<HTMLElement>('.code-status')
    const code = block.querySelector('pre code')
    if (!button || !status || !code) return

    const idle = button.textContent
    let timer = 0
    button.hidden = false
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent ?? '')
        button.textContent = 'Copied'
        status.textContent = 'Code copied'
      } catch {
        // Leave the reader one keystroke from copying it themselves.
        getSelection()?.selectAllChildren(code)
        button.textContent = 'Code selected'
        status.textContent = 'Copying is blocked. The code is selected instead.'
      }
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        button.textContent = idle
        status.textContent = ''
      }, COPY_FEEDBACK_DURATION_MS)
    })
  })
}
