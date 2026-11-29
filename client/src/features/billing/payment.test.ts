import { describe, expect, it } from 'vitest';
import { parsePaymentAmount, paymentBreakdown, paymentDecimal } from './payment';

describe('External payment and change', () => {
    it('accepts an exact amount without change', () => {
        expect(paymentBreakdown('125.50', 12550)).toEqual({ received: 12550, change: 0, shortfall: 0, netPaid: '125.50' });
    });
    it('calculates change without changing the net amount sent to the server', () => {
        expect(paymentBreakdown('200', 12550)).toEqual({ received: 20000, change: 7450, shortfall: 0, netPaid: '125.50' });
    });
    it('detects a one-paisa shortfall', () => {
        expect(paymentBreakdown('125.49', 12550)?.shortfall).toBe(1);
    });
    it('handles zero and fractional amounts exactly', () => {
        expect(paymentBreakdown('0', 0)?.change).toBe(0);
        expect(paymentBreakdown('0.30', 29)?.change).toBe(1);
        expect(paymentDecimal(1)).toBe('0.01');
        expect(parsePaymentAmount('0001.2')).toBe(120);
    });
    it('rejects invalid, negative, excessive-precision and oversized inputs', () => {
        for (const input of ['', '-1', '1.001', '1e3', 'NaN', 'Infinity', '1000000000', '12,000']) {
            expect(parsePaymentAmount(input)).toBeNull();
        }
    });
});
