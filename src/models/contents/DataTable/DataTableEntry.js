export default class DataTableEntry {
    static defaults = {
        emphasize: false,
    };

    /*
     * Keys that new table columns (variables) may not use: the entry
     * formatting property, plus the formatting keys of the removed chart
     * slice. Old documents can still have `skip_chart` or `tension` on their
     * rows; keeping these names reserved stops a new column from picking up
     * those leftover values.
     */
    static reservedKeys = ["emphasize", "skip_chart", "tension"];
    static #legacyChartKeys = ["skip_chart", "tension"];

    /**
     * @param {object} payload Row values (one key per variable) and formatting properties.
     * @param {string[]} variableKeys Keys of the table's variables. Leftover
     *        chart keys (`skip_chart`, `tension`) are dropped unless a variable
     *        actually uses that key.
     */
    constructor(payload, variableKeys = []) {
        if (!payload) {
            payload = {};
        }

        for (const [key, value] of Object.entries(payload)) {
            if (
                DataTableEntry.#legacyChartKeys.includes(key) &&
                !variableKeys.includes(key)
            )
                continue;
            this[key] = value;
        }

        this.emphasize = payload?.emphasize
            ? payload.emphasize
            : DataTableEntry.defaults.emphasize;
    }

    toArray() {
        let arrayout = {};
        for (const [key, value] of Object.entries(this)) {
            arrayout[key] = value;
        }

        // Remove default values from  output
        for (const [key, value] of Object.entries(DataTableEntry.defaults)) {
            if (arrayout[key] == value) {
                delete arrayout[key];
            }
        }

        return arrayout;
    }
}
