import { describe, it, expect } from "vite-plus/test";
import HtmlMarkdownConverter from "../src/HtmlMarkdownConverter";

describe("HtmlMarkdownConverter", () => {
    const converter = new HtmlMarkdownConverter();

    it("escapes dollar signs in text", () => {
        expect(
            converter.convert(
                "<p>Une prestation de 650 $ si moins de 70 000 $.</p>",
            ),
        ).toBe("Une prestation de 650 \\$ si moins de 70 000 \\$.");
        expect(converter.convert("<p>It costs $5 and $10.</p>")).toBe(
            "It costs \\$5 and \\$10.",
        );
    });

    it("escapes dollar signs in table cells", () => {
        const md = converter.convert(
            "<table><tr><th>$ millions</th></tr><tr><td>$1.50</td></tr></table>",
        );
        expect(md).toContain("\\$ millions");
        expect(md).toContain("\\$1.50");
    });

    it("does not escape dollar signs inside code", () => {
        expect(converter.convert("<p><code>$HOME</code></p>")).toBe("`$HOME`");
    });

    it("uses # headings, - bullets and * emphasis", () => {
        const md = converter.convert(
            "<h2>Title</h2><ul><li>One</li><li><em>Two</em></li></ul>",
        );
        expect(md).toBe("## Title\n\n-   One\n-   *Two*");
    });

    it("converts links", () => {
        expect(
            converter.convert(
                '<p><a href="https://www.pbo-dpb.ca">PBO</a></p>',
            ),
        ).toBe("[PBO](https://www.pbo-dpb.ca)");
    });

    it("converts tables with a header row to GFM tables", () => {
        const md = converter.convert(
            "<table><thead><tr><th>Year</th><th>Cost</th></tr></thead><tbody><tr><td>2024</td><td>10</td></tr></tbody></table>",
        );
        // Cells may be padded with extra spaces; compare without them.
        expect(md.split("\n").map((line) => line.replace(/ +/g, " "))).toEqual([
            "| Year | Cost |",
            "| --- | --- |",
            "| 2024 | 10 |",
        ]);
    });

    it("removes leftover HTML comments", () => {
        expect(converter.convert("<p>Text<!-- hidden --></p>")).toBe("Text");
    });

    it("turns Word list bullets (· followed by non-breaking spaces) into markdown bullets", () => {
        const nbsp = "&nbsp;".repeat(8);
        // Extra spaces after the dash are fine: it is still a markdown list item.
        expect(converter.convert(`<p>·${nbsp}First</p>`)).toMatch(/^- +First$/);
    });

    it("drops pasted references after a horizontal rule", () => {
        const md = converter.convert(
            "<p>Body</p><hr><p>[1] Some reference</p><p>[2] Another</p>",
        );
        expect(md.trim()).toBe("Body");
    });

    it("replaces pasted footnote links with a placeholder marker", () => {
        const md = converter.convert('<p>Claim<a href="#_ftn1">[1]</a>.</p>');
        expect(md).toBe("Claim[^🟠].");
    });

    it("keeps superscripts as raw <sup> HTML", () => {
        expect(converter.convert("<p>E = mc<sup>2</sup></p>")).toBe(
            "E = mc<sup>2</sup>",
        );
        expect(
            converter.convert(
                '<p class=MsoNormal>1<span style="vertical-align:super">er</span> avril</p>',
            ),
        ).toBe("1<sup>er</sup> avril");
    });

    it("keeps formatting inside superscripts", () => {
        expect(converter.convert("<p>x<sup><em>n</em></sup></p>")).toBe(
            "x<sup>*n*</sup>",
        );
    });

    it("still replaces superscripted footnote links with the placeholder", () => {
        expect(
            converter.convert(
                '<p>Claim<a href="#_ftn1"><sup>[1]</sup></a>.</p>',
            ),
        ).toBe("Claim[^🟠].");
    });

    it("keeps non-breaking spaces", () => {
        const md = converter.convert(
            "<p>650&nbsp;$, 70&nbsp;000 and Bonjour&nbsp;! «&nbsp;texte&nbsp;»</p>",
        );
        expect(md).toBe(
            "650\u00a0\\$, 70\u00a0000 and Bonjour\u00a0! «\u00a0texte\u00a0»",
        );
    });

    it("turns Word nested bullets (o and § with non-breaking spaces) into nested markdown bullets", () => {
        expect(converter.convert("<p>o&nbsp;&nbsp; Second</p>")).toBe(
            "  - Second",
        );
        expect(converter.convert("<p>§&nbsp; Third</p>")).toBe("    - Third");
    });

    it("merges a non-breaking space plus a regular space after a sentence into a regular space", () => {
        expect(converter.convert("<p>End.&nbsp; Next one.</p>")).toBe(
            "End. Next one.",
        );
        expect(converter.convert("<p>Really?&nbsp;&nbsp; Yes!&nbsp; Ok</p>")).toBe(
            "Really? Yes! Ok",
        );
        expect(converter.convert("<p>He said “stop.”&nbsp; Then</p>")).toBe(
            "He said “stop.” Then",
        );
    });

    it("merges a non-breaking space plus a regular space elsewhere into a non-breaking space", () => {
        expect(converter.convert("<p>Article&nbsp; 5 and 650 &nbsp;$</p>")).toBe(
            "Article\u00a05 and 650\u00a0\\$",
        );
    });

    it("leaves single non-breaking spaces and bullets alone", () => {
        expect(converter.convert("<p>Bonjour&nbsp;! Oui</p>")).toBe(
            "Bonjour\u00a0! Oui",
        );
        expect(converter.convert("<p>o&nbsp;&nbsp; Second</p>")).toBe(
            "  - Second",
        );
    });

    it("keeps subscripts as raw <sub> HTML", () => {
        expect(converter.convert("<p>CO<sub>2</sub> and H<sub>2</sub>O</p>")).toBe(
            "CO<sub>2</sub> and H<sub>2</sub>O",
        );
        expect(
            converter.convert(
                '<p>x<span style="vertical-align: sub">i</span></p>',
            ),
        ).toBe("x<sub>i</sub>");
    });

    it("keeps multiplication signs in the text", () => {
        expect(converter.convert("<p>Area: 3 × 4 m</p>")).toBe("Area: 3 × 4 m");
    });

    it("still turns × used as a bullet into a markdown bullet", () => {
        expect(converter.convert("<p>×&nbsp;&nbsp; Item</p>")).toBe("- Item");
    });
});
