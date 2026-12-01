(function createDashboard({panel,language,jump,question}) {
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  const tr=(zh,en)=>language()==='en'?en:zh;
  const fmt=n=>Number.isFinite(n)?n.toLocaleString(language()==='en'?'en-US':'zh-CN'):'—';
  const short=n=>Number.isFinite(n)?Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(n):'—';
  const seconds=n=>Number.isFinite(n)?(n/1000).toFixed(n<10000?2:1)+' s':'—';
  function duration(n){if(!Number.isFinite(n)||n<60000)return seconds(n);const sec=Math.round(n/1000);return Math.floor(sec/60)+' min '+sec%60+' s';}
  let detailOpen=false;
  function button(label,action,cls){const b=el('button',cls,label);b.type='button';b.onclick=action;return b;}
  const pages=[['overview','概览','Overview'],['trend','趋势与轮次','Trends'],['timing','耗时','Timing'],['activity','执行摘要','Activity'],['history','历史用量','History']];
  const nav=el('nav','board-nav'),body=el('div','board-body'),original=el('div','board-legacy');
  for(const child of [...panel.children].slice(1))original.append(child);
  panel.append(nav,body);
  let tab='overview',scope='request',byTurn=false,delta=false,filter='all',metric={},history=[],thread='',sig='',lang='',expanded=false,selection=null,selectedDay=null;
  const details=el('details','board-tech');
  const detailTitle=el('summary');details.append(detailTitle,original);
  function drawNav(){nav.replaceChildren();for(const [id,zh,en] of pages){const b=button(tr(zh,en),()=>{tab=id;draw();},'board-tab');b.dataset.page=id;b.setAttribute('aria-pressed',String(id===tab));nav.append(b);}}
  const block=(title)=>{const s=el('section','board-card');s.append(el('h3','',title));return s;};
  const small=(s,t)=>s.append(el('small','board-note',t));
  const smallRow=(s,label,value)=>{const r=el('div','board-pair');r.append(el('span','',label),el('b','',value));s.append(r);};
  const strip=(s,opts)=>{const g=el('div','board-segment');for(const [label,current,go] of opts){const b=button(label,go);b.setAttribute('aria-pressed',String(current));g.append(b);}s.append(g);};
  function canJump(seq){return Number.isInteger(seq)&&!!history[seq];}
  function go(seq){if(canJump(seq)){panel.hidePopover();jump(history[seq]);}}
  function row(s,main,meta,seq) {
    const b=canJump(seq)?button('',()=>go(seq),'board-row'):el('div','board-row');
    if(canJump(seq))b.dataset.jump=String(seq);
    b.append(el('span','',main),el('small','',meta));s.append(b);return b;
  }
  function toolsCard(b) {
    const c=block(tr('上轮耗时','Last completed turn')),r=b.turns?.filter(t=>Number.isFinite(t.ms)).at(-1);
    smallRow(c,tr('首个 Token','First token'),seconds(r?.first));smallRow(c,tr('整轮耗时','Turn elapsed'),duration(r?.ms));
    smallRow(c,tr('整轮均速','Turn average'),Number.isFinite(r?.output)&&r.ms>0?(r.output*1000/r.ms).toFixed(1)+' tok/s':'—');
    smallRow(c,tr('输出','Output'),fmt(r?.output));return c;
  }
  const costDetails=el('details','board-tech');
  const costTitle=el('summary'),costBody=el('div');costDetails.append(costTitle,costBody);
  function costCard(b) {
    const model=b.model;
    if(!model){costDetails.hidden=true;return costDetails;}
    costDetails.hidden=false;costTitle.textContent=tr('API 参考费用','API cost estimate');
    if(costBody.contains(document.activeElement)&&costDetails.dataset.model===model)return costDetails;
    costDetails.dataset.model=model;costBody.replaceChildren();
    let rates={};try{rates=JSON.parse(localStorage.getItem('diy-dashboard-model-rates')||'{}')||{};}catch{}
    const rate=rates[model],points=(b.points||[]).filter(p=>p.model===model);
    if(Array.isArray(rate)&&rate.length===3){
      let dollars=0,count=0;
      for(const p of points){if(![p.input,p.cached,p.output].every(Number.isFinite)||p.input<p.cached)continue;
        dollars+=((p.input-p.cached)*rate[0]+p.cached*rate[1]+p.output*rate[2])/1e6;count++;}
      smallRow(costBody,model+' · '+count+tr(' 次请求',' requests'),count?'$'+dollars.toFixed(4):'—');
    }
    small(costBody,model+' · '+tr('按自填 API 单价估算，单位为美元 / 百万 Token','Estimate with your rates in USD per million tokens'));
    const form=el('form','board-rates'),fields=[];
    [tr('新增输入','Uncached input'),tr('缓存输入','Cached input'),tr('输出','Output')].forEach((name,i)=>{
      const label=el('label','',name),input=el('input');input.type='number';input.required=true;input.min='0';input.step='any';if(rate)input.value=rate[i];label.append(input);fields.push(input);form.append(label);
    });
    const apply=el('button','board-link',tr('应用单价','Apply rates'));apply.type='submit';form.append(apply);
    form.onsubmit=e=>{e.preventDefault();const values=fields.map(f=>f.valueAsNumber);if(!values.every(n=>Number.isFinite(n)&&n>=0))return;
      try{const all=JSON.parse(localStorage.getItem('diy-dashboard-model-rates')||'{}');all[model]=values;localStorage.setItem('diy-dashboard-model-rates',JSON.stringify(all));}catch{return;}
      document.activeElement?.blur();costCard(b);
    };costBody.append(form);return costDetails;
  }
  let completedTurns=new Map();
  function indexCompleted(board) {
    completedTurns=new Map((board?.turns||[]).filter(t=>Number.isFinite(t.ms)).map(t=>[t.id,{...t,inputs:0,cached:0,outputs:0,samples:0}]));
    for(const p of board?.points||[]){
      const t=completedTurns.get(p.turn);
      if(!t)continue;
      t.samples++;
      t.inputs+=p.input??NaN;t.cached+=p.cached??NaN;t.outputs+=p.output??NaN;
    }
  }
  function syncFooters(surface,id){
    if(!surface||!id||id!==thread)return;
    for(const final of surface.querySelectorAll('[data-local-conversation-final-assistant="true"]')){
      const key=final.closest('[data-content-search-turn-key]')?.getAttribute('data-content-search-turn-key');
      const t=completedTurns.get(key);let box=final.nextElementSibling;
      if(!box?.classList.contains('diy-turn-usage'))box=null;
      if(!t){box?.remove();continue;}
      if(!box){box=el('details','diy-turn-usage');box.append(el('summary'),el('div'));final.after(box);}
      box.dataset.turn=key;
      const input=t.samples?t.inputs:null,out=t.output??(t.samples?t.outputs:null);
      const hit=input>0&&Number.isFinite(t.cached)?(100*t.cached/input).toFixed(1)+'%':'—';
      const line=[tr('输入 ','In ')+short(input),tr('输出 ','Out ')+short(out),tr('缓存 ','Cache ')+hit,tr('耗时 ','Elapsed ')+duration(t.ms)].join(' · ');
      const detail=[t.model,tr('首个 Token ','First token ')+duration(t.first),tr('整轮均速 ','Turn average ')+(t.ms>0&&Number.isFinite(out)?(1000*out/t.ms).toFixed(1)+' tok/s':'—'),tr('请求 ','Requests ')+fmt(t.requests)].filter(Boolean).join(' · ');
      if(box.firstChild.textContent!==line)box.firstChild.textContent=line;
      if(box.lastChild.textContent!==detail)box.lastChild.textContent=detail;
    }
  }
  function timing(b){
    body.append(toolsCard(b));
    const c=block(tr('最近完成的轮次','Recent completed turns'));
    for(const t of [...completedTurns.values()].reverse().slice(0,8)){
      const title=history[t.question]&&question(history[t.question].user).text;
      row(c,title||t.model||'—',tr('首字 ','First token ')+duration(t.first)+' · '+tr('整轮 ','Elapsed ')+duration(t.ms),t.question);
    }
    if(!completedTurns.size)small(c,tr('等待第一个完成的轮次','Awaiting a completed turn'));
    body.append(c);
  }
  function overview(b) {
    const k=block(tr('当前上下文','Current context'));k.classList.add('board-kpi');
    const ctx=metric.lastRequest?.input_tokens, win=metric.contextWindow;
    const known=Number.isFinite(ctx)&&win>0;
    k.append(el('strong','board-big',known?short(ctx)+' · '+(ctx/win*100).toFixed(1)+'%':short(ctx)));
    smallRow(k,tr('剩余空间','Remaining'),known?fmt(Math.max(0,win-ctx))+' Token':'—');
    const track=el('div','board-track'),fill=el('i');fill.style.width=(win>0?Math.min(100,100*(ctx||0)/win):0)+'%';track.append(fill);k.append(track);small(k,fmt(ctx)+' / '+fmt(win)+' Token');smallRow(k,tr('会话累计','Session total'),short(metric.total?.total_tokens));if(b.model)small(k,b.model);
    const ring=block(tr('Token 构成','Token composition'));
    strip(ring,[[tr('最近请求','Request'),scope==='request',()=>{scope='request';draw();}],[tr('会话累计','Session'),scope==='session',()=>{scope='session';draw();}]]);
    const u=(scope==='request'?metric.lastRequest:metric.total)||{},cached=u.cached_input_tokens,input=u.input_tokens,out=u.output_tokens;
    const sum=input+out, complete=[cached,input,out].every(n=>Number.isFinite(n)&&n>=0)&&input>=cached&&sum>0;
    const wrap=el('div','board-ring-wrap'),dial=el('div','board-ring'),center=el('b','',complete?short(sum):'—');
    if(complete)dial.style.background='conic-gradient(var(--board-cache) 0 '+100*cached/sum+'%,var(--meter-accent) 0 '+100*input/sum+'%,var(--board-output) 0)';
    dial.append(center);wrap.append(dial);const legend=el('div','board-legend');
    for(const [i,[label,v]] of [[tr('缓存读取','Cached'),cached],[tr('新增输入','Uncached'),input-cached],[tr('输出','Output'),out]].entries()){
      const line=el('div');line.append(el('i','key-'+i),el('span','',label),el('b','',short(v)));legend.append(line);
    }wrap.append(legend);ring.append(wrap);small(ring,tr('输入缓存命中率 ','Input cache share ')+(input>0&&Number.isFinite(cached)?(cached/input*100).toFixed(1)+'%':'—'));
    const files=block(tr('对话与附件','Conversation and attachments'));const formats=new Map();let chars=0,reply=0,attached=0;
    for(const h of history){const q=question(h.user);chars+=q.text.length;reply+=h.assistant?.length||0;if(q.filesLabel){attached++;for(const f of q.filesLabel.split(' · ').slice(1))formats.set(f,(formats.get(f)||0)+1);}}
    smallRow(files,tr('提问 / 模型请求','Questions / requests'),fmt(history.length)+' / '+fmt(b.points?.length));smallRow(files,tr('可见提问 / 回复字符','Visible question / reply chars'),short(chars)+' / '+short(reply));
    smallRow(files,tr('带附件的提问','Questions with files'),fmt(attached));if(formats.size)small(files,[...formats].map(([f,n])=>f+' ×'+n).join(' · '));
    const grid=el('div','board-grid');const cards={usage:k,composition:ring,timing:toolsCard(b),attachments:files};
    let layout;try{layout=JSON.parse(localStorage.getItem('diy-dashboard-order-v1'));}catch{}
    const order=[...new Set([...(Array.isArray(layout)?layout:[]),...Object.keys(cards)])].filter(id=>Object.hasOwn(cards,id));
    for(const id of order){
      const c=cards[id];c.dataset.card=id;const heading=c.firstChild;heading.draggable=true;
      heading.ondragstart=e=>e.dataTransfer.setData('application/x-diy-board-card',id);
      c.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-diy-board-card'))e.preventDefault();};
      c.ondrop=e=>{const from=e.dataTransfer.getData('application/x-diy-board-card');if(!order.includes(from)||from===id)return;e.preventDefault();const next=order.filter(i=>i!==from);next.splice(next.indexOf(id),0,from);try{localStorage.setItem('diy-dashboard-order-v1',JSON.stringify(next));}catch{}draw();};
      grid.append(c);
    }
    detailTitle.textContent=tr('完整 Token 明细','Full token details');body.append(grid,details,costCard(b));
  }
  function trend(b) {
    const c=block(tr('上下文趋势','Context trend'));
    strip(c,[[tr('按请求','Requests'),!byTurn,()=>{byTurn=false;selection=null;draw();}],[tr('按轮','Turns'),byTurn,()=>{byTurn=true;selection=null;draw();}],[tr('增量 Δ','Change Δ'),delta,()=>{delta=!delta;draw();}]]);
    let points=(b.points||[]).filter(p=>Number.isFinite(p.input));
    if(byTurn){const last=new Map();for(const p of points)last.set(p.turn??p.seq,p);points=[...last.values()];}
    const series=points.map((p,i)=>({...p,index:i,change:i?p.input-points[i-1].input:null,value:delta?(i?p.input-points[i-1].input:0):p.input})).slice(-48);
    const selected=series.find(p=>p.index===selection)||series.at(-1);
    if(series.length){
      const chart=el('div','board-bars');chart.dataset.trend='';const max=Math.max(...series.map(p=>Math.abs(p.value)),1);
      series.forEach((p,i)=>{const bar=button('',()=>{selection=p.index;draw();},'board-bar');bar.dataset.negative=String(p.value<0);bar.setAttribute('aria-pressed',String(p===selected));bar.setAttribute('aria-label',(i+1)+' · '+fmt(p.value)+' Token');const line=el('i');line.style.height=Math.max(3,Math.abs(p.value)/max*100)+'%';bar.append(line);chart.append(bar);});
      c.append(chart);const p=selected;const label=p.seq!=null?tr('第 ','Question ')+(p.seq+1)+tr(' 条提问',''):tr('请求','Request');
      const step=el('section','board-step-detail');step.dataset.point=String(p.index);
      const prompt=canJump(p.seq)?question(history[p.seq].user).text:'';
      step.append(el('strong','',label));if(prompt)step.append(el('p','board-prompt',prompt));
      smallRow(step,tr('请求输入','Request input'),fmt(p.input)+' Token');
      smallRow(step,byTurn?tr('较上轮末次请求','vs. previous turn end'):tr('较上次请求','vs. previous request'),p.change==null?'—':(p.change>0?'+':'')+fmt(p.change)+' Token');
      smallRow(step,tr('缓存读取 / 新增输入','Cached / uncached'),fmt(p.cached)+' / '+fmt(Number.isFinite(p.cached)?p.input-p.cached:null));
      smallRow(step,tr('本次输出','Request output'),fmt(p.output)+' Token');
      if(canJump(p.seq)){const link=button(tr('跳到原提问','Go to question'),()=>go(p.seq),'board-link');link.dataset.jump=String(p.seq);step.append(link);}
      c.append(step);
    }else small(c,tr('等待请求用量记录','Awaiting request usage'));
    body.append(c);const list=block(tr('逐轮明细','Turns'));
    for(const r of [...(b.turns||[])].reverse().slice(0,expanded?500:12)){
      const h=history[r.question],text=h&&question(h.user).text;
      row(list,text?.slice(0,95)||r.model||'—',tr('输入 ','Input ')+short(r.input)+' · '+tr('整轮 ','Elapsed ')+seconds(r.ms)+' · '+tr('首字 ','First token ')+seconds(r.first)+' · '+tr('输出 ','Out ')+short(r.output),r.question);
    }
    if((b.turns||[]).length>12)list.append(button(expanded?tr('收起','Show less'):tr('显示更多轮次','More turns'),()=>{expanded=!expanded;draw();},'board-link'));body.append(list);
    const changes=block(tr('上下文变化记录','Context changes'));
    const jumps=(b.points||[]).slice(1).map((p,i)=>({...p,d:p.input-b.points[i].input})).filter(p=>Number.isFinite(p.d)&&p.d!==0).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d)).slice(0,5);
    for(const e of jumps)row(changes,(e.d>0?'+':'')+fmt(e.d)+' Token',tr('请求输入 ','Request input ')+short(e.input),e.seq);
    for(const e of (b.compactions||[]).slice(-5))row(changes,tr('上下文已压缩','Context compacted'),new Date(e.time).toLocaleTimeString(),e.seq);
    if(!changes.children[1])small(changes,'—');body.append(changes);
  }
  function activity(b) {
    const c=block(tr('执行摘要','Execution summary')),t=b.tools||{};
    c.dataset.activitySummary='';
    const stats=el('div','board-exec-kpis');
    for(const [label,value] of [[tr('命令','Commands'),fmt(t.count)],[tr('失败','Failed'),fmt(t.failed)],[tr('命令占用时间','Command wall time'),duration(t.ms)]]) {
      const tile=el('div');tile.append(el('small','',label),el('strong','',value));stats.append(tile);
    }
    c.append(stats);body.append(c);
    const failures=b.failures||[],slow=b.slowest||[],changed=b.changedFiles||[];
    if(failures.length){const failed=block(tr('最近失败','Recent failures'));for(const a of failures)row(failed,a.name,tr('命令失败','Command failed')+' · '+duration(a.ms),a.seq);body.append(failed);}
    if(slow.length){const longest=block(tr('耗时最长的命令','Slowest commands'));for(const a of slow)row(longest,a.name,duration(a.ms)+(canJump(a.seq)?' · '+tr('第 ','Question ')+(a.seq+1)+tr(' 条提问',''):''),a.seq);body.append(longest);}
    if(changed.length){const files=block(tr('改动文件','Changed files')+' · '+changed.length);small(files,changed.slice(0,5).join(' · ')+(changed.length>5?' …':''));body.append(files);}
    const toggle=button(detailOpen?tr('收起执行明细','Hide event details'):tr('查看执行明细','View event details'),()=>{detailOpen=!detailOpen;draw();},'board-link board-detail-toggle');
    toggle.setAttribute('aria-expanded',String(detailOpen));body.append(toggle);
    if(!detailOpen)return;
    const log=block(tr('执行明细','Event details'));
    const choices=[['all','全部','All'],['CommandExecution','命令','Commands'],['failed','失败','Failed'],['files','文件','Files'],['agents','协作','Agents']];
    strip(log,choices.map(([id,zh,en])=>[tr(zh,en),filter===id,()=>{filter=id;draw();}]));
    if(filter==='files'){for(const f of b.files||[])row(log,f.name,f.kind+' · ×'+f.count,f.seq);}
    else if(filter==='agents'){for(const a of b.agents||[])row(log,a.name||a.role||'Agent',String(a.status||'')+' · '+new Date(a.started*1000).toLocaleString());}
    else {for(const a of [...(b.activity||[])].reverse().filter(a=>filter==='all'||a.kind===filter||(filter==='failed'&&a.failed)).slice(0,80))row(log,a.name||a.kind,[a.kind,duration(a.ms),new Date(a.time).toLocaleTimeString()].join(' · '),a.seq);}
    if(!log.querySelector('.board-row'))small(log,tr('本次会话暂无对应记录','No matching events in this chat'));body.append(log);
  }
  const ledgerKey='diy-usage-ledger-v1';
  let savedLedger=null;
  try{savedLedger=JSON.parse(localStorage.getItem(ledgerKey));}catch{}
  function rememberLedger(l){
    if(!l?.done||!l.updatedAt||savedLedger?.updatedAt===l.updatedAt)return;
    savedLedger=l;
    try{localStorage.setItem(ledgerKey,JSON.stringify(l));}catch{}
  }
  function ledger(m) {
    const c=block(tr('最近 30 天用量','Last 30 days')),live=m.ledger;
    const day=new Date();day.setDate(day.getDate()-29);
    const period=[day.getFullYear(),String(day.getMonth()+1).padStart(2,'0'),String(day.getDate()).padStart(2,'0')].join('-');
    const cached=savedLedger?.done&&savedLedger.period===period?savedLedger:null;
    const l=live?.done?live:cached||live;
    c.dataset.ledgerState=l?.done?'ready':live?.error||!live?'unavailable':'scanning';
    if(l?.done)small(c,tr('更新于 ','Updated ')+new Date(l.updatedAt).toLocaleTimeString()+' · '+tr('已读取 ','Read ')+l.read+' / '+l.total+tr(' 个会话',' chats'));
    else if(live&&!live.error)small(c,tr('首次读取本机用量 ','Reading local usage ')+(live.read+live.skipped)+' / '+live.total);
    else small(c,tr('尚未取得本机用量记录','Local usage records are unavailable'));
    const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-29);const days=[];
    for(let i=0;i<30;i++,d.setDate(d.getDate()+1)){const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');days.push([key,l?.days?.[key]||0]);}
    if(l && !l.error && (l.done||l.read)){
      smallRow(c,tr('近 7 天','7 days'),short(days.slice(-7).reduce((n,a)=>n+a[1],0))+' Token');
      smallRow(c,tr('近 30 天','30 days'),short(days.reduce((n,a)=>n+a[1],0))+' Token');
      const heat=el('div','board-heat'),max=Math.max(1,...days.map(d=>d[1]));
      for(const [key,n] of days){const label=key+' · '+fmt(n)+' Token';const cell=button(key.slice(-2),()=>{selectedDay=key;draw();});cell.setAttribute('aria-label',label);cell.setAttribute('aria-pressed',String(key===(selectedDay||days.at(-1)[0])));cell.style.setProperty('--heat',(n?15+65*Math.sqrt(n/max):0)+'%');heat.append(cell);}
      c.append(heat);const chosen=days.find(a=>a[0]===selectedDay)||days.at(-1);small(c,chosen[0]+' · '+fmt(chosen[1])+' Token');
      if(l.skipped)small(c,tr('未读到记录的会话 ','Unavailable chats ')+l.skipped);
      const projects=block(tr('项目用量排行','Usage by project'));for(const [name,n] of Object.entries(l.projects||{}).sort((a,b)=>b[1]-a[1]).slice(0,12))smallRow(projects,name,short(n));body.append(c,projects);
    }else body.append(c);
  }
  function draw() {
    const prev=panel.scrollTop;
    const focused=document.activeElement;const focusPage=focused?.dataset.page;
    drawNav();body.replaceChildren();const b=metric.board||{};
    if(tab==='overview')overview(b);else if(tab==='trend')trend(b);else if(tab==='activity')activity(b);else if(tab==='timing')timing(b);else ledger(metric);
    panel.dataset.dashboardPage=tab;panel.scrollTop=prev;
    if(focusPage)nav.querySelector('[data-page="'+tab+'"]')?.focus({preventScroll:true});
  }
  panel.addEventListener('toggle',()=>{if(panel.matches(':popover-open'))draw();});
  return {syncFooters,open(page){tab=page;draw();panel.scrollTop=0;},update(m,items,id){rememberLedger(m?.ledger);const next=JSON.stringify([m,id,language(),items.length]);if(next===sig)return;sig=next;if(thread!==id){thread=id;selection=null;expanded=false;detailOpen=false;filter='all';}metric=m||{};history=items;indexCompleted(metric.board);if(tab==='overview'&&costBody.contains(document.activeElement)&&costDetails.dataset.model===metric.board?.model)return;if(panel.matches(':popover-open')||lang!==language()){lang=language();draw();}}};
})

