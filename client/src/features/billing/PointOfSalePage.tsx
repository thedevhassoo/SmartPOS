import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Alert, Button, Checkbox, Chip, CircularProgress, FormControlLabel, IconButton, InputAdornment, TextField } from '@mui/material';
import { Barcode, CheckCircle2, Minus, Plus, Search, ShoppingCart, Trash2 } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AnimatedValue } from '../../components/AnimatedValue';
import { api, cash } from '../../api';
import { printReceipt } from '../../components/ReceiptPrint';
import { ReceiptDetails } from '../../components/ReceiptDetails';
import { paymentBreakdown, paymentDecimal } from './payment';
import { newestFirst } from '../../recordOrder';
import { Card, Table, all, useLoad, type Page, type Row } from '../../ui';
type Product = {
    id: string;
    name: string;
    barcode: string;
    price: number;
    available: number;
    location: string;
};
type Entry = {
    product: string;
    quantity: number;
};
type Quote = {
    lines: Row[];
    subtotal: number;
    discount: number;
    total: number;
    offer: string | null;
};
type Draft = {
    id: string;
    items: Entry[];
    saved: string;
};
type OfferSummaryProps = {
    offer: string | null;
    discount: number;
};
const installedModules = import.meta.glob('./*.tsx');
const hasPush = Object.keys(installedModules).some(path => path.endsWith('/ReceiptsHistoryPage.tsx'));
const summaries = import.meta.glob<{
    OfferPricingSummary?: ComponentType<OfferSummaryProps>;
}>('../offers/*.tsx', { eager: true });
const OfferSummary = Object.values(summaries).find(module => module.OfferPricingSummary)?.OfferPricingSummary;
function Checkout() {
    const reduced = useReducedMotion();
    const [code, setCode] = useState('');
    const [name, setName] = useState('');
    const [found, setFound] = useState<Product[]>([]);
    const [catalog, setCatalog] = useState<Record<string, Product>>({});
    const [entries, setEntries] = useState<Entry[]>([]);
    const [quote, setQuote] = useState<Quote | null>(null);
    const [quotedSignature, setQuotedSignature] = useState('');
    const [quoteError, setQuoteError] = useState('');
    const [draft, setDraft] = useState('');
    const [savedSignature, setSavedSignature] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [paid, setPaid] = useState('');
    const [checked, setChecked] = useState(false);
    const [receipt, setReceipt] = useState<Row | null>(null);
    const [busy, setBusy] = useState(false);
    const [retryPayment, setRetryPayment] = useState<{ draft: string; paid: string; received: number; change: number } | null>(null);
    const frozen = busy || retryPayment !== null;
    const [quoting, setQuoting] = useState(false);
    const [scanning, setScanning] = useState(0);
    const drafts = useLoad<Draft[]>('drafts.list', []);
    const input = useRef<HTMLInputElement>(null);
    const queue = useRef(Promise.resolve());
    const request = useRef(0);
    const locked = useRef(false);
    const barcodeBuffer = useRef('');
    const signature = JSON.stringify(entries);
    const saved = !!draft && signature === savedSignature;
    // Preserve the last quote for item labels, but never authorize payment against it.
    const quoteReady = entries.length > 0 && !!quote && quotedSignature === signature && !quoting && !quoteError;
    const quoteUpdating = entries.length > 0 && !quoteReady && !quoteError;
    const payment = quoteReady && quote ? paymentBreakdown(paid, quote.total) : null;
    const paymentSufficient = payment !== null && payment.shortfall === 0;
    function add(product: Product) {
        setCatalog(old => ({ ...old, [product.id]: product }));
        setEntries(old => old.some(x => x.product === product.id) ? old.map(x => x.product === product.id ? { ...x, quantity: x.quantity + 1 } : x) : [...old, { product: product.id, quantity: 1 }]);
        setNotice(`${product.name} added`);
    }
    useEffect(() => {
        const current = ++request.current;
        setChecked(false);
        setQuoteError('');
        if (!entries.length) {
            setQuote(null);
            setQuotedSignature('');
            setQuoting(false);
            setPaid('');
            return;
        }
        setQuoting(true);
        // Keep the existing rows and price labels mounted while the new quote arrives.
        api<Quote>('drafts.quote', { items: entries }).then(result => {
            if (request.current === current) {
                setQuote(result);
                setQuotedSignature(signature);
                setPaid(paymentDecimal(result.total));
            }
        }).catch(e => {
            if (request.current === current) {
                setQuoteError((e as Error).message);
            }
        }).finally(() => {
            if (request.current === current) {
                setQuoting(false);
            }
        });
        return () => { if (request.current === current) ++request.current; };
    }, [entries, signature]);
    function scan() {
        const value = barcodeBuffer.current.trim();
        if (!value || locked.current || retryPayment) {
            return;
        }
        // Clear synchronously, preventing duplicate handling of the same terminator.
        barcodeBuffer.current = '';
        setCode('');
        setScanning(old => old + 1);
        queue.current = queue.current.then(async () => {
            try {
                setError('');
                const result = await api<Product[]>('products.lookup', { barcode: value });
                if (!result.length) {
                    setError(`Unknown barcode ${value}. Search by product name.`);
                    return;
                }
                add(result[0]);
            }
            catch (e) {
                setError((e as Error).message);
            }
            finally {
                setScanning(old => old - 1);
            }
        });
        input.current?.focus();
    }
    async function save() {
        if (locked.current || scanning || !quoteReady || !quote || retryPayment) {
            return;
        }
        locked.current = true;
        setBusy(true);
        setError('');
        try {
            const result = await api<{
                draft: Draft;
                quote: Quote;
            }>('drafts.save', { id: draft || undefined, items: entries });
            setDraft(result.draft.id);
            setSavedSignature(signature);
            setQuote(result.quote);
            setQuotedSignature(signature);
            setPaid(paymentDecimal(result.quote.total));
            setChecked(false);
            setNotice('Draft saved. Stock has not changed.');
            await drafts.refresh();
        }
        catch (e) {
            setError((e as Error).message);
        }
        finally {
            locked.current = false;
            setBusy(false);
        }
    }
    async function push() {
        if (locked.current || scanning || (!retryPayment && (!checked || !quoteReady || !quote || !paymentSufficient))) return;
        locked.current = true;
        setBusy(true);
        setError('');
        let pushAttempted = false;
        try {
            let payment = retryPayment;
            if (!payment) {
                const amounts = quote ? paymentBreakdown(paid, quote.total) : null;
                if (!quote || !amounts || amounts.shortfall > 0) {
                    throw new Error('The amount received must cover the current bill total.');
                }
                const confirmedTotal = quote.total;
                let draftId = draft;
                if (!saved) {
                    const result = await api<{ draft: Draft; quote: Quote }>('drafts.save', { id: draft || undefined, items: entries });
                    draftId = result.draft.id;
                    setDraft(draftId);
                    setSavedSignature(signature);
                    setQuote(result.quote);
                    setQuotedSignature(signature);
                    if (confirmedTotal !== result.quote.total) {
                        // Keep the actual amount tendered; require confirmation of the new change.
                        setChecked(false);
                        throw new Error('The bill total changed. Reconcile the external payment before pushing.');
                    }
                }
                // The server verifies net payment and stores tender and change atomically.
                payment = { draft: draftId, paid: amounts.netPaid, received: amounts.received, change: amounts.change };
                setRetryPayment(payment);
            }
            pushAttempted = true;
            const result = await api<Row>('sales.push', { draft: payment.draft, key: payment.draft, paid: payment.paid, cashReceived: paymentDecimal(payment.received), paymentChecked: true });
            setRetryPayment(null);
            setDraft('');
            setSavedSignature('');
            setEntries([]);
            setQuote(null);
            setQuotedSignature('');
            setPaid('');
            // Use persisted server values rather than rebuilding the receipt locally.
            setReceipt(result);
            setNotice('Sale completed.');
            setChecked(false);
            await drafts.refresh();
        } catch (e) {
            const message = (e as Error).message;
            // A server-declared validation failure is not an uncertain network outcome.
            // Preserve the stable key for a network failure; do not edit or collect payment again.
            const validationFailure = /insufficient available stock|paid amount differs|verify external payment|amount received must cover/i.test(message);
            if (validationFailure) {
                setRetryPayment(null);
                setChecked(false);
                if (/paid amount differs/i.test(message)) {
                    try {
                        setQuote(await api<Quote>('drafts.quote', { items: entries }));
                        setQuotedSignature(signature);
                    } catch {
                        setQuote(null);
                        setQuotedSignature('');
                        setQuoteError('Could not refresh the bill. Edit the bill to retry the quote.');
                    }
                }
            }
            setError(message + (pushAttempted && !validationFailure ? ' If the outcome is uncertain, retry the same Push; do not collect payment again.' : ''));
        } finally {
            locked.current = false;
            setBusy(false);
        }
    }
    function newDraft() {
        if (retryPayment) return;
        if (entries.length && !saved && !window.confirm('Discard unsaved changes?')) {
            return;
        }
        setDraft('');
        setSavedSignature('');
        setEntries([]);
        setReceipt(null);
        setError('');
        setNotice('');
        setChecked(false);
        input.current?.focus();
    }
    return <>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
            {error}
        </Alert>}
        <AnimatePresence initial={false}>
        {notice && <motion.div key={notice} initial={reduced ? false : { opacity: 0.3, y: -9 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: reduced ? 1 : 0 }} transition={{ duration: reduced ? 0 : 0.23 }}><Alert
            severity={notice === 'Sale completed.' ? 'success' : 'info'}
            sx={{ mb: 2 }}
            onClose={() => setNotice('')}
        >
            {notice}
        </Alert></motion.div>}
        </AnimatePresence>
        <div className="checkout">
            <div>
                <Card title="Find products">
                    <div className={'scan-hint' + (scanning > 0 ? ' is-scanning' : '')}>
                        <Barcode size={20}/>
                        <div>
                            <strong>USB barcode scanner ready</strong>
                            <small>Scan into the barcode field or enter the code manually, then press Enter.</small>
                        </div>
                    </div>
                    <form className="row" onSubmit={e => {
        e.preventDefault();
        scan();
    }}>
                        <TextField
                            inputRef={input}
                            autoFocus
                            label="Barcode"
                            value={code}
                            disabled={frozen}
                            onChange={e => {
        barcodeBuffer.current = e.target.value;
        setCode(e.target.value);
    }}
                            size="small"
                            sx={{ flex: 1 }}
                            slotProps={{ input: { startAdornment: <InputAdornment position="start">
                                <Barcode size={18}/>
                            </InputAdornment> } }}
                        />
                        <Button variant="contained" color="secondary" type="submit" disabled={frozen || !code}>Add barcode</Button>
                    </form>
                    <form
                        className="row"
                        style={{ marginTop: 12 }}
                        onSubmit={async (e) => {
            e.preventDefault();
            try {
                const results = await api<Product[]>('products.lookup', { name });
                setFound(results);
                setError(results.length ? '' : 'No matching products found.');
            }
            catch (e) {
                setError((e as Error).message);
            }
        }}
                    >
                        <TextField
                            label="Product name"
                            disabled={frozen}
                            size="small"
                            value={name}
                            onChange={e => setName(e.target.value)}
                            sx={{ flex: 1 }}
                            slotProps={{ input: { startAdornment: <InputAdornment position="start">
                                <Search size={17}/>
                            </InputAdornment> } }}
                        />
                        <Button variant="outlined" type="submit" disabled={frozen || !name.trim()}>Search</Button>
                    </form>
                    {found.map((product, index) => <motion.div className="product-result" key={product.id} initial={reduced ? false : { opacity: 0.4, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: reduced ? 0 : 0.25, delay: reduced ? 0 : Math.min(index, 5) * 0.035 }}>
                        <div className="product-avatar">
                            <ShoppingCart size={18}/>
                        </div>
                        <div className="product-result-main">
                            <strong title={product.name}>
                                {product.name}
                            </strong>
                            <small>{product.barcode} | {product.location} | {product.available} available</small>
                        </div>
                        <strong>
                            {cash(product.price)}
                        </strong>
                        <Button size="small" disabled={frozen} onClick={() => add(product)}>Add</Button>
                    </motion.div>)}
                </Card>
                <Card title="Saved drafts">
                    <Table
                        rows={newestFirst(drafts.data, d => d.saved).map(d => ({
        id: d.id, saved: d.saved, items: d.items.length
    }))}
                        columns={['id', 'saved', 'items']}
                        onSelect={row => {
            if (frozen || scanning) {
                return;
            }
            if (entries.length && !saved && !window.confirm('Discard unsaved changes?')) {
                return;
            }
            const current = drafts.data.find(d => d.id === row.id);
            if (current) {
                setDraft(current.id);
                setEntries(current.items);
                setSavedSignature(JSON.stringify(current.items));
                setReceipt(null);
            }
        }}
                    />
                </Card>
                {receipt && <Card title="Completed receipt">
                    <div className="receipt-content">
                        <p><motion.span className="receipt-check" initial={reduced ? false : { scale: 0.35, rotate: -35 }} animate={{ scale: 1, rotate: 0 }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 350, damping: 16 }}><CheckCircle2 size={20}/></motion.span> Sale completed</p>
                        <small>Receipt {String(receipt.id)}</small>
                        <ReceiptDetails receipt={receipt}/>
                    </div>
                    <Button variant="outlined" onClick={() => { try { printReceipt(receipt); } catch (e) { setError((e as Error).message); } }}>Print receipt</Button>
                </Card>}
            </div>
            <div>
                <Card title="Current bill">
                    <div className="bill-heading">
                        <Chip
                            size="small"
                            label={saved ? 'Saved draft' : 'Current bill'}
                            color={saved ? 'success' : 'default'}
                            variant="outlined"
                        />
                        <span className="muted">{entries.reduce((sum, x) => sum + x.quantity, 0)} units</span>
                    </div>
                    {!entries.length && <div className="table-empty">
                        <ShoppingCart size={32} strokeWidth={1.5}/>
                        <strong>Start a new bill</strong>
                        <span>Scan a product or search by name.</span>
                    </div>}
                    {entries.map(entry => {
            const line = quote?.lines.find(item => item.product === entry.product);
            const product = catalog[entry.product];
            const price = typeof line?.price === 'number' ? line.price : product?.price;
            return <motion.div className="bill-line" key={entry.product} initial={reduced ? false : { opacity: 0.4, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: reduced ? 0 : 0.24, ease: 'easeOut' }}>
                        <div className="bill-line-label">
                            <strong title={String(line?.name ?? product?.name ?? 'Loading item')}>
                                {String(line?.name ?? product?.name ?? 'Loading item')}
                            </strong>
                            <small>
                                {price !== undefined ? cash(price) : 'Calculating'}
                            </small>
                        </div>
                        <div className="quantity-controls">
                            <IconButton
                                size="small"
                                aria-label="Decrease quantity"
                                disabled={frozen || entry.quantity <= 1}
                                onClick={() => setEntries(old => old.map(x => x.product === entry.product ? { ...x, quantity: x.quantity - 1 } : x))}
                            >
                                <Minus size={15}/>
                            </IconButton>
                            <span className="quantity-value" aria-live="polite">{entry.quantity}</span>
                            <IconButton
                                size="small"
                                aria-label="Increase quantity"
                                disabled={frozen}
                                onClick={() => setEntries(old => old.map(x => x.product === entry.product ? { ...x, quantity: x.quantity + 1 } : x))}
                            >
                                <Plus size={15}/>
                            </IconButton>
                        </div>
                        <strong>
                            {price !== undefined ? cash(price * entry.quantity) : '-'}
                        </strong>
                        <IconButton
                            aria-label="Remove item"
                            size="small"
                            color="error"
                            disabled={frozen}
                            onClick={() => setEntries(old => old.filter(x => x.product !== entry.product))}
                        >
                            <Trash2 size={16}/>
                        </IconButton>
                    </motion.div>;
        })}
                    <div className="bill-total" aria-busy={quoteUpdating}>
                        {quoteUpdating && <p className="muted" role="status">Updating bill total...</p>}
                        {quoteError && <Alert severity="error" sx={{ mb: 1 }}>{quoteError}</Alert>}
                        <div>
                            <span>Subtotal</span>
                            <strong>
                                {quoteReady && quote ? cash(quote.subtotal) : entries.length ? '-' : cash(0)}
                            </strong>
                        </div>
                        {OfferSummary && quoteReady && quote ? <OfferSummary offer={quote.offer} discount={quote.discount}/> : <div>
                            <span>Offer discount</span>
                            <strong>
                                {quoteReady && quote ? cash(quote.discount) : entries.length ? '-' : cash(0)}
                            </strong>
                        </div>}
                        <div className="total-line">
                            <span>Total</span>
                            <strong>
                                {quoteReady && quote ? cash(quote.total) : entries.length ? (quoteError ? 'Unavailable' : 'Updating...') : cash(0)}
                            </strong>
                        </div>
                    </div>
                    <div className="row">
                        <Button variant="outlined" disabled={frozen || scanning > 0} onClick={newDraft}>New draft</Button>
                        <Button
                            variant="outlined"
                            className="wide-button"
                            sx={{ flex: 1 }}
                            disabled={frozen || scanning > 0 || !quoteReady}
                            onClick={() => void save()}
                        >Save for later</Button>
                    </div>
                    {scanning > 0 && <p className="muted">Processing {scanning} scan(s)...</p>}
                </Card>
                {hasPush && <Card title="External payment verification">
                    <p className="muted">Enter the amount received outside SmartPOS. Return any change due, verify payment, then Push directly. The bill is saved automatically.</p>
                    <TextField
                        fullWidth
                        label="Externally paid (PKR)"
                        slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                        error={quoteReady && !retryPayment && paid !== '' && (!payment || payment.shortfall > 0)}
                        helperText={quoteReady && !payment && paid !== '' ? 'Enter a valid amount with up to two decimal places.' : undefined}
                        value={paid}
                        disabled={frozen || !quoteReady}
                        onChange={e => {
            setPaid(e.target.value);
            setChecked(false);
        }}
                        size="small"
                    />
                    <div className="payment-breakdown" aria-live="polite">
                        <div><span>Bill total</span><strong>{quoteReady && quote ? cash(quote.total) : entries.length ? '-' : cash(0)}</strong></div>
                        <div><span>Amount received</span><strong>{payment ? cash(payment.received) : '-'}</strong></div>
                        {payment && payment.shortfall > 0 ? (
                            <div className="payment-balance payment-shortfall">
                                <span>Remaining amount</span><strong><AnimatedValue value={cash(payment.shortfall)}/></strong>
                            </div>
                        ) : (
                            <div className="payment-balance payment-change">
                                <span>Change due</span><strong><AnimatedValue value={payment ? cash(payment.change) : '-'}/></strong>
                            </div>
                        )}
                    </div>
                    <FormControlLabel control={<Checkbox
                            checked={checked}
                            disabled={!paymentSufficient || frozen || !quoteReady}
                            onChange={e => setChecked(e.target.checked)}
                        />} label="External payment received and checked"/>
                    {payment && payment.change > 0 && <p className="muted">Return {cash(payment.change)} to the customer before confirming.</p>}
                    {!busy && retryPayment && <Alert severity="warning" sx={{ mb: 2 }}>The prior Push has an uncertain outcome. Retry the same payment without collecting it again.</Alert>}
                    <Button
                        fullWidth
                        className="wide-button"
                        variant="contained"
                        disabled={busy || scanning > 0 || (!retryPayment && (!checked || !quoteReady || !paymentSufficient))}
                        onClick={() => void push()}
                    >
                        {busy ? <CircularProgress size={19} color="inherit"/> : retryPayment ? 'Retry same Push' : 'Push paid bill'}
                    </Button>
                </Card>}
            </div>
        </div>
    </>;
}
export const page: Page = {
    id: 'pos', title: 'Point of sale', roles: all, component: Checkout
};
