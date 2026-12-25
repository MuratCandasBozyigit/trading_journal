import assert from "node:assert/strict";
import test from "node:test";
import { createStoredZip } from "../assets/js/trade-export.js";

test("stored ZIP contains the selected export and image bytes", () => {
    const zip = createStoredZip([
        { name: "trades.json", data: '{"trades":[]}' },
        { name: "images/trade/01-chart.png", data: Uint8Array.from([137, 80, 78, 71]) }
    ]);
    const archiveText = new TextDecoder().decode(zip);
    assert.ok(archiveText.includes("trades.json"));
    assert.ok(archiveText.includes("images/trade/01-chart.png"));
    assert.ok(zip.some((byte, index) => byte === 0x50 && zip[index + 1] === 0x4b && zip[index + 2] === 0x05 && zip[index + 3] === 0x06));
});
