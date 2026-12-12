import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, drawSelection, keymap, placeholder as placeholderText } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

/*
 * Quiet on purpose: the Markdown marks (#, **, -, >) and addresses step back
 * to grey, the words they format stay in ink, and link text carries the one
 * colour. Code inside a fence uses the same two tones as the dashboard's
 * other code: gold keywords, green strings, ink names, grey punctuation.
 */
const highlight = HighlightStyle.define([
  { tag: [t.heading1, t.heading2, t.heading3, t.heading4, t.heading5, t.heading6], color: 'var(--color-ink)', fontWeight: '600' },
  { tag: t.strong, color: 'var(--color-ink)', fontWeight: '600' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: t.link, color: 'var(--code-string)' },
  { tag: t.url, color: 'var(--color-muted)' },
  { tag: t.quote, color: 'var(--color-muted)', fontStyle: 'italic' },
  { tag: t.monospace, color: 'var(--color-ink)' },
  { tag: t.contentSeparator, color: 'var(--color-muted)' },
  { tag: [t.keyword, t.operatorKeyword, t.modifier, t.controlKeyword], color: 'var(--code-keyword)' },
  { tag: [t.string, t.special(t.string), t.regexp], color: 'var(--code-string)' },
  { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--code-keyword)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--color-muted)', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: 'var(--color-ink)' },
  { tag: [t.typeName, t.className, t.tagName], color: 'var(--color-ink)', fontWeight: '600' },
  { tag: [t.punctuation, t.bracket, t.separator], color: 'var(--color-muted)' },
  { tag: [t.propertyName, t.attributeName], color: 'var(--color-ink)' },
  { tag: t.invalid, color: 'var(--color-danger)' },
  // Last, so a mark inside a heading, bold or quote keeps its own colour.
  { tag: t.processingInstruction, color: 'var(--color-muted)', fontWeight: '400' },
]);

/**
 * The Markdown view's source editor: CodeMirror with Markdown highlighting.
 * It owns its text once open; `onChange` hears every edit.
 */
export default function MarkdownSource({ value, onChange, label }) {
  const host = useRef(null);
  const changed = useRef(onChange);
  changed.current = onChange;

  useEffect(() => {
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          history(),
          // CodeMirror draws the cursor itself, so it can glide (see index.css).
          drawSelection({ cursorBlinkRate: 1100 }),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          markdown({ base: markdownLanguage, codeLanguages: languages }),
          syntaxHighlighting(highlight),
          EditorView.lineWrapping,
          placeholderText('Write in Markdown'),
          EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'true' }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) changed.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    view.focus();
    return () => view.destroy();
    // The text is read once, when the view opens; after that CodeMirror holds it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={host} className="rich-text-markdown" />;
}
