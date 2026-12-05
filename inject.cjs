'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid local port');
const { DatabaseSync } = require('node:sqlite');
const os = require('node:os');
const dashboard = require(path.join(__dirname,'dashboard-data.cjs'));

const activeHistoryByTarget=new Map();
const conversationHistoryCache=new Map();
const USER_THREAD_FILTER="agent_role IS NULL AND (thread_source = 'user' OR (thread_source IS NULL AND COALESCE(source,'') NOT LIKE '%\"subagent\"%'))";
function collectThreadMetrics(metrics, entry) {
  const payload = entry.payload;
  if (!payload) return;
  if (entry.type === 'token_usage_record') {
    if (payload.thread_token_usage) metrics.total = payload.thread_token_usage;
    if (payload.usage) metrics.lastRequest = payload.usage;
    metrics.turn = {id: payload.turn_id, output: payload.turn_token_usage?.output_tokens};
    return;
  }
  if (entry.type !== 'event_msg') return;
  if (payload.type === 'token_count' && payload.info) {
    const info = payload.info;
    if (info.total_token_usage) metrics.total = info.total_token_usage;
    if (info.last_token_usage) metrics.lastRequest = info.last_token_usage;
    if (info.model_context_window > 0) metrics.contextWindow = info.model_context_window;
  }
  if (payload.type === 'task_started') {
    metrics.started = {id: payload.turn_id, output: metrics.total?.output_tokens ?? null};
  }
  if (payload.type === 'task_complete') {
    let output = null;
    if (payload.turn_id && metrics.turn?.id === payload.turn_id) output = metrics.turn.output;
    else if (payload.turn_id && metrics.started?.id === payload.turn_id && Number.isFinite(metrics.started.output) && Number.isFinite(metrics.total?.output_tokens)) {
      output = metrics.total.output_tokens - metrics.started.output;
    }
    metrics.previous = {output: Number.isFinite(output) && output >= 0 ? output : null,
      durationMs: payload.duration_ms > 0 ? payload.duration_ms : null};
  }
}
function messageText(entry,role){
  const p=entry?.payload;if(entry?.type!=='response_item'||p?.type!=='message'||p.role!==role)return '';
  const types=role==='user'?new Set(['input_text','text']):new Set(['output_text','text']);
  const text=(p.content||[]).filter(c=>types.has(c.type)).map(c=>c.text||'').join('\n').trim();
  if(role==='user'&&/^(<environment_context>|<external_codex_apps_open_page>|<permissions instructions>|<collaboration_mode>|<apps_instructions>|<plugins_instructions>|<skills_instructions>|<app-context>|# AGENTS\.md instructions|Another language model started)/i.test(text))return '';
  return text;
}
function readConversationHistory(file,task){
  let stat;try{stat=fs.statSync(file);}catch{return [];}
  let cached=conversationHistoryCache.get(file),start;
  if(!cached||stat.size<cached.size){start=0;cached={size:start,remainder:'',items:[],metrics:{},active:null,count:0,lastUsed:Date.now()};}
  else start=cached.size;
  if(stat.size>start){
    let fd;try{fd=fs.openSync(file,'r');const length=stat.size-start,buffer=Buffer.alloc(length);fs.readSync(fd,buffer,0,length,start);let chunk=buffer.toString('utf8');const lines=(cached.remainder+chunk).split('\n');cached.remainder=lines.pop()||'';
      for(const line of lines){let entry;try{entry=JSON.parse(line);}catch{continue;}
        collectThreadMetrics(cached.metrics,entry);
        cached.dashboard ||= dashboard.createSession();
        dashboard.collect(cached.dashboard,entry,cached.active?.sequence ?? null);
        const payload = entry.payload;
        if (entry.type === 'event_msg' && ['task_started', 'task_complete'].includes(payload?.type)) {
          cached.pendingUser = null;
          cached.nativeTurnId = payload.type === 'task_started' ? payload.turn_id : null;
        }
        if (entry.type === 'turn_context' && payload?.turn_id) cached.nativeTurnId = payload.turn_id;
        if (entry.type === 'event_msg' && payload?.type === 'item_completed' && payload.item?.type === 'UserMessage') {
          const pending = cached.pendingUser;
          cached.pendingUser = null;
          const content = Array.isArray(payload.item.content) ? payload.item.content : [];
          const nativeText = content.filter(part => part?.type === 'text').map(part => part.text).join('\n').trim();
          if (pending && payload.item.id && payload.turn_id && (!pending.turn.nativeTurnId || pending.turn.nativeTurnId === payload.turn_id)
              && nativeText && pending.user.includes(nativeText)) {
            pending.turn.nativeMessageId = payload.item.id;
            pending.turn.nativeTurnId = payload.turn_id;
          }
        }
        if (entry.type === 'response_item' && payload?.type === 'message' && payload.role === 'user') {
          cached.pendingUser = null;
          const user = messageText(entry, 'user');
          if (!user) continue;
          if (cached.dashboard.active) dashboard.turn(cached.dashboard,cached.dashboard.active).question = cached.count;
          const turn = {id:payload.id || entry.timestamp+'-'+cached.count, user:user.slice(0,50000), assistant:'', task,
            time:Date.parse(entry.timestamp) || Date.now(), sequence:cached.count++,
            nativeTurnId:payload.internal_chat_message_metadata_passthrough?.turn_id || cached.nativeTurnId};
          cached.items.push(turn);
          cached.active = turn;
          cached.pendingUser = {turn,user};
          continue;
        }
        const assistant=messageText(entry,'assistant');if(assistant&&cached.active){cached.active.assistant=(cached.active.assistant?cached.active.assistant+'\n\n':'')+assistant;cached.active.assistant=cached.active.assistant.slice(0,100000);}
      }
      cached.size=stat.size;cached.lastUsed=Date.now();
    }catch{}finally{if(fd!==undefined)fs.closeSync(fd);}
  }
  cached.lastUsed=Date.now();conversationHistoryCache.set(file,cached);return cached.items;
}
function inputHistorySnapshot(db,threadId,resolveProject,projectless){
  if(!threadId)return {};
  const active=db.prepare(`SELECT id,cwd,project_id FROM threads WHERE id = ? AND archived = 0 AND ${USER_THREAD_FILTER} LIMIT 1`).get(threadId);if(!active)return {};
  const activeProject=resolveProject(active),row=db.prepare(`SELECT id,name,title,cwd,project_id,rollout_path,COALESCE(updated_at_ms,updated_at * 1000) AS time FROM threads WHERE id = ? AND archived = 0 AND ${USER_THREAD_FILTER} AND rollout_path IS NOT NULL LIMIT 1`).get(threadId);if(!row?.rollout_path)return {};
  const turns=readConversationHistory(row.rollout_path,row.name||row.title||'未命名会话').filter(turn=>turn&&typeof turn.user==='string'&&turn.user.trim());
  const items=turns.map((turn,index)=>({id:threadId+':turn:'+index,title:'第 '+(index+1)+' 条提问',project:activeProject?.name||'未分类',
    nativeMessageId:turn.nativeMessageId,nativeTurnId:turn.nativeTurnId,
    current:false,time:turn.time,user:turn.user||'',assistant:turn.assistant||'',text:'你：\n'+(turn.user||'')+(turn.assistant?'\n\nCodex：\n'+turn.assistant:'')}));
  if(conversationHistoryCache.size>100){const retained=[...conversationHistoryCache].sort((a,b)=>(b[1].lastUsed||0)-(a[1].lastUsed||0)).slice(0,100);conversationHistoryCache.clear();for(const [file,value]of retained)conversationHistoryCache.set(file,value);}
  const m = conversationHistoryCache.get(row.rollout_path)?.metrics;
  const session=conversationHistoryCache.get(row.rollout_path)?.dashboard;
  const board=session?dashboard.snapshot(session):null;
  if(board){
    try {board.agents=db.prepare('SELECT t.agent_nickname AS name,t.agent_role AS role,e.status,t.created_at AS started,t.updated_at AS updated FROM thread_spawn_edges e JOIN threads t ON t.id=e.child_thread_id WHERE e.parent_thread_id=? ORDER BY t.created_at').all(threadId);} catch {board.agents=[];}
  }
  return {inputHistory:items, metrics:m ? {total:m.total, lastRequest:m.lastRequest, contextWindow:m.contextWindow, previous:m.previous,board} : null};
}
function timeSnapshot(historyThreadId) {
  const file = path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'state_5.sqlite');
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    const state=JSON.parse(fs.readFileSync(path.join(path.dirname(file), '.codex-global-state.json'), 'utf8'));
    const projects=state['local-projects']||{},assignments=state['thread-project-assignments']||{};
    const projectless=new Set(state['projectless-thread-ids']||[]);
    function resolveProject(row){
      if(projectless.has(row.id))return null;
      const assigned=assignments[row.id]?.projectId||row.project_id;
      if(assigned)return projects[assigned]||null;
      return Object.values(projects).find(p=>p.rootPaths?.some(root=>root.toLowerCase()===(row.cwd||'').toLowerCase()))||null;
    }
    const rows=db.prepare('SELECT id,name,title,cwd,project_id,COALESCE(updated_at_ms,updated_at*1000) AS time,COALESCE(created_at_ms,created_at*1000) AS created,COALESCE(recency_at_ms,recency_at*1000,created_at_ms,created_at*1000) AS used FROM threads WHERE archived=0 AND '+USER_THREAD_FILTER+' ORDER BY used DESC').all();
    const recent=rows.map(row=>{const project=resolveProject(row);return {id:row.id,title:row.name||row.title||'未命名会话',project:project?.name||'未分类',projectId:project?.id||null,time:Number(row.time),createdAt:Number(row.created),lastUsed:Number(row.used)};});
    const catalog=Object.entries(projects).filter(([,p])=>p&&typeof p.name==='string').map(([id,p])=>({id:p.id||id,name:p.name}));
    const seen=new Set(),recentProjects=[];
    for(const item of recent){if(!item.projectId||seen.has(item.projectId))continue;seen.add(item.projectId);recentProjects.push({id:item.projectId,name:item.project,time:item.lastUsed,threadId:item.id});if(recentProjects.length===5)break;}
    const history=inputHistorySnapshot(db,historyThreadId,resolveProject,projectless);
    {
      history.metrics ||= {};
      const cutoff=new Date();cutoff.setHours(0,0,0,0);cutoff.setDate(cutoff.getDate()-29);
      const files=()=>db.prepare('SELECT id,cwd,project_id,rollout_path FROM threads WHERE updated_at>=? AND rollout_path IS NOT NULL AND '+USER_THREAD_FILTER+' ORDER BY updated_at DESC').all(Math.floor(+cutoff/1000));
      history.metrics.ledger=dashboard.getLedger(()=>files().map(row=>({...row,project:resolveProject(row)?.name||row.cwd?.split(/[\\\\/]/).pop()||'未分类'})),+cutoff);
    }
    return {ready:true,projects:catalog,times:Object.fromEntries(rows.map(row=>['local:'+row.id,Number(row.time)])),recent,recentProjects,...history};
  }catch{return {ready:false,projects:[],times:{},recent:[],recentProjects:[],inputHistory:[]};}finally{db?.close();}
}
const logPath = path.join(__dirname, 'probe.log');
const log = message => fs.appendFileSync(logPath, `${new Date().toISOString()} ${message}\n`);
let stopping = false;
process.on('SIGINT', () => { stopping = true; });
async function evaluate(url,targetId) {
  const source = fs.readFileSync(path.join(__dirname, 'sidebar-toggle.js'), 'utf8').replace('/* embedded dashboard */ null',()=>fs.readFileSync(path.join(__dirname,'dashboard-ui.js'),'utf8').trim()).replace('/* dashboard styles */',()=>fs.readFileSync(path.join(__dirname,'dashboard.css'),'utf8'));
  const historyThreadId = activeHistoryByTarget.get(targetId) || null;
  const snapshot = timeSnapshot(historyThreadId);
  const times = JSON.stringify(snapshot.times);
  const recent = JSON.stringify(snapshot.recent);
  const recentRevision = crypto.createHash('sha1').update(times).update(recent).digest('hex');
  const recentProjects = JSON.stringify(snapshot.recentProjects);
  const inputHistory = JSON.stringify(snapshot.inputHistory||[]);
  const address = new URL(url);
  if (address.protocol !== 'ws:' || address.hostname !== '127.0.0.1' || address.port !== String(port)) throw new Error('Non-local debugger rejected');
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const timer = setTimeout(() => { ws.close(); reject(new Error('CDP timeout')); }, 5000);
    const done = (error, value) => { clearTimeout(timer); ws.close(); error ? reject(error) : resolve(value); };
    ws.addEventListener('open', () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(() => { if (!document.body || !window.electronBridge) return 'not-ready'; window.__diyThreadMetrics=${JSON.stringify(snapshot.metrics || null)};window.__diySidebarSnapshotReady=${JSON.stringify(snapshot.ready)};window.__diySidebarProjects=${JSON.stringify(snapshot.projects)}; if(window.__diySidebarRecentRevision!==${JSON.stringify(recentRevision)}){window.__diySidebarTimes=${times};window.__diySidebarRecent=${recent};window.__diySidebarRecentRevision=${JSON.stringify(recentRevision)};} window.__diySidebarRecentProjects=${recentProjects}; window.__diyInputHistoryThreadId=${JSON.stringify(historyThreadId)}; window.__diyInputHistory=${inputHistory}; ${source}\n window.__sidebarToggleProbe?.refreshUI?.(); window.__sidebarToggleProbe?.apply?.(); const activeThreadId=window.__sidebarToggleProbe?.getActiveThreadId?.()||document.querySelector('[data-app-action-sidebar-thread-active="true"]')?.getAttribute('data-app-action-sidebar-thread-id')?.replace(/^local:/,'')||decodeURIComponent(location.pathname.match(/^\\/local\\/([^/?#]+)/)?.[1]||'');return {activeThreadId,status:window.__sidebarToggleProbe?.disposed ? 'disposed' : 'loaded'}; })()`, returnByValue: true } })));
    ws.addEventListener('error', () => done(new Error('CDP connection failed')));
    ws.addEventListener('message', event => {
      const result = JSON.parse(event.data);
      if (result.id !== 1) return;
      if (result.error || result.result?.exceptionDetails) return done(new Error('Script evaluation failed'));
      const value=result.result?.result?.value;if(value&&typeof value==='object'){activeHistoryByTarget.set(targetId,typeof value.activeThreadId==='string'&&value.activeThreadId?value.activeThreadId:null);done(null,value.status);}else done(null,value);
    });
  });
}
(async () => {
  log('Watcher started');
  let misses = 0;
  const seen = new Set();
  while (!stopping && misses < 30) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000) });
      if (!response.ok) throw new Error('Debugger unavailable');
      const targets = await response.json();
      misses = 0;
      for (const target of targets) {
        if (target.type !== 'page' || !target.url?.startsWith('app://-/') || !target.webSocketDebuggerUrl) continue;
        if (/quick-chat|prewarm|avatar-overlay/i.test(target.url)) continue;
        const result = await evaluate(target.webSocketDebuggerUrl,target.id);
        if (result === 'loaded' && !seen.has(target.id)) { seen.add(target.id); log('Probe loaded into app page'); }
      }
    } catch { misses++; }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  log('Watcher stopped');
})().catch(() => { log('Watcher failed'); process.exitCode = 1; });



