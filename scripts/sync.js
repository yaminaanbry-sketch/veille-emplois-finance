// Synchronisation en ligne de commande (pour cron / planificateur de tâches) :
//   node scripts/sync.js            → toutes les sources
//   node scripts/sync.js amundi     → une seule source
import { startSync } from '../lib/sync.js';
import { db } from '../lib/store.js';

const run = startSync(process.argv[2]);
await run.promise;
for (const [id, s] of Object.entries(db.offers.sources)) {
  console.log(`${id.padEnd(10)} ${s.error ? 'ERREUR ' + s.error : 'OK'} — ${s.count} offres actives`);
}
