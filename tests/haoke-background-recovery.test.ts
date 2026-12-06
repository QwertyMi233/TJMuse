import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import ts from 'typescript';
import * as api from '../src/core/haoke-api';
import {completeReservedLogin} from '../src/core/tongji-login';
import {NativeLoginError,withHaokeWebLoginFallback} from '../src/core/native-platform-login';
import {WebSessionError,type SessionJob} from '../src/services/web-session';
const reply=(value:unknown)=>new Response(JSON.stringify(value));
test('weekly expiry automatically opens a hidden official login, saves the refreshed session and reads homework without a manual button',async()=>{
 const active='tjmuse.haoke.credentials.v1',storage=new Map<string,string>([[active,JSON.stringify({token:'expired-0',ticket:'old-ticket',userId:'123'})]]),jobs:SessionJob[]=[];
 let week=0,nativeCalls=0,enabled=true;
 const transport:typeof fetch=async(url,init)=>{
  const path=new URL(String(url)).pathname,token=(init!.headers as Record<string,string>).Authorization;
  if(path.endsWith('/tokenLogin'))return reply({code:401,message:'登录已过期'});
  assert.equal(token,'Bearer web-token-'+week);
  if(path.endsWith('/queryCurrentUserInfo'))return reply({code:200,data:{token:'web-token-'+week,ticket:'ticket-'+week,userInfo:{userId:123}}});
  if(path.endsWith('/listMyClass'))return reply({code:200,data:{teachClassResponseList:[{classId:1,instanceId:1,instanceName:'线性代数'}]}});
  if(path.endsWith('/listTask'))return reply({code:200,data:{totalRowCount:1,rowList:[{taskId:week,taskName:'第'+week+'周作业',endTime:'2099-12-20 22:00:00'}]}});
  if(path.endsWith('/queryClassInfo'))return reply({code:200,data:{columnList:[]}});
  throw new Error('Unexpected endpoint: '+path);
 };
 const exports:any={},code=ts.transpileModule(fs.readFileSync('src/services/platform-auth.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{exports,Map,Promise,require:(name:string)=>{
  if(name==='react-native')return {Platform:{OS:'ios'}};
  if(name==='expo-secure-store')return {getItemAsync:async(k:string)=>storage.get(k)||null,setItemAsync:async(k:string,v:string)=>{storage.set(k,v);},deleteItemAsync:async(k:string)=>{storage.delete(k);}};
  if(name==='./haoke-credentials')return {haokeStudentLogin:{status:async()=>({enabled,state:'ready'}),succeeded:async()=>{},release:async()=>{}}};
  if(name==='./native-auto-login')return {haokeNativeLogin:async()=>{nativeCalls++;throw new NativeLoginError('invalid-result');}};
  if(name==='../core/native-platform-login')return {withHaokeWebLoginFallback};
  if(name==='../core/tongji-login')return {completeReservedLogin};
  if(name==='../core/haoke-api')return {...api,readHaokeCredentials:(t:string,_f:unknown,s:AbortSignal)=>api.readHaokeCredentials(t,transport,s),renewHaokeCredentials:(p:api.HaokeCredentials,_f:unknown,s:AbortSignal)=>api.renewHaokeCredentials(p,transport,s),verifyHaokeAccount:(t:string,id:string,_f:unknown,s:AbortSignal)=>api.verifyHaokeAccount(t,id,transport,s)};
  if(name==='./web-session')return {WebSessionError,runOfficialSession:async(job:SessionJob)=>{jobs.push(job);assert.equal(job.kind,'haoke-login');assert.equal(job.silent,true);assert.equal(job.config?.forceLogin,true);assert.equal(job.config?.expectedAccountId,'123');return {status:'ok',token:'web-token-'+week};}};
  return {};
 }});
 for(week=1;week<=5;week++){
  const pair:api.HaokeCredentials=await exports.getHaokeCredentials('123');
  const snapshot=await api.fetchHaokeSnapshot(pair.token,transport);
  assert.equal(snapshot.assignments[0]!.title,'第'+week+'周作业');assert.equal(JSON.parse(storage.get(active)!).token,pair.token);assert.equal(jobs.length,week);
 }
 assert.equal(nativeCalls,5);enabled=false;
 await assert.rejects(exports.getHaokeCredentials('123'),(e:unknown)=>e instanceof api.HaokeError&&e.code===401);assert.equal(jobs.length,5);
});
test('native login success avoids the webpage; unavailable exchanges fall back once and rejected credentials never retry',async()=>{
 for(const reason of ['network','invalid-result','expired','verification-required'] as const){let calls=0;assert.equal(await withHaokeWebLoginFallback(async()=>{throw new NativeLoginError(reason);},async actual=>{calls++;assert.equal(actual,reason);return 'web-session';}),'web-session');assert.equal(calls,1);}
 for(const reason of ['credentials-rejected','account-changed','cancelled'] as const){let called=false;await assert.rejects(withHaokeWebLoginFallback(async()=>{throw new NativeLoginError(reason);},async()=>{called=true;return ''; }));assert.equal(called,false);}
 let called=false;assert.equal(await withHaokeWebLoginFallback(async()=> 'native-session',async()=>{called=true;return ''; }),'native-session');assert.equal(called,false);
 const controller=new AbortController();await assert.rejects(withHaokeWebLoginFallback(async()=>{controller.abort();throw new NativeLoginError('network');},async()=>{called=true;return '';},controller.signal));assert.equal(called,false);
 let attempts=0;await assert.rejects(withHaokeWebLoginFallback(async()=>{throw new NativeLoginError('network');},async()=>{attempts++;throw new WebSessionError('login_or_web_timeout');}));assert.equal(attempts,1);
});
test('a login redirect and HTTP-200 expired status trigger authentication recovery instead of becoming a generic sync failure',async()=>{
 for(const response of [new Response('',{status:302,headers:{Location:'https://passport.aihaoke.net/auth/login'}}),reply({status:401,message:'session expired'})]){
  let recovered=0;const post=api.haokeClient('expired',async(_u,init)=>{assert.equal(init!.redirect,'manual');return response;});
  assert.equal(await api.withHaokeLoginRecovery(()=>post('/api/auth/queryCurrentUserInfo',{}),async()=>{recovered++;return {restored:true};}).then(v=>v.restored),true);assert.equal(recovered,1);
 }
});
