import { Extension } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { looksLikeMarkdown, markdownToHtml } from '../../lib/markdown';

// Rich HTML on the clipboard (from a web page, Google Docs, Word) already
// carries its formatting, so the editor's own paste handles it.
const FORMATTED = /<(h[1-6]|ul|ol|li|blockquote|strong|b|em|i|a|p|pre|table)[\s>]/i;

/**
 * Pasted Markdown (from Notion, a README, ChatGPT, a .md file) arrives as
 * formatted text instead of showing its # and ** marks.
 */
export const MarkdownPaste = Extension.create({
  name: 'markdownPaste',

  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin({
        key: new PluginKey('markdownPaste'),
        props: {
          handlePaste: (view, event) => {
            const text = event.clipboardData?.getData('text/plain') || '';
            const html = event.clipboardData?.getData('text/html') || '';
            if (!text.trim() || editor.isActive('codeBlock')) return false;
            if (FORMATTED.test(html) || !looksLikeMarkdown(text)) return false;
            // One line of inline Markdown stays in the paragraph it lands in.
            const content = text.includes('\n') ? markdownToHtml(text) : markdownToHtml(text).replace(/^<p>([\s\S]*)<\/p>$/, '$1');
            // Whatever is typed or pasted next starts plain, not inside the last bold or code.
            editor.chain().focus().insertContent(content).command(({ tr }) => { tr.setStoredMarks([]); return true; }).run();
            return true;
          },
        },
      }),
    ];
  },
});
