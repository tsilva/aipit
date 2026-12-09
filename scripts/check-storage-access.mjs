import {createVaultR2} from '../src/lib/vault-r2.mjs';
try{const value=await createVaultR2().check();if(!value.ok||!value.read_only)throw new Error();console.log(JSON.stringify({ok:true,read_only:true,credential_mode:'public-placeholder'}));}
catch{console.log(JSON.stringify({ok:false,reason:'R2 read-only metadata check failed; provider details withheld'}));process.exitCode=1;}
