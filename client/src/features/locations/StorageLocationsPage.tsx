import { useState } from 'react';
import { Button, MenuItem, TextField } from '@mui/material';
import { api } from '../../api';
import { ActionForm, Card, Table, Errors, useLoad, Options, managers, type Page, type Row } from '../../ui';

function Locations() {
    const locations = useLoad<Row[]>('locations.list', []);
    const products = useLoad<Row[]>('products.list', []);
    const [selected, setSelected] = useState<Row | undefined>();
    const [filter, setFilter] = useState('');
    const [filtered, setFiltered] = useState<Row[] | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    function refresh() {
        void locations.refresh();
        void products.refresh();
        setFiltered(null);
    }
    async function filterProducts() {
        setBusy(true);
        setError('');
        try { setFiltered(await api<Row[]>('locations.filter', { location: filter })); }
        catch (e) { setError((e as Error).message); }
        finally { setBusy(false); }
    }
    return <>
        <Errors message={locations.error || products.error || error}/>
        <Card title="Storage locations">
            <p className="muted">Select a location to rename it. Products can have one current location or remain unassigned.</p>
            <Table rows={locations.data} columns={['name', 'count', 'id']} onSelect={setSelected}/>
        </Card>
        <div className="feature-grid">
            <ActionForm title="Create or rename location" action="locations.save" initial={selected} fields={[
                { key: 'id', label: 'Existing location ID (optional)', optional: true },
                { key: 'name', label: 'Location name' }
            ]} onDone={() => { setSelected(undefined); refresh(); }}/>
            <ActionForm title="Assign product" action="locations.assign" fields={[
                { key: 'product', label: 'Product', options: Options(products.data) },
                { key: 'location', label: 'Location (blank unassigns)', optional: true, options: [{ value: '', label: 'Unassigned' }, ...Options(locations.data)] }
            ]} onDone={refresh}/>
        </div>
        <Card title="Find products by location">
            <div className="row" style={{ marginBottom: 16 }}>
                <TextField select size="small" label="Current location" value={filter} onChange={e => { setFilter(e.target.value); setFiltered(null); }} sx={{ flex: 1, minWidth: 180 }} slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}>
                    <MenuItem value="">Unassigned</MenuItem>
                    {Options(locations.data).map(option => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
                </TextField>
                <Button variant="contained" disabled={busy} onClick={() => void filterProducts()}>Filter products</Button>
            </div>
            {filtered === null ? <p className="muted">Choose a location and filter to view its products.</p> : <Table rows={filtered} columns={['name', 'barcode', 'category', 'price']}/>}
        </Card>
        <ActionForm title="Delete location (products become unassigned)" action="locations.delete" fields={[
            { key: 'id', label: 'Location', options: Options(locations.data) },
            { key: 'confirm', label: 'Confirm deletion and unassignment', type: 'checkbox' }
        ]} button="Delete location" onDone={() => { setSelected(undefined); setFilter(''); refresh(); }}/>
    </>;
}
export const page: Page = { id: 'locations', title: 'Storage locations', roles: managers, component: Locations };
