'use strict';
const fs = require('node:fs');
const readline = require('node:readline');

function createSession() {
  return {turns:new Map(), requests:new Map(), items:new Set(), activity:[], compactions:[], files:new Map(), model:null, active:null};
}
function turn(s,id) {
  if (!id) return null;
  if (!s.turns.has(id)) s.turns.set(id,{id,question:null,requests:0,output:null,ms:null,first:null,model:s.model});
  return s.turns.get(id);
}
function ms(d) { return Number.isFinite(d?.secs) ? d.secs*1000+(d.nanos||0)/1e6 : null; }
function usagePoint(s,row,p,usage,key,seq,time) {
  if (!usage || s.requests.has(key)) return;
  const entry={input:usage.input_tokens, output:usage.output_tokens, cached:usage.cached_input_tokens, seq, time, turn:row?.id, window:s.window, model:row?.model||s.model};
  s.requests.set(key,entry);
  if(row){row.requests++;row.input=entry.input;row.consumed=(row.consumed||0)+(usage.total_tokens||0);}
}
function collect(s,e,sequence) {
  const p=e.payload||{}, time=Date.parse(e.timestamp);
  if(e.type==='turn_context'){s.model=p.model||s.model;s.active=p.turn_id||s.active;const r=turn(s,s.active);if(r)r.model=s.model;return;}
  if(e.type==='session_meta'){s.window=p.context_window||s.window;return;}
  if(p.type==='task_started'){s.active=p.turn_id;s.window=p.model_context_window||s.window;turn(s,s.active);return;}
  const row=turn(s,p.turn_id||s.active);
  if(e.type==='token_usage_record'){
    // Some releases emit a token_count mirror immediately before the canonical record.
    const legacy='legacy:'+p.thread_token_usage?.total_tokens;
    if(s.requests.has(legacy)){const prev=s.requests.get(legacy);s.requests.delete(legacy);const old=s.turns.get(prev.turn);if(old){old.requests--;old.consumed-=prev.total||0;}}
    const key=p.response_id||'cumulative:'+p.thread_token_usage?.total_tokens;
    usagePoint(s,row,p,p.usage,key,row?.question??sequence,time);
    if(row&&Number.isFinite(p.turn_token_usage?.output_tokens))row.output=p.turn_token_usage.output_tokens;
    s.lastCanonical=p.thread_token_usage?.total_tokens;
    return;
  }
  if(p.type==='token_count'&&p.info){
    s.window=p.info.model_context_window||s.window;
    const n=p.info.total_token_usage?.total_tokens;
    if(Number.isFinite(n)&&s.lastCanonical!==n){
      const key='legacy:'+n;
      usagePoint(s,row,p,p.info.last_token_usage,key,row?.question??sequence,time);
      if(s.requests.has(key))s.requests.get(key).total=p.info.last_token_usage?.total_tokens||0;
    }
    return;
  }
  if(p.type==='task_complete'&&row){row.ms=p.duration_ms;row.first=p.time_to_first_token_ms;return;}
  if(e.type==='compacted'){s.compactions.push({time,seq:row?.question??sequence});return;}
  if(p.type!=='item_completed'||!p.item)return;
  const it=p.item;
  if(it.id&&s.items.has(it.type+':'+it.id))return;
  if(it.id)s.items.add(it.type+':'+it.id);
  if(!['CommandExecution','FileChange','ImageView','WebSearch','Extension','CollabAgentToolCall'].includes(it.type))return;
  const a={kind:it.type,seq:row?.question??sequence,turn:row?.id,time,start:p.started_at_ms,end:p.completed_at_ms,ms:ms(it.duration)??it.durationMs??null};
  if(it.type==='CommandExecution'){
    a.name=String(it.parsed_cmd?.[0]?.cmd || (Array.isArray(it.command)?it.command.at(-1):it.command)||'').replace(/\s+/g,' ').slice(0,160);
    a.failed=Number.isInteger(it.exit_code)?it.exit_code!==0:/fail|error/i.test(it.status||'');
  }else a.name=it.kind||it.query||it.type;
  const files=it.type==='FileChange'?Object.keys(it.changes||{}):it.type==='ImageView'?[it.path]:(it.parsed_cmd||[]).map(c=>c.path);
  for(const f of files.filter(f=>typeof f==='string'&&f)){const name=f.split(/[\\/]/).pop();const key=f;s.files.set(key,{name,changed:it.type==='FileChange'||s.files.get(key)?.changed===true,kind:it.type,count:(s.files.get(key)?.count||0)+1,seq:a.seq});}
  s.activity.push(a);
}
function unionMs(events) {
  const ranges=events.filter(e=>Number.isFinite(e.start)&&Number.isFinite(e.end)&&e.end>=e.start).map(e=>[e.start,e.end]).sort((a,b)=>a[0]-b[0]);
  if(!ranges.length)return null;
  let end=-Infinity,total=0;
  for(const [a,b] of ranges){total+=Math.max(0,b-Math.max(a,end));end=Math.max(end,b);}
  return total;
}
function snapshot(s) {
  const rows=[...s.turns.values()].filter(r=>r.requests||r.ms!=null||r.question!=null);
  const commands=s.activity.filter(a=>a.kind==='CommandExecution');
  return {model:s.model,turns:rows,points:[...s.requests.values()],compactions:s.compactions,activity:s.activity.slice(-250),files:[...s.files.values()].sort((a,b)=>b.count-a.count).slice(0,80),
    changedFiles:[...s.files.values()].filter(f=>f.changed).map(f=>f.name),
    failures:commands.filter(c=>c.failed).slice(-3).reverse(),slowest:commands.filter(c=>Number.isFinite(c.ms)).sort((a,b)=>b.ms-a.ms).slice(0,3),
    tools:{count:commands.length,failed:commands.filter(c=>c.failed).length,ms:unionMs(commands)}};
}
function dayKey(t) {const d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
// Only the historical tab schedules disk scans. Reuse unchanged files on later visits.
const historyCache=new Map();
let ledger=null,scanning=false,lastScan=0;
async function dailyUsage(row,cutoff) {
  const stat=await fs.promises.stat(row.rollout_path), before=historyCache.get(row.id);
  if(before?.size===stat.size&&before?.mtime===stat.mtimeMs)return before.days;
  if(!stat.size)return {};
  const days={},seen=new Set(),mirrorTotals=new Set(),legacy=new Map();
  let cumulative=null,owner=null;
  const stream=fs.createReadStream(row.rollout_path,{encoding:'utf8',end:stat.size-1});
  const reader=readline.createInterface({input:stream,crlfDelay:Infinity});
  try{for await(const line of reader){
    // Ignore messages and attachments before parsing their JSON.
    if(!/"type"\s*:\s*"(?:token_usage_record|event_msg|session_meta)"/.test(line.slice(0,150)))continue;
    if(!line.slice(0,300).includes('token_count')&&!line.slice(0,150).includes('token_usage_record')&&!line.slice(0,150).includes('session_meta'))continue;
    let e;try{e=JSON.parse(line);}catch{continue;}
    const p=e.payload||{};
    if(e.type==='session_meta'){owner=p.id||p.session_id;continue;}
    const t=Date.parse(e.timestamp), key=dayKey(t);
    if(e.type==='token_usage_record'){
      if(p.thread_id&&p.thread_id!==row.id)continue;
      const id=p.response_id||p.thread_token_usage?.total_tokens;
      if(Number.isFinite(p.thread_token_usage?.total_tokens))mirrorTotals.add(p.thread_token_usage.total_tokens);
      if(id==null||seen.has(id))continue;
      seen.add(id);
      if(t>=cutoff&&Number.isFinite(p.usage?.total_tokens))days[key]=(days[key]||0)+p.usage.total_tokens;
    }else if(p.type==='token_count'&&(!owner||owner===row.id)){
      const n=p.info?.total_token_usage?.total_tokens;
      if(!Number.isFinite(n)||n===cumulative)continue;
      const amount=p.info?.last_token_usage?.total_tokens;
      if(t>=cutoff&&Number.isFinite(amount))legacy.set(n,[key,amount]);
      cumulative=n;
    }
  }}finally{reader.close();stream.destroy();}
  for(const [n,[key,amount]] of legacy)if(!mirrorTotals.has(n))days[key]=(days[key]||0)+amount;
  historyCache.set(row.id,{size:stat.size,mtime:stat.mtimeMs,days});return days;
}
function getLedger(loadRows,cutoff) {
  const period=dayKey(cutoff);
  if(!scanning&&(Date.now()-lastScan>300000||ledger?.period!==period)){
    scanning=true;lastScan=Date.now();
    let rows;
    try{rows=loadRows();}catch{scanning=false;if(!ledger?.done||ledger.period!==period)ledger={period,error:true,done:false};return ledger;}
    (async()=>{
      const next={period,days:{},projects:{},read:0,skipped:0,total:rows.length,done:false};
      if(!ledger?.done||ledger.period!==period)ledger=next;
      for(const row of rows){
        try{const days=await dailyUsage(row,cutoff);
          for(const [key,n] of Object.entries(days)){if(key<dayKey(cutoff))continue;next.days[key]=(next.days[key]||0)+n;next.projects[row.project]=(next.projects[row.project]||0)+n;}
          next.read++;
        }catch{next.skipped++;}
      }
      next.done=true;next.updatedAt=Date.now();ledger=next;
    })().catch(()=>{if(!ledger?.done)ledger={period,error:true,done:false};}).finally(()=>{scanning=false;});
  }
  return ledger;
}
module.exports={createSession,collect,turn,snapshot,getLedger,unionMs};

