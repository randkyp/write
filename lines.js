// Pure Line operations. A Line is the text between two newlines.
// Each function takes the textarea value and selection and returns an edit:
//   { start, end, text, selStart, selEnd }  replace value[start, end) with text,
//                                            then set the selection
// or null when the operation does nothing. cut() also returns `clipboard`.
// Edits are kept minimal so applying them via execCommand is one undo step.

// The block of whole Lines touched by the selection, without its trailing newline.
// A selection that ends right after a newline does not touch the next Line.
export function block(value, selStart, selEnd) {
  let last = selEnd;
  if (selEnd > selStart && value[selEnd - 1] === '\n') last = selEnd - 1;
  const start = lineStart(value, selStart);
  let end = value.indexOf('\n', Math.max(last, start));
  if (end === -1) end = value.length;
  return { start, end };
}

export function cut(value, selStart, selEnd) {
  if (value === '') return null;
  const { start, end } = block(value, selStart, selEnd);
  const clipboard = value.slice(start, end) + '\n';
  if (end < value.length) {
    // Remove the Lines and their trailing newline; the next Line moves up.
    return { start, end: end + 1, text: '', selStart: start, selEnd: start, clipboard };
  }
  if (start > 0) {
    // Last Line: remove the newline before it so no blank Line is left.
    const prevStart = lineStart(value, start - 1);
    return { start: start - 1, end, text: '', selStart: prevStart, selEnd: prevStart, clipboard };
  }
  return { start: 0, end, text: '', selStart: 0, selEnd: 0, clipboard };
}

export function duplicate(value, selStart, selEnd) {
  const { start, end } = block(value, selStart, selEnd);
  const copy = '\n' + value.slice(start, end);
  const shift = copy.length;
  return { start: end, end, text: copy, selStart: selStart + shift, selEnd: selEnd + shift };
}

export function moveUp(value, selStart, selEnd) {
  const { start, end } = block(value, selStart, selEnd);
  if (start === 0) return null;
  const prevStart = lineStart(value, start - 1);
  const prev = value.slice(prevStart, start - 1);
  const shift = prev.length + 1;
  return {
    start: prevStart,
    end,
    text: value.slice(start, end) + '\n' + prev,
    selStart: selStart - shift,
    selEnd: selEnd - shift,
  };
}

export function moveDown(value, selStart, selEnd) {
  const { start, end } = block(value, selStart, selEnd);
  if (end === value.length) return null;
  let nextEnd = value.indexOf('\n', end + 1);
  if (nextEnd === -1) nextEnd = value.length;
  const next = value.slice(end + 1, nextEnd);
  const shift = next.length + 1;
  return {
    start,
    end: nextEnd,
    text: next + '\n' + value.slice(start, end),
    selStart: selStart + shift,
    selEnd: selEnd + shift,
  };
}

// Start of the Line containing pos. (lastIndexOf with a negative index still
// checks index 0, so position 0 needs its own case.)
function lineStart(value, pos) {
  return pos <= 0 ? 0 : value.lastIndexOf('\n', pos - 1) + 1;
}

// Apply an edit to a string (used by tests; the app applies edits via execCommand).
export function apply(value, edit) {
  return value.slice(0, edit.start) + edit.text + value.slice(edit.end);
}
