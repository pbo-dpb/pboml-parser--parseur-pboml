import Turndown from "turndown";
import { tables as gfmTables } from "joplin-turndown-plugin-gfm";

export default class HtmlMarkdownConverter {
    convert(html) {
        const turndownService = new Turndown({
            headingStyle: "atx",
            bulletListMarker: "-",
            emDelimiter: "*",
        });
        turndownService.use(gfmTables);

        // Clipboard HTML from Word / LibreOffice is a whole document: its
        // <head> holds a <style> block whose CSS would otherwise be pasted as
        // text.
        turndownService.remove(["head", "style", "script", "title", "meta"]);

        // Compact list items: "- Item" / "1. Item" on consecutive lines.
        // Turndown's default pads the marker to 4 characters, and Word /
        // LibreOffice wrap each item in a <p>, which made a "loose" list with
        // blank, indented lines between items.
        turndownService.addRule("compactListItem", {
            filter: "li",
            replacement: (content, node, options) => {
                const parent = node.parentNode;
                let prefix = options.bulletListMarker + " ";
                if (parent && parent.nodeName === "OL") {
                    const start = parseInt(parent.getAttribute("start"), 10);
                    const index = Array.prototype.indexOf.call(
                        parent.children,
                        node,
                    );
                    prefix = (isNaN(start) ? 1 : start) + index + ". ";
                }
                const indent = " ".repeat(prefix.length);
                content = content
                    .replace(/^\n+/, "")
                    .replace(/\s+$/, "")
                    .replace(/\n[ \t]*(\n[ \t]*)+/g, "\n")
                    .replace(/\n/g, "\n" + indent);
                return (
                    prefix + content + (node.nextElementSibling ? "\n" : "")
                );
            },
        });

        const defaultEscape = turndownService.escape.bind(turndownService);

        turndownService.escape = (text) =>
            defaultEscape(text).replace(/\$/g, "\\$");

        // Keep superscripts and subscripts as raw HTML. Word uses either
        // <sup>/<sub> or a span with "vertical-align: super/sub". Footnote
        // reference links (href="#_ftn1", "#_edn1", ...) are left alone so the
        // footnote handling below still recognizes them.
        const isInsideInternalLink = (node) => {
            for (let p = node.parentNode; p; p = p.parentNode) {
                if (
                    p.nodeName === "A" &&
                    (p.getAttribute("href") || "").startsWith("#")
                ) {
                    return true;
                }
            }
            return false;
        };
        const verticalAlign = (node) => {
            if (node.nodeName === "SUP") return "sup";
            if (node.nodeName === "SUB") return "sub";
            if (node.nodeName !== "SPAN") return null;
            const match = (node.getAttribute("style") || "").match(
                /vertical-align\s*:\s*(super|sub)\b/i,
            );
            if (!match) return null;
            return match[1].toLowerCase() === "super" ? "sup" : "sub";
        };
        turndownService.addRule("superscriptAndSubscript", {
            filter: (node) =>
                verticalAlign(node) !== null && !isInsideInternalLink(node),
            replacement: (content, node) => {
                if (!content.trim()) return content;
                const tag = verticalAlign(node);
                return `<${tag}>${content}</${tag}>`;
            },
        });

        let markdown = turndownService.turndown(html);

        /**
         * Markdown customizations
         */

        // Remove leftover comments
        markdown = markdown.replace(/(\<!--.*?\-->)/g, "");

        // Bullet points
        markdown = markdown
            .replaceAll("•	", "- ") // Bullet point
            .replaceAll("o	", "- ") // Bullet point
            .replaceAll("o   ", "- ") // Bullet point
            .replaceAll("	", "- ") // Bullet point
            // Catch weird word list rendering.
            .replaceAll("·        ", "- ")
            .replaceAll("·       ", "- ")
            .replaceAll("·         ", "- ")
            .replaceAll("·         ", "- ")
            .replaceAll("o   ", "  - ")
            .replaceAll("§  ", "    - ");

        // Word bullets followed by any other mix of non-breaking and regular
        // spaces (non-breaking spaces are kept, so the exact patterns above
        // do not catch every count).
        markdown = markdown.replace(/^[·•][\u00a0 \t]+/gm, "- ");

        // "×" used as a bullet. Only at the start of a line, so multiplication
        // signs in the text ("3 × 4") are kept.
        markdown = markdown.replace(/^×[\u00a0 \t]+/gm, "- ");

        // Merge runs of spaces that mix non-breaking and regular spaces
        // (e.g. "&nbsp; " from Word). Such a run cannot prevent a line break,
        // so it only adds width. After the end of a sentence it is usually a
        // double space between sentences: use a regular space so the line can
        // still break there. Elsewhere it is usually an intended non-breaking
        // space plus a stray space: keep a single non-breaking space.
        // Runs at the start or end of a line are left alone.
        markdown = markdown.replace(
            /(\S)([\u00a0 ]*\u00a0[\u00a0 ]*)(?=\S)/g,
            (match, before, run, offset, whole) => {
                if (run.length < 2) return match;
                const textBefore = whole.slice(0, offset + 1);
                const endsSentence = /[.!?]["'”’»)\]]*$/.test(textBefore);
                return before + (endsSentence ? " " : "\u00a0");
            },
        );

        // A paragraph typed as "- Item" (not a real list) is escaped by
        // Turndown ("\- Item"). Turn it back into a list item, whatever mix of
        // spaces / non-breaking spaces follows the marker. Runs after the
        // space merging above, which would otherwise glue the marker to the
        // text with a non-breaking space.
        markdown = markdown.replace(
            /^([ \t]*)\\([-*+])[  \t]+/gm,
            "$1$2 ",
        );

        // Remove all pasted references.
        markdown = markdown.replace(/\n\* \* \*\n((.|\n|\r)*)$/, "");

        markdown = markdown.replaceAll(
            new RegExp(
                "\\[\\\\\\[[0-9a-z]{1,}\\\\\\]\\]\\(([\\S])+\\)([\\s.,:;!?]{1})",
                "g",
            ),
            (match, p1, p2, p3) => {
                return `[^🟠]${p2}`;
            },
        );
        markdown = markdown.replaceAll(
            new RegExp("\[\\\[[0-9a-z]{1,}\\\]\]\(([^)])+\)", "g"),
            "[^🟠]",
        );

        // Use first row as table headers when no header is present
        markdown = markdown.replace(
            /^\|[ \|]{1,}\|\n\| [ \-\|]{1,}\ \|\n\| [^\n]{1,} \|\n/gm,
            (match) => {
                // Return the replacement leveraging the parameters.
                const headerArr = match.split("\n");
                if (headerArr.length != 4) return match;
                return [headerArr[2], headerArr[1], headerArr[4]].join("\n");
            },
        );

        return markdown;
    }
}
