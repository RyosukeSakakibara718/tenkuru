const origin = 'https://ryosukesakakibara718.github.io';
const allowed = new Set([origin,'http://127.0.0.1:5173','http://127.0.0.1:4173']);
const json = (status:number,body:unknown,request:Request) => new Response(JSON.stringify(body),{status,headers:{
  'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':allowed.has(request.headers.get('origin')||'') ? request.headers.get('origin')! : origin,
  'Access-Control-Allow-Headers':'content-type,authorization,apikey,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Vary':'Origin','Cache-Control':'no-store'
}});
Deno.serve(async(request:Request)=>{
  if(request.headers.has('origin')&&!allowed.has(request.headers.get('origin')!))return json(403,{error:'このページからは共有できません。'},request);
  if(request.method==='OPTIONS')return json(200,{},request);
  if(request.method!=='POST')return json(405,{error:'対応していないリクエストです。'},request);
  try{
    if(!request.headers.get('content-type')?.startsWith('application/json'))return json(415,{error:'共有する内容を確認してください。'},request);
    const reader=request.body?.getReader();if(!reader)return json(400,{error:'共有する内容がありません。'},request);
    let size=0;const chunks:Uint8Array[]=[];
    while(true){const{done,value}=await reader.read();if(done)break;size+=value.length;if(size>524288){await reader.cancel();return json(413,{error:'共有する内容が大きすぎます。範囲を分けて共有してください。'},request);}chunks.push(value);}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    const input=JSON.parse(new TextDecoder().decode(bytes));
    if(!['deck','route','part'].includes(input.kind)||!input.data||typeof input.data!=='object'||Array.isArray(input.data))return json(400,{error:'共有する内容を確認してください。'},request);
    const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),url=Deno.env.get('SUPABASE_URL');
    if(!key||!url)throw Error('unavailable');
    const ip=request.headers.get('x-forwarded-for')?.split(',')[0].trim()||'unknown';
    const signing=await crypto.subtle.importKey('raw',new TextEncoder().encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const requester=[...new Uint8Array(await crypto.subtle.sign('HMAC',signing,new TextEncoder().encode(`${new Date().toISOString().slice(0,10)}:${ip}`)))].map(n=>n.toString(16).padStart(2,'0')).join('');
    const response=await fetch(`${url}/rest/v1/rpc/tenkuru_share_create`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({p_payload:{kind:input.kind,data:input.data},p_requester:requester}),signal:AbortSignal.timeout(10000)});
    const result=await response.json();
    if(!response.ok){if(result.message==='rate_limited')return json(429,{error:'リンクの作成が集中しています。時間をおいて再度お試しください。'},request);if(result.message==='invalid_payload')return json(400,{error:'デッキ名と共有する内容を確認してください。'},request);throw Error('unavailable');}
    if(typeof result!=='string'||!/^[A-Za-z0-9_-]{16}$/.test(result))throw Error('unavailable');
    return json(201,{url:`https://ryosukesakakibara718.github.io/tenkuru/#${result}`},request);
  }catch(e){return json(e instanceof SyntaxError?400:503,{error:e instanceof SyntaxError?'共有する内容を確認してください。':'リンクを作成できませんでした。時間をおいて再度お試しください。'},request);}
});
