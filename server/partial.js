// Reads a JSON object while someone is still writing it.
//
// It calls onValue(field, value) as soon as a field is complete, and
// onValue(field, item, index) for each item of a list, without waiting for the
// list to end. Values are only ever handed over whole.

export function createReader(onValue) {
  let text = '';
  let at = 0;
  let depth = 0;
  let inString = false;
  let escaped = false;
  let field = null; // the field being filled, or null while a name is expected
  let start = -1; // where the current value begins
  let list = null; // how many items of the current list are done

  const value = (end) => JSON.parse(text.slice(start, end));

  function finish(end) {
    if (field !== null && start >= 0 && list === null) onValue(field, value(end));
    start = -1;
  }

  return {
    push(more) {
      text += more;
      for (; at < text.length; at += 1) {
        const char = text[at];
        if (inString) {
          if (escaped) escaped = false;
          else if (char === '\\') escaped = true;
          else if (char === '"') {
            inString = false;
            if (depth === 1 && field === null) {
              field = value(at + 1);
              start = -1;
            } else if (depth === 2 && list !== null) {
              onValue(field, value(at + 1), list);
              list += 1;
              start = -1;
            } else if (depth === 1) finish(at + 1);
          }
          continue;
        }
        if (/\s/.test(char)) continue;
        if (char === '"') {
          inString = true;
          if (start < 0) start = at;
        } else if (char === '{' || char === '[') {
          depth += 1;
          if (depth === 2 && char === '[') list = 0;
          else if (depth > 1 && start < 0) start = at;
        } else if (char === '}' || char === ']') {
          if (depth === 1 && start >= 0) finish(at); // a bare word or number at the very end
          depth -= 1;
          if (depth === 2 && list !== null) {
            onValue(field, value(at + 1), list);
            list += 1;
            start = -1;
          } else if (depth === 1) {
            if (list === null) finish(at + 1);
            list = null;
            start = -1;
          }
        } else if (char === ',') {
          if (depth === 1) {
            if (start >= 0) finish(at);
            field = null;
          }
        } else if (char !== ':' && start < 0) start = at; // true, false, null or a number
      }
    },
  };
}
