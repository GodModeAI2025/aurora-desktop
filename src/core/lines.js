// A textarea normally returns LF. Some editing and paste paths in WebKit return CRLF.
// Keep the original separators intact on unmodified lines, including a final empty line.
export function lineFormat(source) {
  const first = source.match(/\r\n?|\n/)?.[0] || '\n';
  const canonical = (s) => s.replace(/\r\n?/g, '\n');
  const original = canonical(source);
  const mixed = first === '\n' ? source.includes('\r') : /[\r\n]/.test(source.replaceAll(first, ''));
  if (!mixed) return (value) => (first === '\n' ? canonical(value) : canonical(value).replace(/\n/g, first));
  const endings = source.match(/\r\n?|\n/g),
    previous = original.split('\n');
  return (value) => {
    value = canonical(value);
    if (value === original) return source;
    const rows = value.split('\n');
    let leading = 0,
      tail = 0;
    const max = Math.min(previous.length, rows.length);
    while (leading < max && rows[leading] === previous[leading]) leading++;
    while (tail + leading < max && rows.at(-1 - tail) === previous.at(-1 - tail)) tail++;
    return rows
      .map((s, i) => {
        if (i === rows.length - 1) return s;
        const j = i >= rows.length - 1 - tail ? i + previous.length - rows.length : i;
        return (
          s +
          (((j < leading || i >= rows.length - 1 - tail || previous.length === rows.length) && endings[j]) ||
            first)
        );
      })
      .join('');
  };
}
