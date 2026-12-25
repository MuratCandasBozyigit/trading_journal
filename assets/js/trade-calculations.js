export function calculatePnl(trade) {
    if (trade.exitPrice === null || trade.exitPrice === undefined || trade.exitPrice === "") return null;
    const entryPrice = Number(trade.entryPrice);
    const exitPrice = Number(trade.exitPrice);
    const quantity = Number(trade.quantity);
    const contractSize = getContractSize(trade);
    if (
        !["long", "short"].includes(trade.side)
        || !Number.isFinite(entryPrice)
        || entryPrice <= 0
        || !Number.isFinite(exitPrice)
        || exitPrice < 0
        || !Number.isFinite(quantity)
        || quantity <= 0
        || contractSize === null
    ) return null;

    const direction = trade.side === "short" ? -1 : 1;
    const gross = (exitPrice - entryPrice) * quantity * contractSize * direction;
    const feesValue = Number(trade.fees);
    const fundingValue = Number(trade.funding);
    const fees = Number.isFinite(feesValue) ? feesValue : 0;
    const funding = Number.isFinite(fundingValue) ? fundingValue : 0;
    const pnl = gross - fees - funding;
    return Number.isFinite(pnl) ? pnl : null;
}

function getContractSize(trade) {
    if (trade.market !== "forex" || trade.contractSize === null || trade.contractSize === undefined || trade.contractSize === "") {
        return 1;
    }
    const contractSize = Number(trade.contractSize);
    return Number.isFinite(contractSize) && contractSize > 0 ? contractSize : null;
}

export function isClosedTrade(trade) {
    if (trade.outcome) return trade.outcome !== "open";
    return trade.exitPrice !== null && trade.exitPrice !== undefined && trade.exitPrice !== "";
}

export function sumClosedTradePnlByCurrency(trades) {
    return trades.reduce((totals, trade) => {
        if (!isClosedTrade(trade)) return totals;
        const pnl = calculatePnl(trade);
        if (pnl === null) return totals;

        const currency = trade.currency || "TRY";
        totals.set(currency, (totals.get(currency) || 0) + pnl);
        return totals;
    }, new Map());
}

export function calculateTradeMetrics(trade) {
    const pnl = calculatePnl(trade);
    const entryPrice = Number(trade.entryPrice);
    const quantity = Number(trade.quantity);
    const contractSize = getContractSize(trade);
    if (contractSize === null) {
        return { pnl, positionNotional: null, marginUsed: null, leverage: null, returnOnMargin: null };
    }
    if (!Number.isFinite(entryPrice) || entryPrice <= 0 || !Number.isFinite(quantity) || quantity <= 0) {
        return { pnl, positionNotional: null, marginUsed: null, leverage: null, returnOnMargin: null };
    }

    const positionNotional = entryPrice * quantity * contractSize;
    if (!Number.isFinite(positionNotional)) {
        return { pnl, positionNotional: null, marginUsed: null, leverage: null, returnOnMargin: null };
    }
    const enteredMargin = Number(trade.marginAmount);
    const enteredLeverage = Number(trade.leverage);
    const marginUsed = Number.isFinite(enteredMargin) && enteredMargin > 0
        ? enteredMargin
        : Number.isFinite(enteredLeverage) && enteredLeverage > 0
            ? positionNotional / enteredLeverage
            : null;
    const leverage = Number.isFinite(enteredMargin) && enteredMargin > 0
        ? positionNotional / enteredMargin
        : Number.isFinite(enteredLeverage) && enteredLeverage > 0
            ? enteredLeverage
            : null;

    return {
        pnl,
        positionNotional,
        marginUsed,
        leverage,
        returnOnMargin: pnl !== null && marginUsed !== null ? (pnl / marginUsed) * 100 : null
    };
}

export function tradeNeedsCalculationUpdate(trade, classification, metrics) {
    return (classification && (
        trade.outcome !== classification.outcome
        || (trade.exitReason || "") !== classification.exitReason
    )) || Object.entries(metrics).some(([key, value]) => trade[key] !== value);
}

export function classifyTradeOutcome(trade) {
    const pnl = calculatePnl(trade);
    if (pnl === null) return null;

    const entryPrice = Number(trade.entryPrice);
    const exitPrice = Number(trade.exitPrice);
    const isLong = trade.side === "long";
    const stopLoss = Number(trade.stopLoss);
    const takeProfit = Number(trade.takeProfit);
    const hasStopLoss = Number.isFinite(stopLoss) && stopLoss > 0
        && (isLong ? stopLoss <= entryPrice : stopLoss >= entryPrice);
    const hasTakeProfit = Number.isFinite(takeProfit) && takeProfit > 0
        && (isLong ? takeProfit > entryPrice : takeProfit < entryPrice);
    const stopTriggered = hasStopLoss && (isLong ? exitPrice <= stopLoss : exitPrice >= stopLoss);
    const takeProfitTriggered = hasTakeProfit && (isLong ? exitPrice >= takeProfit : exitPrice <= takeProfit);

    if (stopTriggered) return { outcome: "loss", exitReason: "stop_loss" };
    if (takeProfitTriggered) return { outcome: "win", exitReason: "take_profit" };
    if (trade.exitReason === "partial" || trade.outcome === "partial") {
        return { outcome: "partial", exitReason: "partial" };
    }
    if (trade.exitReason === "stop_loss" || trade.exitReason === "take_profit") {
        return { outcome: pnl > 0 ? "win" : pnl < 0 ? "loss" : "breakeven", exitReason: "" };
    }

    return {
        outcome: pnl > 0 ? "win" : pnl < 0 ? "loss" : "breakeven",
        exitReason: trade.exitReason || ""
    };
}
