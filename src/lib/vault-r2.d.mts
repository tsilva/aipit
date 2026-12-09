export const MARKER: string;
export function settings(env?:Record<string,string|undefined>):{base:string;prefix:string};
export function createVaultR2(env?:Record<string,string|undefined>):{
 check():Promise<{ok:boolean;read_only:boolean;credential_mode:string}>;
 key(slug:string):string;
 put(input:{key:string;body:string;contentType:string},signal?:AbortSignal):Promise<void>;
 get(key:string,signal?:AbortSignal):Promise<string|null>;
};
