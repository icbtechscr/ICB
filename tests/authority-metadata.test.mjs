import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { createRequire } from "node:module";
const require=createRequire(import.meta.url);
function load(file,mocks={}) {
 const code=ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};vm.runInNewContext(code,{exports,require:name=>name in mocks?mocks[name]:require(name),Request,Response,Headers,URL,TextDecoder,Date,process:{env:{NEXT_PUBLIC_SITE_URL:'https://test.example'}}});return exports;
}
const prefix=fs.existsSync(new URL('../src/store/lib/roles.ts',import.meta.url))?'src/store/lib/':'src/lib/';
test('editable metadata cannot grant admin or alter warehouse or timekeeping authority',()=>{
 const r=load(prefix+'roles.ts',{'./image-url':{rewriteMediaUrl:v=>v}});
 const user={app_metadata:{role:'colaborador',branch_ids:['allowed'],clock_in_required:false},user_metadata:{role:'admin',branch_ids:['other'],branch_id:'other',clock_in_required:true}};
 assert.equal(r.getUserRole(user),'colaborador');
 assert.equal(r.isAdminLike(r.getUserRole(user)),false);
 assert.deepEqual(Array.from(r.getUserBranchIds(user)),['allowed']);
 assert.equal(r.getUserRole({user_metadata:{role:'dev'}}),'colaborador');
 assert.equal(r.getUserRole({}),'colaborador');
 assert.equal(r.getUserRole({app_metadata:{role:'invalid'}}),'colaborador');
 assert.equal(r.getUserRole({app_metadata:{role:'admin'},user_metadata:{role:'colaborador'}}),'admin');
 assert.equal(r.mustClockIn({app_metadata:{role:'admin'},user_metadata:{clock_in_required:true}}),false);
 assert.equal(r.mustClockIn({app_metadata:{role:'admin',clock_in_required:true}}),true);
});
test('self-edited vacation adjustment, rate and hire date cannot change entitlement',()=>{
 const v=load(prefix+'vacations.ts');
 const official={role:'colaborador',vacation_adjust:2,vacation_rate:1,hire_date:'2024-01-01',entry_time:'08:30',cedula:'QA'};
 const normal=v.getEmployeeHrProfile({app_metadata:official});
 const edited=v.getEmployeeHrProfile({app_metadata:official,user_metadata:{vacation_adjust:99,vacation_rate:10,hire_date:'1980-01-01',entry_time:'15:00',cedula:'OTHER'}});
 assert.equal(JSON.stringify(normal),JSON.stringify(edited));
 assert.equal(edited.vacationAdjust,2);
 assert.equal(v.getEmployeeHrProfile({user_metadata:{vacation_adjust:99}}).vacationAdjust,0);
});
