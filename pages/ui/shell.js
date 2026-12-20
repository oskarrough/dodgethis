import source from '../../index.html?raw'

// The game keeps its tokens, fonts and shared controls in the entry page. Read that
// sheet before the mode sheets. The template is inert: no boot script or game events.
const shell = document.createElement('template')
shell.innerHTML = source
document.head.prepend(shell.content.querySelector('style'))
export const chrome = shell.content
