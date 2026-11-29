import { useState } from 'react';
import { Alert, Button, LinearProgress, MenuItem, TextField } from '@mui/material';
import { RotateCcw, PackageCheck, ClipboardCheck } from 'lucide-react';
import { cash } from '../../api';
import { newestFirst } from '../../recordOrder';
import { ActionForm, Card, Errors, Table, all, useLoad, useUser, val, type Page, type Row } from '../../ui';
import { RefundRequestSection } from './RefundRequestSection';

type Option = { value: string; label: string };

function refundOptions(rows: Row[]): Option[] {
    return rows.map(r => ({
        value: String(r.id),
        label: `${r.id} | ${r.quantity} units | ${typeof r.amount === 'number' ? cash(r.amount) : 'Amount unavailable'}`
    }));
}

function NoEligibleRecords({ title, message }: { title: string; message: string }) {
    return <Card title={title}><p className="muted">{message}</p></Card>;
}

function RefundsAndReturns() {
    const user = useUser();
    const refunds = useLoad<Row[]>('refunds.list', []);
    const [filter, setFilter] = useState('All');
    const [selectedId, setSelectedId] = useState('');
    const canManage = user?.role === 'Owner' || user?.role === 'Manager';
    const pending = refundOptions(refunds.data.filter(r => r.state === 'Pending'));
    const approved = refundOptions(refunds.data.filter(r => r.state === 'Approved'));
    const inspectable = refundOptions(refunds.data.filter(r => r.state !== 'Rejected' && !r.disposition));
    const finalizable = refundOptions(refunds.data.filter(r => r.state === 'Refunded' && r.inspection && !r.disposition));
    const displayed = newestFirst(filter === 'All' ? refunds.data : refunds.data.filter(r => r.state === filter), r => r.requested);
    const selected = refunds.data.find(r => String(r.id) === selectedId);
    const refresh = () => { void refunds.refresh(); };

    return <>
        <Errors message={refunds.error}/>
        {refunds.loading && <LinearProgress aria-label="Refreshing refunds and returns" sx={{ mb: 2 }}/>}
        <Card title="Refunds and returns workflow">
            <p className="muted">Find the original receipt, request a refund, record its external outcome and inspect the returned goods here. Monetary refunds and physical stock disposition are separate decisions.</p>
            <div className="refund-workflow-summary">
                <div><RotateCcw size={20}/><span><strong>Refund request</strong><small>Verify the sale and choose eligible units.</small></span></div>
                {canManage && <div><ClipboardCheck size={20}/><span><strong>Refund processing</strong><small>Review requests and confirm external payment returns.</small></span></div>}
                <div><PackageCheck size={20}/><span><strong>Return inspection</strong><small>Record condition{canManage ? ' and decide whether stock can be resold.' : ' for authorized stock review.'}</small></span></div>
            </div>
        </Card>
        <RefundRequestSection onChange={refunds.refresh}/>
        {canManage && <div className="feature-grid">
            {pending.length ? <ActionForm
                title="Approve or reject refund"
                action="refunds.review"
                fields={[
                    { key: 'id', label: 'Pending request', options: pending },
                    { key: 'decision', label: 'Decision', options: ['Approve', 'Reject'].map(value => ({ value, label: value })) },
                    { key: 'amount', label: 'Approved amount PKR (optional)', optional: true }
                ]}
                button="Save decision"
                onDone={refresh}
            /> : <NoEligibleRecords title="Approve or reject refund" message="No pending requests to review."/>}
            {approved.length ? <ActionForm
                title="Record external refund outcome"
                action="refunds.complete"
                fields={[
                    { key: 'id', label: 'Approved request', options: approved },
                    { key: 'confirm', label: 'External refund confirmed', type: 'checkbox' },
                    { key: 'reference', label: 'External reference (required on confirmation)', optional: true },
                    { key: 'issue', label: 'Reconciliation issue (if unconfirmed)', optional: true }
                ]}
                button="Record outcome"
                onDone={refresh}
            /> : <NoEligibleRecords title="Record external refund outcome" message="No approved requests awaiting an external refund outcome."/>}
        </div>}
        <div className={canManage ? 'feature-grid' : undefined}>
            {inspectable.length ? <ActionForm
                title="Initial return inspection"
                action="returns.inspect"
                fields={[
                    { key: 'id', label: 'Refund / return', options: inspectable },
                    { key: 'condition', label: 'Observed physical condition', type: 'textarea' }
                ]}
                button="Record inspection"
                onDone={refresh}
            /> : <NoEligibleRecords title="Initial return inspection" message="No returns are available for inspection."/>}
            {canManage && (finalizable.length ? <ActionForm
                title="Authorized stock disposition"
                action="returns.disposition"
                fields={[
                    { key: 'id', label: 'Inspected completed refund', options: finalizable },
                    { key: 'decision', label: 'Disposition', options: ['Resellable', 'Non-resellable'].map(value => ({ value, label: value })) }
                ]}
                button="Finalize return"
                onDone={refresh}
            /> : <NoEligibleRecords title="Authorized stock disposition" message="A completed refund and physical inspection are required before stock disposition."/>)}
        </div>
        {!canManage && <Alert severity="info" sx={{ mb: 2 }}>The Owner or Store Manager must approve monetary refunds and authorize any return to available stock.</Alert>}
        <Card title="Refund and return history">
            <div className="row refund-history-toolbar">
                <TextField select size="small" label="Refund status" value={filter} onChange={e => { setFilter(e.target.value); setSelectedId(''); }} sx={{ minWidth: 190 }}>
                    {['All', 'Pending', 'Approved', 'Rejected', 'Refunded'].map(status => <MenuItem key={status} value={status}>{status}</MenuItem>)}
                </TextField>
                <Button variant="outlined" onClick={refresh} disabled={refunds.loading}>Refresh</Button>
            </div>
            <Table rows={displayed} columns={['requested', 'id', 'sale', 'line', 'quantity', 'amount', 'state', 'disposition', 'restocked']} onSelect={r => setSelectedId(String(r.id))}/>
        </Card>
        {selected && <Card title="Selected refund and return details">
            <p className="refund-detail-id"><strong>Refund ID:</strong> {val(selected.id)}</p>
            <dl className="refund-details-grid">
                <div><dt>Original receipt</dt><dd>{val(selected.sale)}</dd></div>
                <div><dt>Requested date</dt><dd>{formatDate(selected.requested)}</dd></div>
                <div><dt>Refund status</dt><dd>{val(selected.state)}</dd></div>
                <div><dt>Refund amount</dt><dd>{typeof selected.amount === 'number' ? cash(selected.amount) : 'Unavailable'}</dd></div>
                <div><dt>External confirmation date</dt><dd>{formatDate(selected.confirmed)}</dd></div>
                <div><dt>External reference</dt><dd>{val(selected.reference)}</dd></div>
                <div><dt>Reason / notes</dt><dd>{val(selected.reason)}</dd></div>
                <div><dt>Reconciliation issue</dt><dd>{val(selected.issue)}</dd></div>
                <div><dt>Physical inspection</dt><dd>{val(selected.inspection)}</dd></div>
                <div><dt>Stock disposition</dt><dd>{val(selected.disposition)}</dd></div>
            </dl>
            <Button variant="outlined" onClick={() => setSelectedId('')}>Close details</Button>
        </Card>}
    </>;
}

function formatDate(value: unknown): string {
    if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return val(value);
    return new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

export const page: Page = { id: 'refunds', title: 'Refunds & returns', roles: all, component: RefundsAndReturns };
