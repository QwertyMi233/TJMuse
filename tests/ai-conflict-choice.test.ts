import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialData} from '../src/core/defaults';
import {commitAIReply,createTodosTool,proposeTodos,resolveAIConflict,undoAIReply} from '../src/core/ai-schedule';
import {regularTasksOn} from '../src/core/timetable';
import {tasksOn} from '../src/core/calendar';
import {restoreData} from '../src/core/storage';
import {requestAIWithActions} from '../src/services/ai';
import {upcomingReminders} from '../src/core/reminders';
import {homeAgenda} from '../src/core/home-layout';
import type {AppData,Task,Message} from '../src/core/types';
const day='2099-12-06',message:Message={id:'reply',role:'assistant',content:'已记录晚会。',date:day,createdAt:day+'T10:00:00Z'};
const base=():AppData=>structuredClone(initialData);
const old=(kind:'todo'|'course'='todo'):Task=>({id:'old',title:'原有安排',kind,date:day,time:'18:40',duration:30,description:'',location:'',color:'#B8BCE0',repeat:null,completedDates:[],subtasks:[]});
function save(data=base()){
 const p=proposeTodos(data,JSON.stringify({tasks:[{title:'晚会',date:day,time:'18:30'}]}),'create',()=> 'new');
 return commitAIReply(data,message,[],p.changes);
}
const choose=(data:AppData,choice:'new'|'existing'|'both')=>resolveAIConflict(data,'reply',data.messages[0]!.aiConflicts![0]!.id,choice);
const visible=(data:AppData,date=day)=>tasksOn(regularTasksOn(data,date),date).map(t=>t.id);
test('a title alone creates a todo with usable defaults; an event at 18:30 needs neither location nor description',()=>{
 const now=new Date(2099,11,6,17,20),p=proposeTodos(base(),JSON.stringify({tasks:[{title:'参加晚会'}]}),'create',()=> 'new',now);
 assert.equal(p.changes[0]!.after.date,day);assert.equal(p.changes[0]!.after.time,'17:20');assert.equal(p.changes[0]!.after.duration,30);assert.equal(p.changes[0]!.after.location,'');assert.equal(p.changes[0]!.after.description,'');
 const schema=createTodosTool.function.parameters.properties.tasks as {items:{required:string[]}};
 assert.deepEqual(schema.items.required,['title']);
 const saved=save();assert.equal(saved.tasks[0]!.time,'18:30');assert.equal(saved.tasks[0]!.location,'');
 const midnight=proposeTodos(base(),JSON.stringify({tasks:[{title:'夜读',date:day,time:'23:50'}]}),'create',()=> 'late',now);assert.equal(midnight.changes[0]!.after.duration,30);
});
test('conflicting todos are saved immediately; keeping either side or both only changes the chosen items',()=>{
 const data=base();data.tasks=[old()];const saved=save(data);
 assert.deepEqual(visible(saved),['new','old']);assert.equal(data.tasks.length,1);
 const newest=choose(saved,'new');assert.deepEqual(visible(newest),['new']);assert.deepEqual(newest.tasks.find(t=>t.id==='old')!.completedDates,[]);
 assert.deepEqual(undoAIReply(newest,'reply').tasks,data.tasks);
 assert.equal(upcomingReminders(newest,new Date(2099,11,6,17)).some(r=>r.id.includes(':old:')),false);
 assert.equal(homeAgenda(newest,day,new Date(2099,11,6,20)).overdue?.some(t=>t.id==='old'),false);
 const original=choose(saved,'existing');assert.deepEqual(original.tasks,data.tasks);assert.equal(original.messages[0]!.aiUndo,undefined);
 const both=choose(saved,'both');assert.deepEqual(both.tasks,saved.tasks);assert.equal(both.messages[0]!.aiConflicts![0]!.choice,'both');
 assert.deepEqual(choose(both,'new'),both);
});
test('keeping the new todo skips one recurring todo occurrence and preserves future occurrences and persistence',()=>{
 const data=base();data.tasks=[{...old(),repeat:{unit:'day',interval:1,weekdays:[],weekStartsOn:1}}];
 const saved=choose(save(data),'new');assert.deepEqual(visible(saved),['new']);assert.deepEqual(visible(saved,'2099-12-07'),['old']);
 assert.deepEqual(visible(restoreData(JSON.parse(JSON.stringify(saved)))),['new']);
 assert.deepEqual(undoAIReply(saved,'reply').tasks,data.tasks);
});
test('keeping the new todo disables only the conflicting course occurrence, including its cross-midnight continuation',()=>{
 const data=base();data.tasks=[{...old('course'),repeat:{unit:'day',interval:1,weekdays:[],weekStartsOn:1}}];
 const saved=choose(save(data),'new');assert.deepEqual(visible(saved),['new']);assert.deepEqual(visible(saved,'2099-12-07'),['old']);assert.deepEqual(undoAIReply(saved,'reply').courseExceptions,{});
 const cross=base();cross.tasks=[{...old('course'),date:'2099-12-05',time:'23:30',duration:120}];
 const plan=proposeTodos(cross,JSON.stringify({tasks:[{title:'接站',date:day,time:'00:20'}]}),'create',()=> 'new');
 const resolved=choose(commitAIReply(cross,message,[],plan.changes),'new');assert.deepEqual(visible(resolved),['new']);assert.deepEqual(visible(resolved,'2099-12-05'),[]);
});
test('a choice refreshes after intervening edits instead of deleting or hiding a changed task',()=>{
 const data=base();data.tasks=[old()];const saved=save(data),changed=structuredClone(saved);changed.tasks[0]!.title='刚刚修改的名称';
 const refreshed=choose(changed,'new');assert.deepEqual(visible(refreshed),['new','old']);assert.equal(refreshed.messages[0]!.aiConflicts![0]!.choice,undefined);assert.equal(refreshed.messages[0]!.aiConflicts![0]!.existing[0]!.title,'刚刚修改的名称');
 assert.deepEqual(visible(choose(refreshed,'new')),['new']);
 const readonly=structuredClone(saved);readonly.settings.aiWriteEnabled=false;assert.deepEqual(choose(readonly,'new').tasks,saved.tasks);
});
test('GPT and DeepSeek accept missing optional fields and stage overlapping todos for the same conflict UI',async()=>{
 const original=globalThis.fetch;
 try{
  for(const provider of ['openai','deepseek'] as const){
   const data=base();data.tasks=[old()];data.settings.provider=provider;let calls=0;
   globalThis.fetch=async(_url,init)=>{
    const request=JSON.parse(String(init!.body));assert.match(request.messages[0].content,/未提供地点和描述则用空字符串/);
    if(++calls===1)return new Response(JSON.stringify({choices:[{message:{tool_calls:[{id:'new-todo',type:'function',function:{name:'create_todos',arguments:JSON.stringify({tasks:[{title:'参加晚会',date:day,time:'18:30'}]})}}]}}]}));
    assert.equal(JSON.parse(request.messages.at(-1).content).status,'staged');
    return new Response(JSON.stringify({choices:[{message:{content:'已记录晚会，请选择要保留的安排。'},finish_reason:'stop'}]}));
   };
   const outcome=await requestAIWithActions(data,'local-fixture',[{role:'user',content:'我六点半参加晚会'}],undefined,undefined,true);
   const saved=commitAIReply(data,message,outcome.drafts,outcome.todoChanges,outcome.stateChanges);
   assert.equal(saved.tasks.length,2);assert.equal(saved.tasks[1]!.location,'');assert.equal(saved.messages[0]!.aiConflicts?.length,1);
  }
 }finally{globalThis.fetch=original;}
});
