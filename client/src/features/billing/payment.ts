/** Parse a PKR input into exact integer minor units, without floating-point rounding. */
export function parsePaymentAmount(value: string): number | null {
    const text = value.trim();
    if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(text)) return null;
    const [whole, fraction = ''] = text.split('.');
    return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/** Format integer minor units for the server's exact-payment contract. */
export function paymentDecimal(minor: number): string {
    return `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
}

export function paymentBreakdown(value: string, total: number) {
    const received = parsePaymentAmount(value);
    if (received === null || !Number.isSafeInteger(total) || total < 0) return null;
    return {
        received,
        change: Math.max(0, received - total),
        shortfall: Math.max(0, total - received),
        netPaid: paymentDecimal(total),
    };
}
