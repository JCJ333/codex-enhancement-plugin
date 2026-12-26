'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid local port');
const { DatabaseSync } = require('node:sqlite');
const os = require('node:os');
const dashboard = require(path.join(__dirname,'dashboard-data.cjs'));
const pricing = require('./pricing.cjs').createPricing(__dirname);
const packageVersion = require(path.join(__dirname,'package.json')).version;
const {execFile} = require('node:child_process');
const openingPath = path.join(__dirname, 'opening.json');
const videoDir = path.join(__dirname, 'videos');
const launcher = path.join(__dirname, 'CodexEnhancementPlugin.exe');
const openingDefaults = {
  enabled:true, video:'baili-awake.mp4', policy:'ready', volume:0, coldOnly:true, clickSkip:true
};
function normalizeOpening(input) {
  const result = {...openingDefaults};
  for (const key of ['enabled','coldOnly','clickSkip']) {
    if (typeof input?.[key] === 'boolean') result[key] = input[key];
  }
  if (typeof input?.video === 'string' && path.basename(input.video) === input.video) result.video = input.video;
  if (input?.policy === 'finish') result.policy = 'finish';
  if (Number.isFinite(input?.volume)) result.volume = Math.min(100, Math.max(0,Math.round(input.volume)));
  return result;
}
function listVideos() {
  try {
    return fs.readdirSync(videoDir, {withFileTypes:true})
      .filter(entry => entry.isFile() && /\.(mp4|wmv)$/i.test(entry.name))
      .map(entry => entry.name).sort((a,b) => a.toUpperCase() < b.toUpperCase() ? -1 : 1);
  } catch { return []; }
}
let openingStatus = '';
let playerBusy = false;
let opening = {...openingDefaults};
try {
  const stored = JSON.parse(fs.readFileSync(openingPath,'utf8'));
  opening = normalizeOpening(stored);
  if (!stored.video || Object.hasOwn(stored,'greeting')) saveOpening(opening);
} catch {}
function openingInfo() {
  const files = listVideos();
  const fallback = files.includes(openingDefaults.video) ? openingDefaults.video : files[0] || '';
  const selected = files.includes(opening.video) ? opening.video : fallback;
  return {settings:{...opening,video:selected}, defaults:{...openingDefaults,video:fallback}, files, status:openingStatus};
}
function saveOpening(next) {
  const temp = openingPath + '.' + process.pid + '.tmp';
  try {
    fs.writeFileSync(temp,JSON.stringify(next),'utf8');
    fs.renameSync(temp,openingPath);
    opening = next;
    openingStatus = '';
    return true;
  } catch {
    openingStatus = 'error';
    return false;
  } finally {
    try { fs.unlinkSync(temp); } catch {}
  }
}
function handleOpening(request) {
  if (!request || !['save','preview','reset'].includes(request.action)) return;
  const next = request.action === 'reset' ? openingDefaults : normalizeOpening(request.settings);
  if (!saveOpening(next) || playerBusy || request.action !== 'preview') return;
  playerBusy = true;
  openingStatus = 'playing';
  execFile(launcher, ['--preview'], {cwd:__dirname, windowsHide:false}, err => {
    playerBusy = false;
    openingStatus = err ? 'error' : '';
  });
}

let openingPipe = process.env.CODEX_PLUGIN_OPENING_PIPE;
delete process.env.CODEX_PLUGIN_OPENING_PIPE;
function notifyReady() {
  if (!/^CodexOpening-[a-f0-9]{32}$/.test(openingPipe)) return;
  const pipe = openingPipe;
  openingPipe = null;
  const socket = require('node:net').connect('\\\\.\\pipe\\' + pipe);
  socket.on('error', () => {});
  socket.once('connect', () => socket.end());
  socket.setTimeout(1000, () => socket.destroy());
}

