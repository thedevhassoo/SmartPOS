import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Checkbox, Chip, FormControlLabel, MenuItem, TextField } from '@mui/material';
import { FileSpreadsheet, Upload, CheckCircle2 } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { api } from '../../api';
import { newestFirst } from '../../recordOrder';
import { Card, Table, useLoad, managers, type Page, type Row } from '../../ui';

export type Job = {
    id: string;
    created: string;
    confirmed: boolean;
    cancelled?: boolean;
    rows: Row[];
};

function duplicateGroups(rows: Row[]) {
    const groups = new Map<string, Row[]>();
    for (const row of rows) {
        if (row.error && row.duplicateChoice !== 'Discard') continue;
        const barcode = String(row.barcode);
        groups.set(barcode, [...(groups.get(barcode) ?? []), row]);
    }
    return [...groups.entries()].filter(([, group]) => group.length > 1);
}

function CsvImport() {
    const reduced = useReducedMotion();
    const jobs = useLoad<Job[]>('imports.list', []);
    const [filename, setFilename] = useState('products.csv');
    const [csv, setCsv] = useState('');
    const [jobId, setJobId] = useState('');
    const [snapshot, setSnapshot] = useState<Job | null>(null);
    const [confirmed, setConfirmed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const lock = useRef(false);
    const fileInput = useRef<HTMLInputElement>(null);
    const job = snapshot?.id === jobId ? snapshot : jobs.data.find(item => item.id === jobId);
    const rows = job?.rows ?? [];
    const groups = duplicateGroups(rows);
    const unresolved = groups.some(([, group]) => group.filter(row => row.duplicateChoice === 'Keep').length !== 1 || group.some(row => !row.duplicateChoice));
    const outstanding = rows.filter(row => !row.error && row.existing && !row.decision);
    const active = !!job && !job.cancelled;
    const finished = rows.filter(row => row.status === 'Applied' || row.status === 'Skipped').length;
    const failed = rows.filter(row => row.status === 'Failed').length;
    const processing = !!job?.confirmed && active && rows.some(row => row.status === 'Preview');
    const refresh = jobs.refresh;

    useEffect(() => {
        if (!processing || busy) return;
        const timer = window.setInterval(() => { setSnapshot(null); void refresh(); }, 2000);
        return () => window.clearInterval(timer);
    }, [processing, busy, refresh]);

    async function run(action: string, body: Record<string, unknown>) {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            const result = await api<Job>(action, body);
            if (result?.id) {
                setJobId(result.id);
                setSnapshot(result);
            } else {
                setSnapshot(null);
            }
            setConfirmed(false);
            setNotice(action === 'imports.confirm' ? 'Import confirmed. Row outcomes update automatically.' : action === 'imports.preview' ? 'Preview created. Review the rows before confirming.' : 'Import updated.');
            await refresh();
        } catch (e) {
            setError((e as Error).message);
        } finally {
            lock.current = false;
            setBusy(false);
        }
    }
    function chooseJob(id: string) {
        setJobId(id);
        setSnapshot(null);
        setConfirmed(false);
        setError('');
        setNotice('');
    }
    return <>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
        {jobs.error && <Alert severity="error" sx={{ mb: 2 }}>{jobs.error}</Alert>}
        {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}
        <div className="workflow-steps" aria-label="Import progress">
            {['Upload & validate', 'Resolve conflicts', 'Confirm & results'].map((label, index) => <div key={label} className={'workflow-step' + (index === (job?.confirmed ? 2 : job ? 1 : 0) ? ' current' : '')}>
                <motion.span key={`${index}-${index === (job?.confirmed ? 2 : job ? 1 : 0)}`} initial={reduced ? false : { scale: 0.7 }} animate={{ scale: 1 }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 15 }}>{index + 1}</motion.span><strong>{label}</strong>
            </div>)}
        </div>
        <Card title="Upload products">
            <p className="muted">CSV columns in order: product_name, barcode, selling_price, storage_location. UTF-8, maximum 5 MB.</p>
            <div className="upload-row">
                <FileSpreadsheet size={25}/>
                <div className="upload-name"><strong title={filename}>{filename}</strong><small>Choose a CSV file or paste its contents below.</small></div>
                <input ref={fileInput} type="file" accept=".csv,text/csv" hidden onChange={async event => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    setError('');
                    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 5 * 1024 * 1024) {
                        setError('Choose a CSV file no larger than 5 MB.');
                        event.target.value = '';
                        return;
                    }
                    try { setCsv(await file.text()); setFilename(file.name); }
                    catch (e) { setError((e as Error).message); }
                }}/>
                <Button variant="outlined" disabled={busy} onClick={() => fileInput.current?.click()} startIcon={<Upload size={16}/>}>Choose CSV</Button>
            </div>
            <TextField multiline minRows={3} maxRows={8} fullWidth label="CSV content" value={csv} onChange={e => setCsv(e.target.value)} sx={{ my: 2 }} />
            <Button variant="contained" disabled={busy || !csv.trim()} onClick={() => void run('imports.preview', { csv, filename })}>Validate preview</Button>
        </Card>
        <Card title="Import history">
            <div className="row">
                <TextField select size="small" label="Select an import job" value={jobId} onChange={e => chooseJob(e.target.value)} disabled={busy} sx={{ flex: 1, minWidth: 200 }}>
                    {newestFirst(jobs.data, item => item.created).map(item => <MenuItem key={item.id} value={item.id}>{new Date(item.created).toLocaleString('en-PK')} | {item.rows.length} rows | {item.cancelled ? 'Cancelled' : item.confirmed ? 'Confirmed' : 'Preview'}</MenuItem>)}
                    {jobId && !jobs.data.some(item => item.id === jobId) && <MenuItem value={jobId}>{jobId}</MenuItem>}
                </TextField>
                <Button disabled={busy} onClick={() => { setSnapshot(null); void refresh(); }}>Refresh</Button>
            </div>
        </Card>
        {job && <>
            <Card title="Import summary and validated rows">
                <div className="row summary-chips"><Chip label={`${rows.length} rows`}/><Chip color="success" label={`${finished} processed`}/><Chip color={failed ? 'error' : 'default'} label={`${failed} failed`}/><Chip label={job.cancelled ? 'Cancelled' : job.confirmed ? 'Confirmed' : 'Preview only'}/></div>
                <Table rows={rows} columns={['line', 'name', 'barcode', 'price', 'location', 'error', 'duplicateChoice', 'decision', 'status']}/>
                {active && !job.confirmed && <Button color="error" sx={{ mt: 2 }} disabled={busy} onClick={() => void run('imports.cancel', { job: job.id })}>Cancel preview</Button>}
            </Card>
            {active && !job.confirmed && groups.map(([barcode, group]) => <Card key={barcode} title={`Duplicate barcode: ${barcode}`}>
                <p className="muted">Choose exactly one row to keep. Changing the retained row resets prior matching decisions.</p>
                <Table rows={group} columns={['line', 'name', 'price', 'location', 'duplicateChoice']} onSelect={row => { if (!busy) void run('imports.choose', { job: job.id, row: row.id }); }}/>
            </Card>)}
            {active && !unresolved && <Card title="Review row decisions">
                <p className="muted">Existing products require Replace or Skip. New valid rows can be imported automatically, or skipped. Failed rows can be refreshed and reconsidered.</p>
                {rows.filter(row => !row.error && (job.confirmed ? row.status === 'Failed' : row.status !== 'Applied' && row.status !== 'Skipped')).map(row => <div className="decision-row" key={String(row.id)}>
                    <div><strong title={String(row.name)}>{String(row.name)}</strong><small>Row {String(row.line)} | {row.existing ? 'Existing product' : 'New product'} | {String(row.decision ?? 'No decision')}</small></div>
                    <div className="row">
                        {row.status === 'Failed' && <Button size="small" disabled={busy} onClick={() => void run('imports.refresh', { job: job.id, row: row.id })}>Refresh conflict</Button>}
                        <Button size="small" variant={row.decision === 'Replace' ? 'contained' : 'outlined'} disabled={busy || (row.status === 'Failed' && row.message !== 'Ready for new decision')} onClick={() => void run('imports.decide', { job: job.id, row: row.id, decision: 'Replace' })}>{row.existing ? 'Replace' : 'Use row'}</Button>
                        <Button size="small" variant={row.decision === 'Skip' ? 'contained' : 'outlined'} disabled={busy} onClick={() => void run('imports.decide', { job: job.id, row: row.id, decision: 'Skip' })}>Skip</Button>
                    </div>
                </div>)}
            </Card>}
            {active && <Card title="Confirm and process">
                {unresolved && <Alert severity="warning">Resolve duplicate barcode groups first.</Alert>}
                {!unresolved && outstanding.length > 0 && !job.confirmed && <Alert severity="warning">Choose Replace or Skip for {outstanding.length} existing product rows.</Alert>}
                <FormControlLabel control={<Checkbox checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={busy}/>} label="I confirm the preview and row decisions"/>
                <Button variant="contained" disabled={busy || !confirmed || unresolved || (!job.confirmed && outstanding.length > 0)} onClick={() => void run('imports.confirm', { job: job.id, confirm: true, resume: true })}>{job.confirmed ? 'Resume import' : 'Confirm import'}</Button>
                {processing && <div role="status" className="import-progress">
                    <p className="muted">Processing rows in the background. Results refresh automatically.</p>
                    <div className="progress-track" role="progressbar" aria-label="Processed import rows" aria-valuemin={0} aria-valuemax={Math.max(rows.length, 1)} aria-valuenow={finished}>
                        <motion.div className="progress-fill" initial={false} animate={{ width: `${rows.length ? finished / rows.length * 100 : 0}%` }} transition={{ duration: reduced ? 0 : 0.35 }}/>
                    </div>
                    <small>{finished} of {rows.length} rows processed</small>
                </div>}
                {job.confirmed && finished === rows.length && <p className="success-note"><CheckCircle2 size={18}/> All rows processed.</p>}
            </Card>}
            {job.confirmed && <Card title="Import results"><Table rows={rows} columns={['line', 'name', 'barcode', 'decision', 'status', 'outcome', 'attempts', 'message']}/></Card>}
        </>}
    </>;
}

export const page: Page = { id: 'import-preview', title: 'CSV import', roles: managers, component: CsvImport };
