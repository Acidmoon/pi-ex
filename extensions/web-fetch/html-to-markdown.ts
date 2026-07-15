/**
 * Minimal HTML-to-Markdown converter for web_fetch tool.
 * Handles common HTML elements without external dependencies.
 */

export function htmlToMarkdown(html: string): string {
  let text = html;

  // Remove script, style, noscript, svg, nav, footer, header, aside
  text = text.replace(
    /<(script|style|noscript|svg|nav|footer|header|aside|iframe)[^>]*>[\s\S]*?<\/\1>/gi,
    "",
  );
  text = text.replace(/<(script|style|noscript|svg)[^>]*\/>/gi, "");

  // Collapse whitespace
  text = text.replace(/\r\n/g, "\n");
  text = text.replace(/\r/g, "\n");

  // Headings
  text = text.replace(/<\/h([1-6])>/gi, "\n\n");
  text = text.replace(/<h([1-6])[^>]*>/gi, (_: string, level: string) => {
    return "\n\n" + "#".repeat(Number(level)) + " ";
  });

  // Paragraphs
  text = text.replace(/<\/p>/gi, "\n\n");
  text = text.replace(/<p[^>]*>/gi, "");

  // Line breaks
  text = text.replace(/<br\s*\/?>/gi, "\n");

  // Block elements
  text = text.replace(/<\/(div|section|article|main|blockquote|pre|figure|figcaption|details|summary)>/gi, "\n\n");
  text = text.replace(/<(div|section|article|main)[^>]*>/gi, "");
  text = text.replace(/<blockquote[^>]*>/gi, "\n\n> ");
  text = text.replace(/<\/(li|dt|dd)>/gi, "\n");
  text = text.replace(/<(ul|ol|dl)[^>]*>/gi, "\n");
  text = text.replace(/<\/(ul|ol|dl)>/gi, "\n");

  // List items
  text = text.replace(/<li[^>]*>/gi, "- ");
  text = text.replace(/<dt[^>]*>/gi, "**");
  text = text.replace(/<\/dt>/gi, "**\n");

  // Horizontal rules
  text = text.replace(/<hr\s*\/?>/gi, "\n\n---\n\n");

  // Inline code
  text = text.replace(/<code[^>]*>/gi, "`");
  text = text.replace(/<\/code>/gi, "`");

  // Pre blocks (code blocks)
  text = text.replace(/<pre[^>]*>/gi, "\n\n```\n");
  text = text.replace(/<\/pre>/gi, "\n```\n\n");

  // Bold / Strong
  text = text.replace(/<(strong|b)>/gi, "**");
  text = text.replace(/<\/(strong|b)>/gi, "**");

  // Italic / Emphasis
  text = text.replace(/<(em|i)>/gi, "*");
  text = text.replace(/<\/(em|i)>/gi, "*");

  // Links: [text](url) or just url if no text
  text = text.replace(
    /<a[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_: string, href: string, inner: string) => {
      if (!inner.trim()) return href;
      return `[${inner.trim()}](${href})`;
    },
  );

  // Images
  text = text.replace(
    /<img[^>]*src=["']([^"']*)["'][^>]*alt=["']([^"']*)["'][^>]*\/?>/gi,
    "![$2]($1)",
  );
  text = text.replace(
    /<img[^>]*alt=["']([^"']*)["'][^>]*src=["']([^"']*)["'][^>]*\/?>/gi,
    "![$1]($2)",
  );
  text = text.replace(
    /<img[^>]*src=["']([^"']*)["'][^>]*\/?>/gi,
    "![]($1)",
  );

  // Tables (basic)
  text = text.replace(/<\/td>/gi, " |");
  text = text.replace(/<\/th>/gi, " |");
  text = text.replace(/<tr[^>]*>/gi, "\n| ");
  text = text.replace(/<\/tr>/gi, " |");
  text = text.replace(/<table[^>]*>/gi, "\n");
  text = text.replace(/<\/table>/gi, "\n");
  text = text.replace(/<(thead|tbody|tfoot)[^>]*>/gi, "");
  text = text.replace(/<\/(thead|tbody|tfoot)>/gi, "");
  text = text.replace(/<(td|th)[^>]*>/gi, "| ");

  // Strip remaining tags
  text = text.replace(/<[^>]+>/g, "");

  // Decode common HTML entities
  text = text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, d) =>
      String.fromCharCode(parseInt(d, 16)),
    );

  // Clean up whitespace
  text = text.replace(/[ \t]+\n/g, "\n");
  text = text.replace(/\n{3,}/g, "\n\n");
  text = text.replace(/^[ \t]+/gm, "");
  text = text.trim();

  return text;
}
