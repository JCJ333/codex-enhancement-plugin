'use strict';
const fs = require('node:fs');
const readline = require('node:readline');
const MAX_REMOTE_ROLLOUT_BYTES = 16 * 1024 * 1024;

function createSession() {
  return {turns:new Map(), requests:new Map(), items:new Set(), activity:[], compactions:[], files:new Map(), model:null, active:null,
    parts:[], calls:new Map(), outputs:[], messageSeq:new Map(), pendingTools:new Set(), images:0, base:0, window:null};
}
// Keep numeric estimates only. Never forward tool bodies or encoded images to the panel.
function estimate(text) {
  if (typeof text !== 'string' || !text) return 0;
  const ascii = text.replace(/[^\x00-\x7f]/g,'').length;
  return Math.ceil(ascii / 4 + (text.length - ascii) * 0.8);
}
function recordItem(s, item, seq, replay=false) {
  if (!item) return;
  const call = ['function_call','custom_tool_call'].includes(item.type);
  const result = ['function_call_output','custom_tool_call_output'].includes(item.type);
  const generated = call || item.role==='assistant' || ['reasoning','web_search_call'].includes(item.type);
  if (!replay && generated && s.boundary==null) s.boundary=s.parts.length;
  if (!generated && !replay) s.boundary=null;
  function add(kind, text, tool) {
    const value=estimate(text);
    if (value) s.parts.push({kind,seq,value,tool});
    return value;
  }
  if (call) {
    const tool=String(item.name||'tool').slice(0,80);
    if (!replay) s.pendingTools.add(tool);
    if (item.call_id) s.calls.set(item.call_id,{tool,seq});
    add('call',item.arguments??item.input,tool);
  } else if (item.type==='web_search_call') {
    if (!replay) s.pendingTools.add('web_search');
  } else if (result) {
    const source=s.calls.get(item.call_id);
    const tool=source?.tool||'tool';
    seq=source?.seq??seq;
    const content=Array.isArray(item.output)?item.output:[item.output];
    let value=0;
    for (const part of content) {
      if (part?.type==='input_image') s.images++;
      else value+=add('result',typeof part==='string'?part:part?.text,tool);
    }
    if (!replay && value) s.outputs.push({tool,seq,value});
  } else if (item.type==='message' && Array.isArray(item.content)) {
    for (const part of item.content) {
      if (part?.type==='input_image') {s.images++;continue;}
      const text=part?.text;
      if (!text) continue;
      let kind='system';
      if (item.role==='assistant') kind='answer';
      if (item.role==='user') {
        if (/^\s*# AGENTS\.md instructions/i.test(text)) kind='rules';
        else if (/^\s*Another language model started/i.test(text)) kind='summary';
        else if (!/^\s*<(environment_context|permissions|app-context|collaboration_mode|skills_instructions|apps_instructions|plugins_instructions|external_codex_apps_open_page)/i.test(text)) kind='user';
      }
      add(kind,text);
    }
  } else if (item.type==='compaction') add('summary',item.summary);
}
function contextSnapshot(s) {
  const sample=s.sample;
  if (!sample || !Number.isFinite(sample.input) || sample.input<=0) return null;
  const groups=new Map();
  let sum=0;
  for (let i=0;i<sample.end;i++) {
    const part=s.parts[i];
    const key=JSON.stringify([part.kind,part.seq,part.tool]);
    const group=groups.get(key)||{...part,value:0};
    group.value+=part.value;
    groups.set(key,group);
    sum+=part.value;
  }
  if (!sum && !sample.images) return null;
  const parts=[...groups.values()];
  // Cumulative rounding keeps the sum equal to the reported input, even after scaling.
  if (sum>sample.input) {
    let raw=0,assigned=0;
    for (const part of parts) {
      raw+=part.value;
      part.value=Math.round(raw*sample.input/sum)-assigned;
      assigned+=part.value;
    }
  } else if (sum<sample.input) parts.push({kind:'unknown',value:sample.input-sum});
  const window=Number.isFinite(sample.window)&&sample.window>0?sample.window:null;
  return {parts:parts.filter(p=>p.value>0),images:sample.images,scaled:sum>sample.input,input:sample.input,
    window,remaining:window?Math.max(0,window-sample.input):null};
}
function turn(s,id) {
  if (!id) return null;
  if (!s.turns.has(id)) s.turns.set(id,{id,question:null,requests:0,output:null,ms:null,first:null,model:s.model,intervals:[],markers:[]});
  return s.turns.get(id);
}
function ms(d) { return Number.isFinite(d?.secs) ? d.secs*1000+(d.nanos||0)/1e6 : null; }
function usagePoint(s,row,p,usage,key,seq,time) {
  if (!usage || s.requests.has(key)) return;
  const entry={input:usage.input_tokens, output:usage.output_tokens, cached:usage.cached_input_tokens, seq, time, turn:row?.id, window:s.window, model:row?.model||s.model};
  entry.reasoning=usage.reasoning_output_tokens;
  entry.effort=row?.effort;
  entry.model=p.model||entry.model;
  if(s.pendingTools.size)entry.tools=[...s.pendingTools];
  s.pendingTools.clear();
  s.sample={input:entry.input,end:s.boundary??s.parts.length,images:s.images,window:entry.window||s.window};
  s.boundary=null;
  const compression=s.compactions.at(-1);
  if (compression && compression.after==null) compression.after=entry.input;
  s.lastPoint=entry;
  s.requests.set(key,entry);
  if(row){row.requests++;row.input=entry.input;row.consumed=(row.consumed||0)+(usage.total_tokens||0);}
}
function collect(s,e,sequence,userSequence) {
  const p=e.payload||{}, time=Date.parse(e.timestamp);
  if (e.type==='response_item') {
    if (userSequence!=null && p.id) s.messageSeq.set(p.id,userSequence);
    recordItem(s,p,userSequence??(p.role==='user'?null:sequence));
    return;
  }
  if(e.type==='turn_context'){
    if (p.model && s.model && p.model!==s.model && !s.startedWindow) s.window=null;
    s.model=p.model||s.model;
    s.active=p.turn_id||s.active;
    const r=turn(s,s.active);
    if(r){r.model=s.model;r.effort=p.effort;}
    s.startedWindow=null;
    return;
  }
  if(e.type==='session_meta'){
    s.window=p.context_window>0?p.context_window:null;
    s.base=estimate(p.base_instructions?.text??p.base_instructions);
    s.parts=s.parts.filter(part=>part.kind!=='base');
    if(s.base)s.parts.push({kind:'base',value:s.base});
    return;
  }
  if(p.type==='task_started'){
    s.active=p.turn_id;
    s.pendingTools.clear();
    s.boundary=null;
    s.startedWindow=p.model_context_window;
    if(s.startedWindow>0)s.window=s.startedWindow;
    const current=turn(s,s.active);
    if(current)current.start=time;
    return;
  }
  const row=turn(s,p.turn_id||s.active);
  if(e.type==='token_usage_record'){
    // Some releases emit a token_count mirror immediately before the canonical record.
    const legacy='legacy:'+p.thread_token_usage?.total_tokens;
    const mirror=s.requests.get(legacy);
    if(mirror){
      s.requests.delete(legacy);
      const old=s.turns.get(mirror.turn);
      if(old){old.requests--;old.consumed-=mirror.total||0;}
      if(s.lastPoint===mirror)s.boundary=s.sample?.end;
    }
    const key=p.response_id||'cumulative:'+p.thread_token_usage?.total_tokens;
    usagePoint(s,row,p,p.usage,key,row?.question??sequence,time);
    if(mirror?.tools && s.requests.has(key))s.requests.get(key).tools=mirror.tools;
    if(row&&Number.isFinite(p.turn_token_usage?.output_tokens))row.output=p.turn_token_usage.output_tokens;
    s.lastCanonical=p.thread_token_usage?.total_tokens;
    return;
  }
  if(p.type==='token_count'&&p.info){
    if(p.info.model_context_window>0)s.window=p.info.model_context_window;
    const n=p.info.total_token_usage?.total_tokens;
    if(n!=null && n===s.lastCanonical && s.lastPoint)s.lastPoint.window=s.window;
    if(Number.isFinite(n)&&s.lastCanonical!==n){
      const key='legacy:'+n;
      usagePoint(s,row,p,p.info.last_token_usage,key,row?.question??sequence,time);
      if(s.requests.has(key))s.requests.get(key).total=p.info.last_token_usage?.total_tokens||0;
    }
    return;
  }
  if(p.type==='task_complete'&&row){
    row.ms=p.duration_ms;
    row.first=p.time_to_first_token_ms;
    if(!Number.isFinite(row.start) && Number.isFinite(row.ms))row.start=time-row.ms;
    if(p.error)row.markers.push({kind:'error',time,message:String(p.error).slice(0,180)});
    return;
  }
  if(p.type==='turn_aborted'&&row){row.markers.push({kind:'aborted',time});return;}
  if(e.type==='compacted'){
    const replacement=Array.isArray(p.replacement_history)?p.replacement_history:null;
    s.compactions.push({time,seq:row?.question??sequence,before:s.lastPoint?.input,retained:replacement?.length});
    s.parts=s.base?[{kind:'base',value:s.base}]:[];
    s.images=0;
    s.boundary=null;
    s.sample=null;
    s.calls.clear();
    s.pendingTools.clear();
    for(const item of replacement||[])recordItem(s,item,s.messageSeq.get(item?.id),true);
    if(!replacement && typeof p.message==='string')s.parts.push({kind:'summary',value:estimate(p.message)});
    return;
  }
  if(p.type!=='item_completed'||!p.item)return;
  const it=p.item;
  if(it.id&&s.items.has(it.type+':'+it.id))return;
  if(it.id)s.items.add(it.type+':'+it.id);
  const phase={
    CommandExecution:['tool','命令执行'],WebSearch:['tool-search','联网搜索'],FileChange:['tool-file','文件修改'],
    ImageView:['tool-image','图片查看'],Extension:['tool-extension','扩展调用'],CollabAgentToolCall:['tool-agent','协作 Agent'],
    Reasoning:['reasoning','模型推理'],AgentMessage:['response','模型回复'],ContextCompaction:['compaction','上下文压缩']
  }[it.type];
  if(!phase)return;
  const a={kind:it.type,seq:row?.question??sequence,turn:row?.id,time,start:p.started_at_ms,end:p.completed_at_ms,ms:ms(it.duration)??it.durationMs??null};
  if(it.type==='CommandExecution'){
    a.name=String(it.parsed_cmd?.[0]?.cmd || (Array.isArray(it.command)?it.command.at(-1):it.command)||'').replace(/\s+/g,' ').slice(0,160);
    a.failed=Number.isInteger(it.exit_code)?it.exit_code!==0:/fail|error/i.test(it.status||'');
  }else if(it.type==='WebSearch')a.name=it.query||it.action?.query||phase[1];
  else if(it.type==='Reasoning')a.name=phase[1];
  else if(it.type==='AgentMessage')a.name=phase[1];
  else if(it.type==='ContextCompaction')a.name=phase[1];
  else a.name=it.kind||it.query||phase[1]||it.type;
  if(row && Number.isFinite(a.start) && Number.isFinite(a.end) && a.end>a.start){
    (row.intervals??=[]).push({start:a.start,end:a.end,name:a.name,kind:a.kind,phase:phase[0],phaseLabel:phase[1]});
  }
  if(phase[0]==='tool' || phase[0].startsWith('tool-')){
    const files=it.type==='FileChange'?Object.keys(it.changes||{}):it.type==='ImageView'?[it.path]:(it.parsed_cmd||[]).map(c=>c.path);
    for(const f of files.filter(f=>typeof f==='string'&&f)){const name=f.split(/[\\/]/).pop();const key=f;s.files.set(key,{name,changed:it.type==='FileChange'||s.files.get(key)?.changed===true,kind:it.type,count:(s.files.get(key)?.count||0)+1,seq:a.seq});}
    s.activity.push(a);
  }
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
  const totals=new Map();
  for (const out of s.outputs) totals.set(out.tool,(totals.get(out.tool)||0)+out.value);
  const toolsBySize=[...totals].map(([tool,value])=>({tool,value})).sort((a,b)=>b.value-a.value);
  return {model:s.model,turns:rows,points:[...s.requests.values()],compactions:s.compactions,activity:s.activity.slice(-250),files:[...s.files.values()].sort((a,b)=>b.count-a.count).slice(0,80),
    context:contextSnapshot(s), toolsBySize, largestOutputs:[...s.outputs].sort((a,b)=>b.value-a.value).slice(0,12),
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
function readRemoteRolloutUsage(threadId, encoded) {
  if (typeof encoded !== 'string' || encoded.length > Math.ceil(MAX_REMOTE_ROLLOUT_BYTES / 3) * 4) return null;
  const buffer = Buffer.from(encoded, 'base64');
  if (buffer.length > MAX_REMOTE_ROLLOUT_BYTES) return null;
  const lines = buffer.toString('utf8').split('\n');
  let meta;
  try { meta = JSON.parse(lines.shift()); } catch { return null; }
  if (meta?.type !== 'session_meta' || meta.payload?.id !== threadId) return null;
  const session = createSession();
  collect(session, meta);
  let total = null, lastRequest = null;
  const turnEvents = new Set(['task_started', 'task_complete', 'turn_aborted', 'token_count']);
  for (const line of lines) {
    if (!line || !/"type"\s*:\s*"(?:token_usage_record|event_msg|turn_context|compacted)"/.test(line.slice(0, 256))) continue;
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    const payload = event?.payload;
    if (!payload || (payload.thread_id && payload.thread_id !== threadId)) continue;
    if (event.type === 'token_usage_record') {
      total = payload.thread_token_usage || total;
      lastRequest = payload.usage || lastRequest;
    } else if (event.type === 'event_msg') {
      if (!turnEvents.has(payload.type)) continue;
      if (payload.type === 'token_count' && payload.info) {
        total = payload.info.total_token_usage || total;
        lastRequest = payload.info.last_token_usage || lastRequest;
      }
    } else if (!['turn_context', 'compacted'].includes(event.type)) continue;
    collect(session, event);
  }
  if (!total && !lastRequest && !session.requests.size) return null;
  return {
    total, lastRequest, contextWindow:session.window, model:session.model,
    points:[...session.requests.values()], turns:[...session.turns.values()],
    compactions:session.compactions, partial:!!meta.payload.history_base
  };
}
module.exports={createSession,collect,turn,snapshot,getLedger,unionMs,readRemoteRolloutUsage,MAX_REMOTE_ROLLOUT_BYTES};

