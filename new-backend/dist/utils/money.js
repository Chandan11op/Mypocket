"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toPaise = toPaise;
exports.fromPaise = fromPaise;
/**
 * Convert a decimal string (e.g. "2500.50") or number to integer paise.
 * Avoids floating-point drift by parsing string digits directly.
 */
function toPaise(amount) {
    const str = typeof amount === 'number' ? amount.toFixed(2) : amount.trim();
    if (!/^-?\d+(\.\d{1,2})?$/.test(str)) {
        throw new Error(`Invalid monetary amount: "${amount}"`);
    }
    const negative = str.startsWith('-');
    const unsigned = negative ? str.slice(1) : str;
    const [whole, frac = ''] = unsigned.split('.');
    const paise = parseInt(whole, 10) * 100 + parseInt(frac.padEnd(2, '0'), 10);
    return negative ? -paise : paise;
}
/**
 * Convert integer paise to a two-decimal string (e.g. 250050 -> "2500.50").
 */
function fromPaise(paise) {
    const rounded = Math.round(paise);
    const negative = rounded < 0;
    const abs = Math.abs(rounded);
    const whole = Math.floor(abs / 100);
    const frac = (abs % 100).toString().padStart(2, '0');
    return `${negative ? '-' : ''}${whole}.${frac}`;
}
//# sourceMappingURL=money.js.map