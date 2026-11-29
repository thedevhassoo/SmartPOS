import { loadRoutes } from './core/load.ts';
import { buildDemo, dryRunState, DEMO_PASSWORD } from './demo-data/generate.ts';
import { verifyDemo } from './demo-data/verify.ts';

const args = process.argv.slice(2);
if (args.length !== 1 || !['--dry-run', '--apply'].includes(args[0])) {
    throw Error('Usage: npx tsx seed-demo.ts --dry-run OR npx tsx seed-demo.ts --apply');
}
const registry = await loadRoutes();
const now = new Date();
if (args[0] === '--dry-run') {
    const state = dryRunState();
    const result = buildDemo(state, registry, now);
    verifyDemo(state, now);
    const { flattenState, hydrateState } = await import('./core/relational-repositories.ts');
    verifyDemo(hydrateState(flattenState(state)), now);
    console.log(JSON.stringify(result, null, 2));
    console.log('In-memory demo generation, relational projection round-trip and invariant checks passed. No database was modified.');
} else {
    const { config } = await import('./core/config.ts');
    const dbName = decodeURIComponent(new URL(config.DATABASE_URL).pathname.slice(1));
    if (!dbName.endsWith('_demo')) throw Error('For safety, seed only a dedicated database whose name ends in _demo (e.g. smartpos_demo).');
    const { PgStore } = await import('./core/postgres.ts');
    const { setPasswordCodec } = await import('./core/model.ts');
    const bcrypt = (await import('bcryptjs')).default;
    setPasswordCodec({ hash: v => bcrypt.hashSync(v, 12), verify: (v, h) => bcrypt.compareSync(v, h) });
    const store = new PgStore(config.DATABASE_URL);
    try {
        const result = await store.transaction(state => {
            const summary = buildDemo(state, registry, now, process.env.DEMO_STAFF_PASSWORD || DEMO_PASSWORD);
            verifyDemo(state, now);
            return summary;
        });
        console.log(JSON.stringify(result, null, 2));
        console.log('Demo data committed. Existing owner credentials remain unchanged.');
    } finally {
        await store.pool.end();
    }
}
