import { Pool } from 'pg';
import { RemoteSensingWorker, type RemoteWorkerPorts } from './remote-sensing.worker';
export const workerShell=Object.freeze({status:'bootstrap' as const});
/** Deployment installs current authorization/window ports explicitly; no vendor or grant default. */
export function startRemoteSensingWorker(pool:Pool,ports?:RemoteWorkerPorts){
 const worker=new RemoteSensingWorker(pool,ports);let busy=false;
 const timer=setInterval(()=>{if(busy)return;busy=true;void worker.runOnce().catch(()=>process.stderr.write('RS_WORKER_CYCLE_FAILED\n')).finally(()=>{busy=false;});},1000);
 return {worker,async stop(){clearInterval(timer);await pool.end();}};
}
if(require.main===module){const runtime=startRemoteSensingWorker(new Pool({connectionString:process.env.DATABASE_URL,max:2,connectionTimeoutMillis:5000,statement_timeout:5000}));const stop=()=>{void runtime.stop().then(()=>process.exit(0));};process.once('SIGTERM',stop);process.once('SIGINT',stop);}
