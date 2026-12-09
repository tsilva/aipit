export const MARKER='aipit_storage_public_placeholder';
export function settings(env=process.env){
 try{const p=['HTTP_PROXY','HTTPS_PROXY'].map(k=>new URL(env[k])),base=new URL(env.AIPIT_STORAGE_BASE_URL);
 if(env.AIPIT_STORAGE_TRANSPORT!=='agent-vault'||env.AIPIT_STORAGE_TOKEN!==MARKER||env.R2_ACCESS_KEY_ID||env.R2_SECRET_ACCESS_KEY||env.AWS_ACCESS_KEY_ID||env.AWS_SECRET_ACCESS_KEY
  ||env.NODE_ENV!=='development'||env.VERCEL||env.VERCEL_ENV||env.NO_PROXY||env.no_proxy||env.NODE_TLS_REJECT_UNAUTHORIZED==='0'||env.NODE_USE_ENV_PROXY!=='1'
  ||p[0].href!==p[1].href||['http_proxy','https_proxy'].some(k=>env[k]&&env[k]!==env.HTTP_PROXY)||p.some(x=>x.protocol!=='http:'||x.host!=='127.0.0.1:8283'||!x.password)||base.protocol!=='http:'||base.hostname!=='127.0.0.1'||!base.port||base.pathname!=='/'||base.search||base.hash||base.username||base.password||! /^(?:[A-Za-z0-9_-]+\/)+$/.test(env.AIPIT_STORAGE_PREFIX))throw new Error();
 return {base:base.href,prefix:env.AIPIT_STORAGE_PREFIX};}catch{throw new Error('Expected the reviewed AIPit storage Vault session');}
}
export function createVaultR2(env=process.env){
 const initial=settings(env);
 async function call(mode,data,signal){if(JSON.stringify(settings(env))!==JSON.stringify(initial))throw new Error('Storage binding changed');
 const timeout=AbortSignal.timeout(30000);
 let response;try{response=await fetch(new URL('v1/r2/'+mode,initial.base),{method:'POST',headers:{'Content-Type':'application/json','Aipit-R2-Credential':MARKER},body:JSON.stringify(data),redirect:'error',signal:signal?AbortSignal.any([signal,timeout]):timeout});}catch{throw new Error('Storage transport failed; details withheld');}
 if(!response.ok){await response.body?.cancel();throw new Error('Storage operation failed; details withheld');}const value=await response.json();if(!value.ok)throw new Error('Storage rejected');return value;
 }
 return {check:()=>call('check',{}),key:slug=>{if(!/^[A-Za-z0-9_-]{6,128}$/.test(slug))throw new Error('Invalid share key');return initial.prefix+slug+'.json';},
 put:async(data,signal)=>{await call('put',data,signal);},get:async(key,signal)=>(await call('get',{key},signal)).value};
}
