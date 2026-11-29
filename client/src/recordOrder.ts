/** Sort a copy of historical records by their actual timestamp, newest first.
 * Missing or invalid dates stay at the end; equal dates retain their input order.
 */
export function newestFirst<T>(records: readonly T[], dateOf: (record: T) => unknown): T[] {
    const timestamp = (record: T) => {
        const value = dateOf(record);
        if (typeof value !== 'string') return -Infinity;
        const parsed = Date.parse(value);
        return Number.isFinite(parsed) ? parsed : -Infinity;
    };
    return [...records].sort((a, b) => {
        const left = timestamp(a), right = timestamp(b);
        return left === right ? 0 : left > right ? -1 : 1;
    });
}
