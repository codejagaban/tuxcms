// Markdown in and out of the post editor. Posts are stored as HTML; Markdown
// is only a way of writing them: pasted in, or edited in the Markdown view.
import { marked } from 'marked';
import TurndownService from 'turndown';

// Posts have two heading levels (the title is the page's only h1), so a
// Markdown # becomes ## and anything below ### becomes ###.
// Marked ends every code block with a newline, which the editor would show as an empty last line.
const codeEnds = (html) => html.replace(/\n<\/code><\/pre>/g, '</code></pre>');
const headings = (html) => html
  .replace(/<(\/?)h1(\s|>)/g, '<$1h2$2')
  .replace(/<(\/?)h[4-6](\s|>)/g, '<$1h3$2');

export function markdownToHtml(markdown) {
  return codeEnds(headings(marked.parse(markdown || '', { gfm: true, breaks: false, async: false }))).trim();
}

const turndown = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  emDelimiter: '*',
  strongDelimiter: '**',
  hr: '---',
});
turndown.addRule('strike', {
  filter: ['s', 'del', 'strike'],
  replacement: (content) => `~~${content}~~`,
});
// Markdown has no underline; kept as HTML so it survives the round trip.
turndown.addRule('underline', {
  filter: ['u'],
  replacement: (content) => `<u>${content}</u>`,
});

// Lists as people write them: "- item" with one space, and no blank line
// between items (the editor wraps every item in a paragraph).
turndown.addRule('listItem', {
  filter: 'li',
  replacement: (content, node, options) => {
    const list = node.parentNode;
    const start = Number(list.getAttribute('start') || 1);
    const prefix = list.nodeName === 'OL' ? `${start + Array.prototype.indexOf.call(list.children, node)}. ` : `${options.bulletListMarker} `;
    const body = content.replace(/^\n+/, '').replace(/\n+$/, '').replace(/\n{2,}(?=\s*(?:[-*+]|\d+\.) )/g, '\n').replace(/\n/g, `\n${' '.repeat(prefix.length)}`);
    return prefix + body + (node.nextElementSibling ? '\n' : '');
  },
});

export function htmlToMarkdown(html) {
  return html ? turndown.turndown(html) : '';
}

// Text that reads as Markdown: a heading, list, quote, fence or rule at the
// start of a line, or emphasis, a link or inline code anywhere.
const BLOCK = /^(#{1,6}\s|\s*[-*+]\s|\s*\d+[.)]\s|>\s?|```|~~~|(?:-\s*){3,}$|(?:\*\s*){3,}$)/m;
const INLINE = /(\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\[[^\]\n]+\]\([^)\s]+\)|!\[[^\]\n]*\]\([^)\s]+\)|`[^`\n]+`)/;

export function looksLikeMarkdown(text) {
  return BLOCK.test(text) || INLINE.test(text);
}
