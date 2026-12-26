// A message as its sender wrote it: blank lines start a new paragraph and
// single line breaks are kept, without the double gaps of raw whitespace.
export default function MessageText({ text, empty = 'No message.' }) {
  const paragraphs = String(text || '').trim().split(/\n\s*\n/).filter(Boolean);

  if (paragraphs.length === 0) {
    return <p className="text-sm text-[var(--color-muted)]">{empty}</p>;
  }

  return (
    <div className="space-y-3 text-[0.9375rem] leading-[1.65] text-[var(--color-ink)]">
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="whitespace-pre-line break-words">{paragraph.trim()}</p>
      ))}
    </div>
  );
}
