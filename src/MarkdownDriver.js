import Callbacks from "./Callbacks";
import { Marked } from "marked";
import markedLinkifyIt from "marked-linkify-it";
import DOMPurify from "dompurify";
import markedKatex from "marked-katex-extension";

const markedOptions = {
    async: false,
    pedantic: false,
    gfm: true,
    silent: true,
};

const katexExtension = () =>
    markedKatex({
        throwOnError: false,
        output: "mathml",
        delimiters: { inline: "$$" },
    });

/*
 * Parsers are configured once and shared by every driver. Configuring the
 * global `marked` object in the constructor (as was done before) added the
 * KaTeX extension again for every driver, and since a driver is created for
 * every table cell, label, note, etc., parsing got slower for the whole life
 * of the page. It also leaked URL conversion from one driver to all others.
 */
const parsers = {
    standard: new Marked(markedOptions, katexExtension()),
    withLinks: new Marked(
        markedOptions,
        katexExtension(),
        markedLinkifyIt({}, {}),
    ),
};

export default class MarkdownDriver {
    static parseGenericMarkdown(markdown) {
        return DOMPurify.sanitize(parsers.standard.parse(markdown));
    }

    /**
     * Plain-text version of an inline markdown string (slice titles), for
     * places that cannot hold markup: table of contents, screen-reader table
     * captions, image alt text, the editor's structure tree. Markup is
     * dropped and HTML entities (&nbsp;, &#8209;…) become their characters.
     */
    static toPlainText(markdown) {
        if (!["string", "number"].includes(typeof markdown)) return "";
        const md = new MarkdownDriver();
        md.shouldRenderInline(true);
        const html = md.render(String(markdown));
        const text =
            new DOMParser().parseFromString(html, "text/html").body
                .textContent ?? "";
        // Soft hyphens added by the fiscal-year hyphenation fix are not wanted
        // in plain text.
        return text.replaceAll("­", "");
    }

    constructor() {
        this.renderInline = false;
        this.convertUrls = false;
    }

    shouldRenderInline(val = true) {
        this.renderInline = val;
    }

    shouldConvertUrls(val = true) {
        this.convertUrls = val;
    }

    /* Hackish method to prevent Firefox from rendering fiscal years on two lines with the dash character not being the hypenation character. */
    #addHyphenationPointsToFiscalYearOnlyContent(content) {
        const fiscalYearRegex = /\>([\d]{4})\-([\d]{2,4})\</gm;

        let m;
        while ((m = fiscalYearRegex.exec(content)) !== null) {
            if (m.index === fiscalYearRegex.lastIndex) {
                fiscalYearRegex.lastIndex++;
            }

            content = content.replaceAll(
                m[0],
                ` style="hyphenate-character: '';">${m[1]}&shy;-${m[2]}<`,
            );
        }

        return content;
    }

    render(content) {
        if (!["string", "number"].includes(typeof content)) {
            content = "";
        }

        content = Callbacks.getBeforeMarkdownRendering
            ? Callbacks.getBeforeMarkdownRendering(content)
            : content;

        /*
        Special transformations
        */

        const parser = this.convertUrls ? parsers.withLinks : parsers.standard;
        if (this.renderInline) {
            content = parser.parseInline(content);
        } else {
            content = parser.parse(content);
        }
        // Only run sanitize if not in test environment (DOMPurify is not available in test environment)
        if (process.env.NODE_ENV !== "test")
            content = DOMPurify.sanitize(content);

        content = this.#addHyphenationPointsToFiscalYearOnlyContent(content);

        content = Callbacks.getAfterMarkdownRendering
            ? Callbacks.getAfterMarkdownRendering(content)
            : content;

        return content;
    }
}
