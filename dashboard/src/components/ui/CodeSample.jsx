/*
 * A short, fixed code sample with its parts coloured: a curl command
 * (`shell`) or a JSON body (`json`). The two formats the dashboard shows are
 * small and known, so a few patterns read them; no highlighter is loaded.
 */

// Two tones only: gold for keywords and values, green for strings and
// addresses. Names stay in ink; punctuation steps back to grey.
const tone = {
  key: 'text-[var(--color-ink)]',
  url: 'text-[var(--code-string)]',
  string: 'text-[var(--code-string)]',
  flag: 'text-[var(--code-keyword)]',
  option: 'text-[var(--color-ink)]',
  command: 'text-[var(--code-keyword)]',
  punct: 'text-[var(--color-muted)]',
};

// Each pattern names the part it finds; the first that matches at a spot wins.
const grammars = {
  json: [
    ['key', /"(?:\\.|[^"\\])*"(?=\s*:)/y],
    ['string', /"(?:\\.|[^"\\])*"/y],
    ['flag', /-?\d+(?:\.\d+)?|\b(?:true|false|null)\b/y],
    ['punct', /[{}[\],:]/y],
  ],
  shell: [
    ['command', /(?<=^|\n)\s*[a-z][\w-]*/y],
    ['url', /https?:\/\/[^\s"'\\]+/y],
    ['option', /(?<=\s)--?[A-Za-z][\w-]*/y],
    ['string', /"(?:\\.|[^"\\])*"|'[^']*'/y],
    ['punct', /\\(?=\n)/y],
  ],
};

function highlight(code, lang) {
  const rules = grammars[lang] || [];
  const parts = [];
  let plain = '';
  let at = 0;
  while (at < code.length) {
    let hit = null;
    for (const [kind, pattern] of rules) {
      pattern.lastIndex = at;
      const match = pattern.exec(code);
      if (match && match[0].length) { hit = [kind, match[0]]; break; }
    }
    if (hit) {
      if (plain) { parts.push([null, plain]); plain = ''; }
      parts.push(hit);
      at += hit[1].length;
    } else {
      plain += code[at];
      at += 1;
    }
  }
  if (plain) parts.push([null, plain]);
  return parts;
}

export default function CodeSample({ code, lang, className = '' }) {
  return (
    <pre className={`overflow-x-auto rounded-xl bg-[var(--color-paper-2)] px-4 py-3 font-mono text-xs leading-5 text-[var(--color-ink)] ${className}`}>
      <code>
        {highlight(code, lang).map(([kind, text], index) => (
          kind ? <span key={index} className={tone[kind]}>{text}</span> : text
        ))}
      </code>
    </pre>
  );
}
