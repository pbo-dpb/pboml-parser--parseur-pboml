import { h } from "vue";
import Details from "../../components/Details.js";
import rendererStrings from "../../renderer-strings.js";
import MarkdownDriver from "../../MarkdownDriver.js";

export default class SliceHtmlRenderer {
    constructor(slice) {
        this.slice = slice;
    }

    getLabelStringsSpanVnodesForLanguage(language) {
        let labelStrings = this.slice.labelStrings[language];
        // Titles (referenced_as and label) accept inline markdown and HTML
        // entities. MarkdownDriver sanitizes the output with DOMPurify.
        const md = new MarkdownDriver();
        md.shouldRenderInline(true);
        return labelStrings.map((str) =>
            h("span", {
                class:
                    'not-last:after:content-["–"] after:mx-1 after:text-gray-500' +
                    (labelStrings.length > 1 ? ` first:font-normal` : ""),
                innerHTML: md.render(str),
            }),
        );
    }

    _renderLabelTitleVnode(language, force = false) {
        if (
            (!this.slice.display_label && !force) ||
            !this.slice.label?.[language]
        )
            return null;

        let labelNodeType = "h2";
        let labelNodeClasses = [
            "font-thin",
            "break-after-avoid",
            "text-balance",
        ];

        if (this.slice.presentation) {
            labelNodeType = "header";
            labelNodeClasses.push("text-center text-xl");
        } else {
            labelNodeClasses.push("text-2xl");
        }

        if (this.slice.presentation === "figure") {
            labelNodeType = "figcaption";
        }

        return h(
            labelNodeType,
            {
                class: labelNodeClasses.join(" "),
                id: `${this.slice.anchor}-label`,
            },
            this.getLabelStringsSpanVnodesForLanguage(language),
        );
    }

    __renderMetaContentArrayVnodes(contentArray, language) {
        const md = new MarkdownDriver();
        let classes = [
            "pboml-prose",
            "prose-sm",
            "prose-p:my-0",
            "prose-td:border",
            "prose-td:border-gray-300",
            "dark:prose-td:border-gray-700",
            "prose-td:p-2",
            "prose-th:border",
            "prose-th:border-gray-300",
            "dark:prose-th:border-gray-700",
            "prose-th:font-semibold",
            "prose-th:p-2",
            "prose-th:text-left",
            "prose-table:table-fixed",
            "prose-table:w-full",
        ];

        return h(
            "div",
            { class: classes },
            contentArray.map((src) =>
                h("div", { innerHTML: md.render(src[language]) }),
            ),
        );
    }

    renderMetaVnodes(label, content, collapsible = false) {
        if (collapsible) {
            return [
                h(
                    Details,
                    { label: label },
                    {
                        default: () => content,
                    },
                ),
            ];
        }

        return [
            h(
                "dl",
                {
                    class: "flex flex-col grid-cols-3 gap-1 border-l-2 border-gray-200 dark:border-gray-700 pl-2 ",
                },
                [
                    h("dt", {
                        class: "text-sm font-semibold",
                        innerHTML: label,
                    }),
                    content,
                ],
            ),
        ];
    }

    renderSourcesVnodes(language) {
        if (!this.slice.sources.length) return [];
        return this.renderMetaVnodes(
            this.slice.sources.length > 1 ? "Sources" : "Source",
            this.__renderMetaContentArrayVnodes(this.slice.sources, language),
        );
    }

    renderNotesVnodes(language) {
        if (!this.slice.notes.length) return [];
        return this.renderMetaVnodes(
            this.slice.notes.length > 1 ? "Notes" : "Note",
            this.__renderMetaContentArrayVnodes(this.slice.notes, language),
        );
    }

    renderAltsVnodes(language) {
        if (!this.slice.alts.length) return [];
        return this.renderMetaVnodes(
            rendererStrings[language].alts_label,
            this.__renderMetaContentArrayVnodes(this.slice.alts, language),
            true,
        );
    }

    _renderMetaVnodes(language) {
        const metasVnodes = [
            ...this.renderAltsVnodes(language),
            ...this.renderSourcesVnodes(language),
            ...this.renderNotesVnodes(language),
        ];

        return metasVnodes.filter((v) => v).length
            ? h("div", { class: "flex flex-col gap-2" }, metasVnodes)
            : [];
    }

    buildVnodes(language, skipTitle = false) {
        return [
            skipTitle ? null : this._renderLabelTitleVnode(language),
            this.renderReadonlyVnode(language),
            this._renderMetaVnodes(language),
        ];
    }

    renderReadonlyVnode(language) {
        return [];
    }

    getSliceWrapperVnode(language) {
        let props = {
            class:
                "flex flex-col gap-4 print:mt-4 @container/slice" +
                (this.slice.print_only ? " hidden print:flex" : " flex"),
            id: this.slice.anchor,
        };
        let elType = "section";
        if (this.slice.presentation === "figure") {
            props = {
                ...props,
                "aria-labelledby": this.slice.label?.[language]
                    ? `${this.slice.anchor}-label`
                    : rendererStrings[language].figure_label,
                class:
                    props.class +
                    " bg-linear-to-tr from-transparent to-zinc-100 dark:to-zinc-800 rounded-tr-3xl p-4 break-inside-avoid-page pb__figure",
            };
            elType = "figure";
        } else if (this.slice.presentation === "aside") {
            props = {
                ...props,
                "aria-labelledby": this.slice.label?.[language]
                    ? `${this.slice.anchor}-label`
                    : rendererStrings[language].aside_label,
                class:
                    props.class +
                    " bg-linear-to-tr from-sky-50 to-sky-100 dark:from-transparent dark:to-sky-900 rounded-tr-3xl p-4 break-inside-avoid-page pb__aside",
            };
            elType = "aside";
        } else if (this.slice.presentation === "aside-2") {
            props = {
                ...props,
                "aria-labelledby": this.slice.label?.[language]
                    ? `${this.slice.anchor}-label`
                    : rendererStrings[language].aside_label,
                class:
                    props.class +
                    " bg-linear-to-tr from-sky-50 to-sky-100 dark:from-transparent dark:to-sky-900 border-l-3 border-l-blue-900 rounded-tr-3xl p-4 break-inside-avoid-page pb__aside-2",
            };
            elType = "aside";
        }

        return h(elType, props, []);
    }

    renderAsVnode(language = document.documentElement.lang, wrap = true) {
        if (wrap) {
            let sliceWrapper = this.getSliceWrapperVnode(language);
            sliceWrapper.children = this.buildVnodes(language);
            return sliceWrapper;
        }

        return this.buildVnodes(language);
    }
}
