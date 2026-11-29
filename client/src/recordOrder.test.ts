import { describe, expect, it } from 'vitest';
import { newestFirst } from './recordOrder';

describe('Historical record ordering', () => {
    it('orders actual instants across timezone offsets without mutating input', () => {
        const input = [
            { id: 'older', at: '2026-11-30T21:00:00Z' },
            { id: 'newest', at: '2026-12-01T03:00:00+05:00' },
            { id: 'oldest', at: '2026-11-29T00:00:00Z' }
        ];
        expect(newestFirst(input, r => r.at).map(r => r.id)).toEqual(['newest', 'older', 'oldest']);
        expect(input.map(r => r.id)).toEqual(['older', 'newest', 'oldest']);
    });
    it('puts missing/invalid dates last and preserves equal timestamp order', () => {
        const input = [{ at: null }, { at: '2026-12-01T00:00:00Z' }, { at: '2026-12-01T00:00:00Z' }, { at: 'invalid' }];
        expect(newestFirst(input, r => r.at)).toEqual([input[1], input[2], input[0], input[3]]);
        expect(newestFirst([], () => undefined)).toEqual([]);
    });
});
