import { describe, it, expect, afterEach } from "vite-plus/test";
import { marked } from "marked";
import MarkdownDriver from "../src/MarkdownDriver";

describe("MarkdownDriver", () => {
    afterEach(() => {
        delete document.pbomlCallbacks;
    });

    it("renders block markdown inside paragraphs", () => {
        expect(new MarkdownDriver().render("Hello **world**").trim()).toBe(
            "<p>Hello <strong>world</strong></p>",
        );
    });

    it("renders inline markdown without a paragraph", () => {
        const md = new MarkdownDriver();
        md.shouldRenderInline(true);
        expect(md.render("Hello *world*")).toBe("Hello <em>world</em>");
    });

    it("renders GFM tables", () => {
        const html = new MarkdownDriver().render(
            "| a | b |\n|---|---|\n| 1 | 2 |",
        );
        expect(html).toContain("<table>");
        expect(html).toContain("<td>1</td>");
    });

    // KNOWN BUG: numbers are let through to marked, which only accepts
    // strings, so readers see "An error occurred: marked(): input parameter
    // is of type [object Number]". Happens with numeric values in markdown
    // table cells or KV lists.
    it.fails("renders numbers", () => {
        expect(new MarkdownDriver().render(42).trim()).toBe("<p>42</p>");
    });

    it.each([null, undefined, {}, ["a"]])(
        "renders %o as an empty string instead of throwing",
        (value) => {
            expect(new MarkdownDriver().render(value)).toBe("");
        },
    );

    it("renders $$…$$ as MathML", () => {
        const html = new MarkdownDriver().render("Area: $$\\pi r^2$$");
        expect(html).toContain("<math");
        expect(html).not.toContain("$$");
    });

    it("leaves single dollar amounts alone", () => {
        const html = new MarkdownDriver().render("It costs $5 and $10.");
        expect(html).toContain("$5 and $10");
        expect(html).not.toContain("<math");
    });

    it("keeps fiscal years like 2024-25 on one line", () => {
        const html = new MarkdownDriver().render("2024-25");
        expect(html).toContain("2024&shy;-25");
        expect(html).toContain("hyphenate-character");
    });

    it("does not touch fiscal years inside longer text", () => {
        const html = new MarkdownDriver().render("In 2024-25 we spent more.");
        expect(html).not.toContain("&shy;");
    });

    it("runs the beforeMarkdownRendering callback on the source", () => {
        document.pbomlCallbacks = {
            beforeMarkdownRendering: (src) => src.replace("cat", "dog"),
        };
        expect(new MarkdownDriver().render("cat")).toContain("dog");
    });

    it("runs the afterMarkdownRendering callback on the HTML", () => {
        document.pbomlCallbacks = {
            afterMarkdownRendering: (html) => `<section>${html}</section>`,
        };
        expect(new MarkdownDriver().render("x")).toMatch(/^<section><p>x<\/p>/);
    });

    it("turns bare URLs into links after shouldConvertUrls()", () => {
        const md = new MarkdownDriver();
        md.shouldConvertUrls();
        expect(md.render("See https://www.pbo-dpb.ca")).toContain(
            '<a href="https://www.pbo-dpb.ca">',
        );
    });

    describe("toPlainText", () => {
        it("drops markup and decodes entities", () => {
            expect(
                MarkdownDriver.toPlainText(
                    "**Debt**&#8209;to&#x2011;GDP&nbsp;$ <sup>1</sup> &amp; *more*",
                ),
            ).toBe("Debt\u2011to\u2011GDP\u00a0$ 1 & more");
        });

        it("leaves plain text unchanged", () => {
            expect(MarkdownDriver.toPlainText("Costs (2024-25), $")).toBe(
                "Costs (2024-25), $",
            );
        });

        it("does not keep the soft hyphen added to fiscal years", () => {
            expect(MarkdownDriver.toPlainText("**2024-25**")).toBe("2024-25");
        });

        it.each([undefined, null, {}])("returns '' for %o", (value) => {
            expect(MarkdownDriver.toPlainText(value)).toBe("");
        });

        it("accepts numbers", () => {
            expect(MarkdownDriver.toPlainText(2025)).toBe("2025");
        });
    });

    // Bare domains (no "https://" or "www.") are only linked by the linkify
    // extension; GFM already links full URLs for every driver.
    it("keeps URL conversion local to the driver that asked for it", () => {
        const withLinks = new MarkdownDriver();
        withLinks.shouldConvertUrls();
        expect(withLinks.render("Visit pbo-dpb.ca today")).toContain("<a ");
        expect(
            new MarkdownDriver().render("Visit pbo-dpb.ca today"),
        ).not.toContain("<a ");
    });

    // Performance regression: the driver used to call the global
    // `marked.use()` in its constructor, adding the KaTeX extension again for
    // every driver (one per table cell, label, note…), so each parse got
    // slower for the life of the page.
    it("does not add extensions to the global marked object", () => {
        const countInlineExtensions = () =>
            marked.defaults.extensions?.inline?.length ?? 0;
        const before = countInlineExtensions();
        for (let i = 0; i < 50; i++) {
            const md = new MarkdownDriver();
            md.shouldConvertUrls();
            md.render("$$x$$ pbo-dpb.ca");
        }
        expect(countInlineExtensions()).toBe(before);
    });
});
