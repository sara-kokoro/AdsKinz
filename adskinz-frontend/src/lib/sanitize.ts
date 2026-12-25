// Telegram HTML subset: b, strong, i, em, u, s, code, pre, a[href], br, tg-spoiler.
const ALLOWED = new Set(["b", "strong", "i", "em", "u", "s", "code", "pre", "a", "br", "blockquote", "span"]);

function escape(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function sanitizeTelegramHtml(input: string): string {
  const out: string[] = [];
  const re = /<\/?([a-zA-Z-]+)([^>]*)>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    out.push(escape(input.slice(last, m.index)));
    last = re.lastIndex;
    const tag = (m[1] ?? "").toLowerCase();
    if (!ALLOWED.has(tag)) continue;
    const closing = m[0].startsWith("</");
    if (closing) {
      if (tag !== "br") out.push(`</${tag}>`);
    } else if (tag === "span") {
      out.push(/class\s*=\s*"tg-spoiler"/.test(m[2] ?? "") ? '<span class="tg-spoiler">' : "<span>");
    } else if (tag === "a") {
      const href = /href\s*=\s*"([^"]*)"/i.exec(m[2] ?? "")?.[1] ?? "";
      const safe = /^(https?:\/\/|tg:\/\/)/i.test(href) ? href : "#";
      out.push(`<a href="${escape(safe)}" target="_blank" rel="noopener noreferrer">`);
    } else {
      out.push(tag === "br" ? "<br>" : `<${tag}>`);
    }
  }
  out.push(escape(input.slice(last)));
  return out.join("").replace(/\n/g, "<br>");
}

export const sanitizeAdHtml = sanitizeTelegramHtml;
export function adHtmlToPlainText(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[a-zA-Z-]+[^>]*>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}
