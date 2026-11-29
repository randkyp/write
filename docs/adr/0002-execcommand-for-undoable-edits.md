# Programmatic edits go through `document.execCommand`

Line operations (and any other programmatic change to the textarea) select the target range and apply the change with `document.execCommand('insertText', …)` instead of assigning `textarea.value`. Assigning `value` wipes the browser's undo history; `execCommand` makes each operation one native undo step. It is deprecated but supported in every major browser, and the alternative — a hand-rolled undo stack — would replace the native one everywhere, not just for line operations. Don't "modernise" this away.
