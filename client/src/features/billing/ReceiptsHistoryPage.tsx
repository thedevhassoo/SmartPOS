import { useState } from 'react';
import { Alert, Button, LinearProgress, TextField } from '@mui/material';
import { api } from '../../api';
import { printReceipt } from '../../components/ReceiptPrint';
import { ReceiptDetails } from '../../components/ReceiptDetails';
import { newestFirst } from '../../recordOrder';
import { ActionForm, Card, Errors, Table, all, useLoad, useUser, type Page, type Row } from '../../ui';

// Mounted only for authorized roles: cashiers must not request restricted history.
function ManagementHistory({ onSelect }: { onSelect: (receipt: Row) => void }) {
    const user = useUser();
    const sales = useLoad<Row[]>('sales.history', []);
    const audit = useLoad<Row[]>('audit.list', []);
    const rows = newestFirst(sales.data, r => r.at);
    const records = newestFirst(audit.data, r => r.at);
    return <>
        <Card title="Authorized transaction history">
            <div className="row history-toolbar">
                <span className="muted">Newest sales first</span>
                <Button variant="outlined" disabled={sales.loading} onClick={() => void sales.refresh()}>Refresh sales</Button>
            </div>
            <Errors message={sales.error}/>
            {sales.loading && <LinearProgress aria-label="Loading sales history" sx={{ mb: 2 }}/>}
            {(!sales.loading || rows.length > 0) && <Table rows={rows}
                columns={['at', 'id', 'subtotal', 'discount', 'total', 'cashReceived', 'changeDue']}
                onSelect={onSelect}/>}
        </Card>
        <Card title="Audit trail (management)">
            <div className="row history-toolbar">
                <span className="muted">Newest records first</span>
                <Button variant="outlined" disabled={audit.loading} onClick={() => void audit.refresh()}>Refresh audit</Button>
            </div>
            <Errors message={audit.error}/>
            {audit.loading && <LinearProgress aria-label="Loading audit records" sx={{ mb: 2 }}/>}
            {(!audit.loading || records.length > 0) && <Table rows={records} columns={['at', 'id', 'actor', 'action', 'detail', 'archivedAt']}/>}
        </Card>
        {user?.role === 'Owner' && <ActionForm
            title="Archive audit record (original retained)"
            action="audit.archive"
            fields={[
                { key: 'id', label: 'Audit record', options: records.filter(r => !r.archivedAt).map(r => ({ value: String(r.id), label: String(r.action) + ' | ' + String(r.id) })) },
                { key: 'reason', label: 'Archive reason' },
                { key: 'confirm', label: 'Confirm traceable archival', type: 'checkbox' }
            ]}
            button="Archive record"
            onDone={() => void audit.refresh()}
        />}
    </>;
}
function Receipts() {
    const user = useUser();
    const [id, setId] = useState('');
    const [receipt, setReceipt] = useState<Row | null>(null);
    const [error, setError] = useState('');
    const [finding, setFinding] = useState(false);
    async function findReceipt() {
        if (!id.trim() || finding) return;
        setFinding(true);
        setError('');
        try {
            setReceipt(await api<Row>('sales.receipt', { id: id.trim() }));
        } catch (e) {
            setError((e as Error).message);
            setReceipt(null);
        } finally {
            setFinding(false);
        }
    }
    return <>
        <Card title="Find receipt">
            <form className="row" onSubmit={e => { e.preventDefault(); void findReceipt(); }}>
                <TextField size="small" label="Receipt ID" value={id}
                    onChange={e => setId(e.target.value)} disabled={finding} sx={{ flex: 1 }}/>
                <Button type="submit" variant="contained" disabled={finding || !id.trim()}>Find</Button>
            </form>
            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        </Card>
        {receipt && <Card title="Completed sale receipt">
            <p>Receipt: {String(receipt.id)}</p>
            <p>Time: {String(receipt.at)}</p>
            <ReceiptDetails receipt={receipt}/>
            <Button onClick={() => { try { printReceipt(receipt); } catch (e) { setError((e as Error).message); } }}>Print receipt</Button>
        </Card>}
        {(user?.role === 'Owner' || user?.role === 'Manager') && <ManagementHistory onSelect={r => {
            if (finding) return;
            setReceipt(r);
            setId(String(r.id));
            setError('');
        }}/>}
    </>;
}
export const page: Page = { id: 'receipts', title: 'Receipts & history', roles: all, component: Receipts };
