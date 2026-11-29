import { useState } from 'react';
import { Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grow, TextField } from '@mui/material';
import { motion, useReducedMotion } from 'framer-motion';
import { api } from '../../api';
import { Card, Errors, useLoad, managers, type Page, type Row } from '../../ui';

type Recommendation = {
    product: string;
    name: string;
    start: string;
    end: string;
    units: number;
    velocity: number;
    stock: number;
    history: boolean;
    sufficient: boolean;
    suggestion: number | null;
    expiryUnits: number;
    reason: string;
    attention: string;
    uncertainty: string;
};

function Insights() {
    const insights = useLoad<Recommendation[]>('ai.recommendations', []);
    const products = useLoad<Row[]>('products.list', []);
    const [search, setSearch] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [selected, setSelected] = useState<Recommendation | null>(null);
    const [busy, setBusy] = useState(false);
    const reducedMotion = useReducedMotion();
    const visible = insights.data.filter(item => item.name.toLowerCase().includes(search.toLowerCase()));
    const configuredThreshold = (id: string) => products.data.find(product => product.id === id)?.threshold;
    async function accept() {
        if (!selected || selected.suggestion === null || busy) return;
        setBusy(true);
        setError('');
        setMessage('');
        try {
            await api('ai.accept', { product: selected.product, threshold: selected.suggestion, confirm: true });
            setMessage(`${selected.name}: low-stock threshold updated to ${selected.suggestion} units.`);
            setSelected(null);
            await Promise.all([insights.refresh(), products.refresh()]);
        } catch (e) {
            setError((e as Error).message);
            setSelected(null);
        } finally { setBusy(false); }
    }
    return <>
        <Errors message={insights.error || products.error || error}/>
        {message && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMessage('')}>{message}</Alert>}
        <Card title="How AI insights work">
            <ul className="insight-list">
                <li><strong>Sales history:</strong> net units sold over the latest 30 calendar days, after recorded refunded units.</li>
                <li><strong>Daily sales rate:</strong> net units divided by 30. A suggestion requires at least 30 days of product history and 10 net units sold.</li>
                <li><strong>Suggested low-stock threshold:</strong> seven days of estimated demand, rounded up to whole units.</li>
                <li><strong>Accept threshold:</strong> replaces the product's current low-stock alert threshold with the suggested value. A low-stock alert appears when positive available stock is at or below that threshold. This does not order products, change quantities or complete a sale.</li>
                <li><strong>Limitations:</strong> historical sales do not guarantee future demand. Review stock and expiry information before accepting.</li>
            </ul>
            <div className="row"><TextField size="small" label="Search recommendations" value={search} onChange={e => setSearch(e.target.value)} sx={{ flex: 1, minWidth: 180 }}/><Button variant="outlined" onClick={() => { void insights.refresh(); void products.refresh(); }}>Refresh insights</Button></div>
        </Card>
        {insights.loading && !insights.data.length && <p className="muted">Loading recommendations...</p>}
        {!insights.loading && !visible.length && <p className="muted">No matching recommendations.</p>}
        <div className="insights-grid">
            {visible.map((item, index) => <motion.div key={item.product} initial={reducedMotion ? false : { opacity: 0.35, y: 18, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: reducedMotion ? 0 : 0.34, delay: reducedMotion ? 0 : Math.min(index, 5) * 0.045 }}>
                <Card title={item.name}>
                    <ul className="insight-list">
                        <li><strong>Evidence:</strong> <Chip size="small" color={item.sufficient ? 'success' : 'warning'} label={item.sufficient ? 'Sufficient history' : 'Insufficient data'}/></li>
                        <li><strong>Observation period:</strong> {item.start} to {item.end}</li>
                        <li><strong>Net units sold:</strong> {item.units} units</li>
                        <li><strong>Daily sales rate:</strong> {item.velocity.toFixed(2)} units/day</li>
                        <li><strong>Available stock:</strong> {item.stock} units</li>
                        <li><strong>Current alert threshold:</strong> {configuredThreshold(item.product) == null ? 'Unavailable' : `${String(configuredThreshold(item.product))} units`}</li>
                        <li><strong>Suggested threshold:</strong> {item.suggestion === null ? 'Not available - insufficient history or sales' : `${item.suggestion} units (7 days of estimated sales)`}</li>
                        <li><strong>Restocking guidance:</strong> {item.suggestion === null ? 'Collect more sales history before using a demand estimate.' : item.stock < item.suggestion ? 'Stock is below the suggested coverage. Review replenishment.' : 'Stock meets or exceeds the suggested coverage.'}</li>
                        <li><strong>Expiry / inventory attention:</strong> {item.attention}</li>
                        <li><strong>Uncertainty:</strong> {item.uncertainty}</li>
                        {item.suggestion !== null && <li className="insight-action"><Button className="compact-pill" variant="contained" color="secondary" disabled={busy || Number(configuredThreshold(item.product)) === item.suggestion} onClick={() => setSelected(item)}>{Number(configuredThreshold(item.product)) === item.suggestion ? 'Threshold applied' : 'Accept threshold'}</Button></li>}
                    </ul>
                </Card>
            </motion.div>)}
        </div>
        <Dialog open={selected !== null} onClose={() => { if (!busy) setSelected(null); }} fullWidth maxWidth="xs" TransitionComponent={Grow} transitionDuration={reducedMotion ? 0 : 260}>
            <DialogTitle>Apply suggested threshold?</DialogTitle>
            <DialogContent>
                <p><strong>{selected?.name}</strong></p>
                <p>Change the low-stock alert threshold to {selected?.suggestion} units. This only changes when the stock alert is triggered; it does not purchase or add inventory.</p>
            </DialogContent>
            <DialogActions><Button disabled={busy} onClick={() => setSelected(null)}>Cancel</Button><Button variant="contained" disabled={busy} onClick={() => void accept()}>{busy ? 'Applying...' : 'Apply threshold'}</Button></DialogActions>
        </Dialog>
    </>;
}
export const page: Page = { id: 'insights', title: 'AI insights', roles: managers, component: Insights };
