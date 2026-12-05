import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { createRequire } from "node:module";
const require=createRequire(import.meta.url);
function load(file,mocks={}) {
 const code=ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};vm.runInNewContext(code,{exports,require:name=>name in mocks?mocks[name]:require(name),Request,Response,Headers,URL,TextDecoder,Date,setTimeout,clearTimeout,process:{env:{NEXT_PUBLIC_SITE_URL:'https://test.example'}}});return exports;
}
test('chat quota per Cloudflare IP; fallback cannot be bypassed by X-Forwarded-For',async()=>{
 const rate=load('src/lib/chat-rate-limit.ts');
 const headers=new Headers({'cf-connecting-ip':'192.0.2.10'});
 for(let i=0;i<8;i++)assert.equal(rate.allowChatRequest(headers,10),true);
 assert.equal(rate.allowChatRequest(headers,10),false);
 assert.equal(rate.allowChatRequest(new Headers({'cf-connecting-ip':'192.0.2.11'}),10),true);
 for(let i=0;i<8;i++)assert.equal(rate.allowChatRequest(new Headers({'x-forwarded-for':'192.0.2.'+i}),10),true);
 assert.equal(rate.allowChatRequest(new Headers({'x-forwarded-for':'192.0.2.250'}),10),false);
 assert.equal(rate.allowChatRequest(headers,60011),true);
 await assert.rejects(()=>rate.readChatBody(new Request('https://test.example',{method:'POST',body:'x'.repeat(33000)})),/chat_body_limit/);
});
test('OAuth callback requires matching unexpired state cookie and same user, consumes cookie',async()=>{
 const next={redirect:url=>({url:String(url),cookies:{set:(...args)=>next.cookie=args}})};
 let swaps=0;
 const meli={exchangeCode:async()=>{swaps++;return {access_token:'synthetic'};},meliMe:async()=>({nickname:'QA'}),saveConnection:async()=>{}};
 const cb=load('src/app/api/meli/callback/route.ts',{'next/server':{NextResponse:next},'@/lib/supabase-server':{getCurrentUser:async()=>({id:'mine'})},'@/lib/meli':meli});
 const state='a'.repeat(64);
 const req=(s,c)=>({url:'https://test.example/api/meli/callback?code=synthetic'+(s?'&state='+s:''),cookies:{get:()=>c?{value:JSON.stringify(c)}:undefined}});
 for(const [s,c] of [[null,null],[state,null],[state,{state,userId:'other'}],['b'.repeat(64),{state,userId:'mine'}]]) {
  assert.match((await cb.GET(req(s,c))).url,/error=/);assert.equal(swaps,0);
 }
 assert.match((await cb.GET(req(state,{state,userId:'mine'}))).url,/ok=1/);
 assert.equal(swaps,1);assert.equal(next.cookie[2].maxAge,0);
});
test('crawler burst coalesces repeated categories and bounds concurrent distinct loads',async()=>{
 const {createCatalogLoader}=load('src/lib/catalog-load.ts');
 let calls=0,running=0,peak=0;
 const read=createCatalogLoader(async key=>{calls++;running++;peak=Math.max(peak,running);await new Promise(r=>setTimeout(r,2));running--;return key;});
 const same=await Promise.all(Array.from({length:270},()=>read('computadoras')));
 assert.equal(calls,1);assert.equal(same.length,270);assert.ok(same.every(x=>x==='computadoras'));
 const mixed=await Promise.all(Array.from({length:270},(_,i)=>read('cat-'+i)));
 assert.equal(mixed.length,270);assert.equal(calls,271);assert.ok(peak<=8);
});