const activeHistoryByTarget=new Map();
const remoteUsageByTarget=new Map();
const conversationHistoryCache=new Map();
const conversationAncestorPathCache=new Map();
const snapshotCacheByThread=new Map();
const SNAPSHOT_CACHE_MS=3500;
const USER_THREAD_FILTER="agent_role IS NULL AND (thread_source = 'user' OR (thread_source IS NULL AND COALESCE(source,'') NOT LIKE '%\"subagent\"%'))";
const HISTORY_CHECKPOINT_BYTES=4096;
function conversationCacheNeedsReset(fd,stat,cached) {
  if(!cached || stat.size<cached.size)return true;
  if(stat.size===cached.size && Number.isFinite(cached.mtimeMs) && stat.mtimeMs!==cached.mtimeMs)return true;
  if(!Number.isSafeInteger(cached.checkpointOffset)||typeof cached.checkpointHash!=='string')return false;
  const length=Math.min(HISTORY_CHECKPOINT_BYTES,Math.max(0,cached.size-cached.checkpointOffset));
  if(!length)return false;
  const buffer=Buffer.alloc(length);
  fs.readSync(fd,buffer,0,length,cached.checkpointOffset);
  return crypto.createHash('sha1').update(buffer).digest('hex')!==cached.checkpointHash;
}
function updateConversationCheckpoint(fd,stat,cached) {
  const offset=Math.max(0,stat.size-HISTORY_CHECKPOINT_BYTES);
  const length=Math.min(HISTORY_CHECKPOINT_BYTES,Math.max(0,stat.size-offset));
  const buffer=Buffer.alloc(length);
  if(length)fs.readSync(fd,buffer,0,length,offset);
  cached.checkpointOffset=offset;
  cached.checkpointHash=crypto.createHash('sha1').update(buffer).digest('hex');
}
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
function findRolloutBySuffix(directory,threadId) {
  if(!directory||!threadId)return null;
  try {
    for(const entry of fs.readdirSync(directory,{withFileTypes:true})) {
      if(entry.isFile() && (entry.name.endsWith('_'+threadId+'.jsonl') || entry.name.endsWith('-'+threadId+'.jsonl')))
        return path.join(directory,entry.name);
    }
  } catch {}
  return null;
}
function findAncestorRollout(db,threadId,hintFile) {
  if(!threadId)return null;
  if(conversationAncestorPathCache.has(threadId))return conversationAncestorPathCache.get(threadId);
  try {
    const row=db?.prepare('SELECT rollout_path FROM threads WHERE id = ?').get(threadId);
    if(row?.rollout_path) { conversationAncestorPathCache.set(threadId,row.rollout_path); return row.rollout_path; }
  } catch {}
  const hintDirectory=hintFile?path.dirname(hintFile):null;
  let found=findRolloutBySuffix(hintDirectory,threadId);
  if(!found && hintDirectory) {
    const sessionsRoot=path.resolve(hintDirectory,'..','..','..');
    const pending=[[sessionsRoot,0]];
    let visited=0;
    while(pending.length && visited<10000 && !found) {
      const [directory,depth]=pending.shift();
      let entries=[];try{entries=fs.readdirSync(directory,{withFileTypes:true});}catch{continue;}
      visited+=entries.length;
      for(const entry of entries) {
        if(entry.isFile() && (entry.name.endsWith('_'+threadId+'.jsonl') || entry.name.endsWith('-'+threadId+'.jsonl'))){found=path.join(directory,entry.name);break;}
        if(entry.isDirectory() && depth<8)pending.push([path.join(directory,entry.name),depth+1]);
      }
    }
  }
  conversationAncestorPathCache.set(threadId,found||null);
  return found;
}
// A paginated fork stores only its own events. Replay the frozen prefix of
// each parent once, before processing this file's first session_meta.
function* inheritedHistory(db, base, seen, end = Infinity, hintFile = null) {
  if (!base?.thread_id || seen.has(base.thread_id)) return;
  // Ordinals are local to each physical rollout file. A child branch's
  // cutoff must not truncate the parent file at the same numeric ordinal.
  const limit = Number.isSafeInteger(base.end_ordinal_exclusive)
    ? base.end_ordinal_exclusive : end;
  if (!Number.isSafeInteger(limit) || limit <= 0) return;
  seen.add(base.thread_id);
  let fd;
  try {
    const rolloutPath=findAncestorRollout(db,base.thread_id,hintFile);
    if (!rolloutPath) return;
    fd = fs.openSync(rolloutPath, 'r');
    const size = fs.fstatSync(fd).size;
    const offset = base.end_byte_offset;
    const stop = Number.isSafeInteger(offset) && offset > 0 ? Math.min(offset, size) : size;
    const buffer = Buffer.alloc(Math.min(stop, 256 * 1024));
    const decoder = new (require('node:string_decoder').StringDecoder)('utf8');
    let position = 0, remainder = '', first = true;
    while (position < stop) {
      const bytes = fs.readSync(fd, buffer, 0, Math.min(buffer.length, stop - position), position);
      if (!bytes) break;
      position += bytes;
      const lines = (remainder + decoder.write(buffer.subarray(0, bytes))).split('\n');
      remainder = lines.pop();
      for (const line of lines) {
        let entry;
        try { entry = JSON.parse(line); } catch { continue; }
        if (first) {
          first = false;
          const namedForBase=path.basename(rolloutPath).endsWith('_'+base.thread_id+'.jsonl')
            || path.basename(rolloutPath).endsWith('-'+base.thread_id+'.jsonl');
          if (entry.type !== 'session_meta' || (entry.payload?.id !== base.thread_id && !namedForBase)) return;
          yield* inheritedHistory(db, entry.payload.history_base, seen, limit, rolloutPath);
        }
        if (!Number.isSafeInteger(entry.ordinal) || entry.ordinal >= limit) return;
        yield entry;
      }
    }
  } catch {
    // An unavailable ancestor must not hide the child's own messages.
    return;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
function* historyEntries(lines, db, cached, hintFile) {
  for (const line of lines) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (!cached.started) {
      cached.started = true;
      if (entry.type === 'session_meta' && entry.payload?.history_base) {
        yield* inheritedHistory(db, entry.payload.history_base, new Set([entry.payload.id]), Infinity, hintFile);
      }
    }
    yield entry;
  }
}
function readConversationHistory(file,task,db){
  let stat;try{stat=fs.statSync(file);}catch{return [];}
  let cached=conversationHistoryCache.get(file),start,reset=false;
  if(cached){try{const checkpointFd=fs.openSync(file,'r');reset=conversationCacheNeedsReset(checkpointFd,stat,cached);fs.closeSync(checkpointFd);}catch{reset=true;}}
  if(!cached||reset||stat.size<cached.size){start=0;cached={size:start,mtimeMs:stat.mtimeMs,remainder:'',items:[],metrics:{},active:null,count:0,lastUsed:Date.now(),messageIds:new Set()};}
  else if(!cached.messageIds)cached.messageIds=new Set(cached.items.map(item=>item.nativeMessageId).filter(Boolean));
  else start=cached.size;
  if(stat.size>start){
    let fd;try{fd=fs.openSync(file,'r');const length=stat.size-start,buffer=Buffer.alloc(length);fs.readSync(fd,buffer,0,length,start);let chunk=buffer.toString('utf8');const lines=(cached.remainder+chunk).split('\n');cached.remainder=lines.pop()||'';
      for (const entry of historyEntries(lines, db, cached, file)) {
        collectThreadMetrics(cached.metrics,entry);
        cached.dashboard ||= dashboard.createSession();
        const visibleUser=messageText(entry,'user');
        dashboard.collect(cached.dashboard,entry,cached.active?.sequence ?? null,visibleUser?cached.count:null);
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
          const user = visibleUser;
          if (!user) continue;
          if(payload.id&&cached.messageIds.has(payload.id))continue;
          if(payload.id)cached.messageIds.add(payload.id);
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
      cached.size=stat.size;cached.mtimeMs=stat.mtimeMs;cached.lastUsed=Date.now();
    }catch{}finally{if(fd!==undefined)fs.closeSync(fd);}
  }
  try{const checkpointFd=fs.openSync(file,'r');updateConversationCheckpoint(checkpointFd,stat,cached);fs.closeSync(checkpointFd);}catch{}
  cached.lastUsed=Date.now();
  cached.revision=String(cached.size)+':'+String(cached.mtimeMs);
  conversationHistoryCache.set(file,cached);return cached.items;
}
function configuredWindow() {
  try {
    const home=process.env.CODEX_HOME || path.join(os.homedir(),'.codex');
    const lines=fs.readFileSync(path.join(home,'config.toml'),'utf8').split(/\r?\n/);
    for(const line of lines){
      if(/^\s*\[/.test(line))break;
      const value=line.match(/^\s*model_context_window\s*=\s*([0-9_]+)\s*(?:#.*)?$/);
      if(value){
        const size=Number(value[1].replaceAll('_',''));
        if(Number.isSafeInteger(size)&&size>0)return size;
      }
    }
  } catch {}
  return null;
}
function inputHistorySnapshot(db,threadId,resolveProject,projectless){
  if(!threadId)return {};
  const active=db.prepare(`SELECT id,cwd,project_id FROM threads WHERE id = ? AND archived = 0 AND ${USER_THREAD_FILTER} LIMIT 1`).get(threadId);if(!active)return {};
  const activeProject=resolveProject(active),row=db.prepare(`SELECT id,name,title,cwd,project_id,rollout_path,COALESCE(updated_at_ms,updated_at * 1000) AS time FROM threads WHERE id = ? AND archived = 0 AND ${USER_THREAD_FILTER} AND rollout_path IS NOT NULL LIMIT 1`).get(threadId);if(!row?.rollout_path)return {};
  const cached=conversationHistoryCache.get(row.rollout_path);
  const turns=readConversationHistory(row.rollout_path,row.name||row.title||'未命名会话',db).filter(turn=>turn&&typeof turn.user==='string'&&turn.user.trim());
  const revision=cached?.revision||String(turns.length);
  let items=cached?.snapshotItems;
  if(cached?.snapshotRevision!==revision||!items){
    // Keep the complete reconstructed lineage. The rollout reader already
    // excludes internal prompts and preserves branch/edit prefixes.
    const start=0;
    items=turns.slice(start).map((turn,index)=>({id:threadId+':turn:'+ (start+index),title:'第 '+(start+index+1)+' 条提问',project:activeProject?.name||'未分类',
      nativeMessageId:turn.nativeMessageId,nativeTurnId:turn.nativeTurnId,
      current:false,time:turn.time,user:turn.user||'',assistant:turn.assistant||'',text:'你：\n'+(turn.user||'')+(turn.assistant?'\n\nCodex：\n'+turn.assistant:'')}));
    if(cached){cached.snapshotRevision=revision;cached.snapshotItems=items;}
  }
  if(conversationHistoryCache.size>100){const retained=[...conversationHistoryCache].sort((a,b)=>(b[1].lastUsed||0)-(a[1].lastUsed||0)).slice(0,100);conversationHistoryCache.clear();for(const [file,value]of retained)conversationHistoryCache.set(file,value);}
  const m = conversationHistoryCache.get(row.rollout_path)?.metrics;
  const session=conversationHistoryCache.get(row.rollout_path)?.dashboard;
  let board=cached?.dashboardSnapshot;
  if(session&&(!cached||cached.dashboardRevision!==revision)){
    board=dashboard.snapshot(session);
    if(cached){cached.dashboardRevision=revision;cached.dashboardSnapshot=board;}
  }
  if(board){
    try {board.agents=db.prepare('SELECT t.agent_nickname AS name,t.agent_role AS role,e.status,t.created_at AS started,t.updated_at AS updated FROM thread_spawn_edges e JOIN threads t ON t.id=e.child_thread_id WHERE e.parent_thread_id=? ORDER BY t.created_at').all(threadId);} catch {board.agents=[];}
  }
  return {inputHistory:items, metrics:m ? {total:m.total, lastRequest:m.lastRequest, contextWindow:session?.window||configuredWindow(), previous:m.previous,board} : null};
}
function timeSnapshot(historyThreadId) {
  const now=Date.now(),cached=snapshotCacheByThread.get(historyThreadId||'__none');
  if(cached&&now-cached.time<SNAPSHOT_CACHE_MS)return cached.value;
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
    const value={ready:true,projects:catalog,times:Object.fromEntries(rows.map(row=>['local:'+row.id,Number(row.time)])),recent,recentProjects,...history};
    snapshotCacheByThread.set(historyThreadId||'__none',{time:now,value});
    return value;
  }catch{return {ready:false,projects:[],times:{},recent:[],recentProjects:[],inputHistory:[]};}finally{db?.close();}
}
const logPath = path.join(__dirname, 'probe.log');
const log = message => fs.appendFileSync(logPath, `${new Date().toISOString()} ${message}\n`);
const updater = require('./updater.cjs').createUpdater({
  currentVersion: packageVersion,
  installDir: __dirname,
  log
});
let stopping = false;
let remoteDiagnosticLogKey = '';
process.on('SIGINT', () => { stopping = true; updater.stop(); });
process.on('SIGTERM', () => { stopping = true; updater.stop(); });
async function evaluate(url,targetId) {
  const rawSource = fs.readFileSync(path.join(__dirname, 'sidebar-toggle.js'), 'utf8');
  const build = crypto.createHash('sha256').update(rawSource).digest('hex');
  const source = rawSource.replace('/* embedded build */ \'\'',JSON.stringify(build))
    .replace(/\/\* remote rollout limit \*\/ \d+/, String(dashboard.MAX_REMOTE_ROLLOUT_BYTES))
    .replace('/* embedded dashboard */ null',()=>fs.readFileSync(path.join(__dirname,'dashboard-ui.js'),'utf8').trim()).replace('/* dashboard styles */',()=>fs.readFileSync(path.join(__dirname,'dashboard.css'),'utf8'));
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
    ws.addEventListener('open', () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(() => { if (!document.body || !window.electronBridge) return 'not-ready'; window.__diyPricing=JSON.parse(${JSON.stringify(JSON.stringify(pricing.snapshot()))});window.__diyOpeningInfo=${JSON.stringify(openingInfo())};window.__diyRefreshOpening?.(); window.__diyUpdateInfo=${JSON.stringify(updater.snapshot())};window.__sidebarToggleProbe?.refreshUpdateBadge?.(); window.__diyThreadMetrics=${JSON.stringify(snapshot.metrics || null)};window.__diyRemoteRolloutStats=${JSON.stringify(remoteUsageByTarget.get(targetId)||null)};window.__diySidebarSnapshotReady=${JSON.stringify(snapshot.ready)};window.__diySidebarProjects=${JSON.stringify(snapshot.projects)}; if(window.__diySidebarRecentRevision!==${JSON.stringify(recentRevision)}){window.__diySidebarTimes=${times};window.__diySidebarRecent=${recent};window.__diySidebarRecentRevision=${JSON.stringify(recentRevision)};} window.__diySidebarRecentProjects=${recentProjects}; window.__diyInputHistoryThreadId=${JSON.stringify(historyThreadId)}; window.__diyInputHistory=${inputHistory}; ${source}\n window.__sidebarToggleProbe?.refreshUI?.(); window.__sidebarToggleProbe?.apply?.(); window.__sidebarToggleProbe?.refreshUpdateBadge?.(); const activeThreadId=window.__sidebarToggleProbe?.getActiveThreadId?.()||document.querySelector('[data-app-action-sidebar-thread-active="true"]')?.getAttribute('data-app-action-sidebar-thread-id')?.replace(/^local:/,'')||decodeURIComponent(location.pathname.match(/^\\/local\\/([^/?#]+)/)?.[1]||'');const refreshPrices=window.__diyRefreshPrices===true;window.__diyRefreshPrices=false;const openingRequest=window.__diyOpeningRequest; window.__diyOpeningRequest=null; const updateRequest=window.__diyUpdateRequest; window.__diyUpdateRequest=null; const workspaceReady=document.visibilityState==='visible' && !!document.querySelector('main,[data-app-shell-header-toolbar],#app-shell-sidebar') && !!window.__sidebarToggleProbe?.version;const remoteRollout=window.__sidebarToggleProbe?.takeRemoteRollout?.();return {activeThreadId,workspaceReady,refreshPrices,openingRequest,updateRequest,remoteRollout,status:window.__sidebarToggleProbe?.disposed ? 'disposed' : 'loaded',remoteDiagnostics:window.__diyRemoteDiagnostics?.slice(-3)||[]}; })()`, returnByValue: true } })));
    ws.addEventListener('error', () => done(new Error('CDP connection failed')));
    ws.addEventListener('message', event => {
      const result = JSON.parse(event.data);
      if (result.id !== 1) return;
      if (result.error || result.result?.exceptionDetails) return done(new Error('Script evaluation failed'));
      const value = result.result?.result?.value;
      if (value && typeof value === 'object') {
        activeHistoryByTarget.set(targetId, typeof value.activeThreadId === 'string' && value.activeThreadId ? value.activeThreadId : null);
        if (value.workspaceReady && value.status === 'loaded') {
          notifyReady();
          pricing.start();
        }
        if (value.refreshPrices === true) void pricing.refresh();
        if (Array.isArray(value.remoteDiagnostics)) {
          const diagnosticKey=JSON.stringify(value.remoteDiagnostics);
          if (diagnosticKey!==remoteDiagnosticLogKey) {
            remoteDiagnosticLogKey=diagnosticKey;
            for (const entry of value.remoteDiagnostics) log('Remote '+JSON.stringify(entry));
          }
        }
        if (value.remoteRollout) {
          const {key,threadId,revision,encoded} = value.remoteRollout;
          if (typeof key==='string' && typeof threadId==='string' && typeof revision==='string') {
            const metrics = dashboard.readRemoteRolloutUsage(threadId,encoded);
            remoteUsageByTarget.set(targetId,{key,revision,metrics});
          }
        }
        handleOpening(value.openingRequest);
        if (value.updateRequest) void updater.handleRequest(value.updateRequest);
        done(null,value.status);
      } else done(null,value);
    });
  });
}
(async () => {
  log('Watcher started');
  updater.start();
  let misses = 0;
  let lastFailureLog = 0;
  let lastTargetLog = 0;
  const seen = new Set();
  while (!stopping) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000) });
      if (!response.ok) throw new Error('Debugger unavailable');
      const targets = await response.json();
      misses = 0;
      const appTargets = targets.filter(target => target.type === 'page' && target.url?.startsWith('app://-/') && target.webSocketDebuggerUrl && !/quick-chat|prewarm|avatar-overlay/i.test(target.url));
      if (!appTargets.length && Date.now() - lastTargetLog > 10000) {
        lastTargetLog = Date.now();
        log('Debugger connected but no Codex app page is ready; waiting for reload');
      }
      const activeTargets = new Set(appTargets.map(target=>target.id));
      for (const id of remoteUsageByTarget.keys()) if (!activeTargets.has(id)) remoteUsageByTarget.delete(id);
      for (const target of appTargets) {
        try {
        if (target.type !== 'page' || !target.url?.startsWith('app://-/') || !target.webSocketDebuggerUrl) continue;
        if (/quick-chat|prewarm|avatar-overlay/i.test(target.url)) continue;
        const result = await evaluate(target.webSocketDebuggerUrl,target.id);
        if (result === 'loaded' && !seen.has(target.id)) { seen.add(target.id); log('Probe loaded into app page'); }
        } catch (error) {
          if (Date.now() - lastFailureLog > 10000) {
            lastFailureLog = Date.now();
            log('App page evaluation failed; retrying: ' + String(error?.message || error).slice(0,180));
          }
        }
      }
    } catch (error) {
      misses++;
      if (Date.now() - lastFailureLog > 10000) {
        lastFailureLog = Date.now();
        log('Debugger unavailable; retry '+misses+' will continue: ' + String(error?.message || error).slice(0,180));
      }
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  log('Watcher stopped');
  updater.stop();
})().catch(() => { log('Watcher failed'); process.exitCode = 1; });
