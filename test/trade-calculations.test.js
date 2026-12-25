import assert from "node:assert/strict";
import test from "node:test";
import { calculatePnl, calculateTradeMetrics, classifyTradeOutcome, isClosedTrade, sumClosedTradePnlByCurrency, tradeNeedsCalculationUpdate } from "../assets/js/trade-calculations.js";

const baseTrade = {
    side: "long",
    entryPrice: 100,
    exitPrice: 100,
    quantity: 2,
    stopLoss: null,
    takeProfit: null,
    fees: 0,
    funding: 0,
    exitReason: ""
};

test("long trades trigger a loss at or below stop loss", () => {
    const result = classifyTradeOutcome({ ...baseTrade, exitPrice: 89, stopLoss: 90 });
    assert.deepEqual(result, { outcome: "loss", exitReason: "stop_loss" });
    assert.equal(calculatePnl({ ...baseTrade, exitPrice: 89 }), -22);
});

test("short trades trigger a loss at or above stop loss", () => {
    const result = classifyTradeOutcome({ ...baseTrade, side: "short", exitPrice: 110, stopLoss: 110 });
    assert.deepEqual(result, { outcome: "loss", exitReason: "stop_loss" });
    assert.equal(calculatePnl({ ...baseTrade, side: "short", exitPrice: 110 }), -20);
});

test("long and short take-profit boundaries are inclusive", () => {
    assert.deepEqual(
        classifyTradeOutcome({ ...baseTrade, exitPrice: 110, takeProfit: 110 }),
        { outcome: "win", exitReason: "take_profit" }
    );
    assert.deepEqual(
        classifyTradeOutcome({ ...baseTrade, side: "short", exitPrice: 90, takeProfit: 90 }),
        { outcome: "win", exitReason: "take_profit" }
    );
});

test("closed trades without triggered levels are classified by net P&L", () => {
    assert.deepEqual(
        classifyTradeOutcome({ ...baseTrade, exitPrice: 101 }),
        { outcome: "win", exitReason: "" }
    );
    assert.deepEqual(
        classifyTradeOutcome({ ...baseTrade, exitPrice: 101, fees: 2.5 }),
        { outcome: "loss", exitReason: "" }
    );
    assert.deepEqual(
        classifyTradeOutcome({ ...baseTrade, exitPrice: 100 }),
        { outcome: "breakeven", exitReason: "" }
    );
    assert.deepEqual(
        classifyTradeOutcome({ ...baseTrade, side: "short", exitPrice: 99 }),
        { outcome: "win", exitReason: "" }
    );
});

test("leverage changes margin return, not unit-based realized P&L", () => {
    const trade = { ...baseTrade, entryPrice: 100, exitPrice: 110, quantity: 2, leverage: 5 };
    assert.deepEqual(calculateTradeMetrics(trade), {
        pnl: 20,
        positionNotional: 200,
        marginUsed: 40,
        leverage: 5,
        returnOnMargin: 50
    });
});

test("forex lots apply the selected contract size to P&L and position size", () => {
    const trade = {
        ...baseTrade,
        market: "forex",
        entryPrice: 0.65,
        exitPrice: 0.651,
        quantity: 1,
        contractSize: 10_000,
        leverage: 100
    };

    const metrics = calculateTradeMetrics(trade);
    assert.ok(Math.abs(metrics.pnl - 10) < 1e-9);
    assert.equal(metrics.positionNotional, 6_500);
    assert.equal(metrics.marginUsed, 65);
    assert.equal(metrics.leverage, 100);
    assert.ok(Math.abs(metrics.returnOnMargin - (10 / 65 * 100)) < 1e-9);
});

test("legacy forex trades without a contract size keep unit-based P&L", () => {
    assert.ok(Math.abs(calculatePnl({ ...baseTrade, market: "forex", entryPrice: 0.65, exitPrice: 0.651 }) - 0.002) < 1e-12);
});

test("entered margin automatically derives leverage and return", () => {
    const trade = { ...baseTrade, entryPrice: 100, exitPrice: 110, quantity: 2, marginAmount: 20 };
    assert.deepEqual(calculateTradeMetrics(trade), {
        pnl: 20,
        positionNotional: 200,
        marginUsed: 20,
        leverage: 10,
        returnOnMargin: 100
    });
});

test("legacy trades are flagged until their derived result fields are saved", () => {
    const trade = { ...baseTrade, entryPrice: 100, exitPrice: 110, quantity: 2, leverage: 5 };
    const classification = classifyTradeOutcome(trade);
    const metrics = calculateTradeMetrics(trade);
    assert.equal(tradeNeedsCalculationUpdate(trade, classification, metrics), true);
    assert.equal(tradeNeedsCalculationUpdate({ ...trade, ...classification, ...metrics }, classification, metrics), false);
});

test("open trades are left unclassified", () => {
    assert.equal(classifyTradeOutcome({ ...baseTrade, exitPrice: "" }), null);
    assert.equal(calculatePnl({ ...baseTrade, exitPrice: "" }), null);
});

test("closed trade net P&L is totaled per currency and excludes open trades", () => {
    const totals = sumClosedTradePnlByCurrency([
        { ...baseTrade, currency: "TRY", exitPrice: 110 },
        { ...baseTrade, currency: "TRY", exitPrice: 95 },
        { ...baseTrade, currency: "USD", exitPrice: 105 },
        { ...baseTrade, currency: "EUR", outcome: "open", exitPrice: 120 }
    ]);

    assert.deepEqual([...totals], [["TRY", 10], ["USD", 10]]);
    assert.equal(isClosedTrade({ ...baseTrade, outcome: "open", exitPrice: 120 }), false);
});

test("partial closes retain their partial outcome", () => {
    assert.deepEqual(
        classifyTradeOutcome({ ...baseTrade, exitPrice: 101, outcome: "partial" }),
        { outcome: "partial", exitReason: "partial" }
    );
});

test("stale stop or target reasons are cleared when the level was not reached", () => {
    assert.deepEqual(
        classifyTradeOutcome({ ...baseTrade, exitPrice: 95, stopLoss: 90, exitReason: "stop_loss" }),
        { outcome: "loss", exitReason: "" }
    );
});
