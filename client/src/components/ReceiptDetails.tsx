import { cash } from '../api';
import type { Row } from '../ui';

/** Receipt amounts must never use the generic table's ellipsis styling. */
export function ReceiptDetails({ receipt }: { receipt: Row }) {
    const lines = Array.isArray(receipt.lines) ? receipt.lines as Row[] : [];
    const hasPayment = typeof receipt.cashReceived === 'number' && typeof receipt.changeDue === 'number';
    return <div className="receipt-details">
        <table className="receipt-items">
            <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
            <tbody>{lines.map((line, index) => <tr key={String(line.product ?? index)}>
                <td>{String(line.name ?? '')}</td>
                <td>{String(line.quantity ?? '')}</td>
                <td>{cash(Number(line.price))}</td>
                <td>{cash(Number(line.total))}</td>
            </tr>)}</tbody>
        </table>
        <div className="receipt-totals">
            <div><span>Subtotal</span><strong>{cash(Number(receipt.subtotal))}</strong></div>
            <div><span>Discount</span><strong>{cash(Number(receipt.discount))}</strong></div>
            <div className="receipt-grand-total"><span>Bill total</span><h2>{cash(Number(receipt.total))}</h2></div>
            <div><span>Amount paid (received)</span><strong>{hasPayment ? cash(receipt.cashReceived as number) : 'Not recorded'}</strong></div>
            <div><span>Amount returned (change)</span><strong>{hasPayment ? cash(receipt.changeDue as number) : 'Not recorded'}</strong></div>
        </div>
    </div>;
}
