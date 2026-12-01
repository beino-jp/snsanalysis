import handler from '../.open-next/worker.js';
import { withDatabaseUrl } from '../src/server/db';
export { AnalysisWorkflow } from './analysis';
export { LiveAnalysisWorkflow } from './live-analysis';
export default {
  ...handler,
  scheduled(_event, env, ctx) {
    ctx.waitUntil(withDatabaseUrl(env.HYPERDRIVE.connectionString, async()=>{
      const {cleanupExpired}=await import('../src/worker/retention');
      await cleanupExpired();
    })
      .catch(() => { console.error('RETENTION_CLEANUP_FAILED'); }));
  },
};
