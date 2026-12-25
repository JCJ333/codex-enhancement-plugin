(function createDashboard({panel,language,jump,question,onCost}) {
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  const tr=(zh,en)=>language()==='en'?en:zh;
  const fmt=n=>Number.isFinite(n)?n.toLocaleString(language()==='en'?'en-US':'zh-CN'):'—';
  const short=n=>Number.isFinite(n)?Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(n):'—';
  const seconds=n=>Number.isFinite(n)?(n/1000).toFixed(n<10000?2:1)+' s':'—';
  function duration(n){if(!Number.isFinite(n)||n<60000)return seconds(n);const sec=Math.round(n/1000);return Math.floor(sec/60)+' min '+sec%60+' s';}
  let detailOpen=false;
  function button(label,action,cls){const b=el('button',cls,label);b.type='button';b.onclick=action;return b;}
  const pages=[['overview','概览','Overview'],['trend','趋势与轮次','Trends'],['timing','耗时','Timing'],['activity','执行摘要','Activity'],['history','历史用量','History'],['cost','费用','Cost']];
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
  const rateKey='diy-dashboard-model-rates';
  const aliasKey='diy-dashboard-model-aliases';
  const currencyKey='diy-dashboard-currency';
  let pricing={},bill,preferred='CNY',editing=null;
  try{if(localStorage.getItem(currencyKey)==='USD')preferred='USD';}catch{}
  function preferences(key){
    try{
      const value=JSON.parse(localStorage.getItem(key));
      if(value && typeof value==='object' && !Array.isArray(value))return new Map(Object.entries(value));
    }catch{}
    return new Map();
  }
  function modelKey(value){
    if(typeof value!=='string')return '';
    let key=value.normalize('NFKC').trim().toLowerCase();
    if(!key)return '';
    // Magpie and other relays may add a route prefix, provider label, or
    // display-only suffix. Keep the model id itself and discard those parts.
    key=key.replace(/\s+via\s+[^·|()[\]@]+$/i,'');
    key=key.replace(/\s*[·•|]\s*.*$/,'');
    key=key.replace(/\s*\((?:via\s+)?[^)]*\)\s*$/i,'');
    key=key.replace(/\s*\[[^\]]*\]\s*$/,'');
    key=key.replace(/^(?:(?:auto|relay|router|route|magpie|group)\/)+/,'');
    key=key.split('/').at(-1);
    key=key.replace(/@(?:\d+(?:\.\d+)?[km]|\d{6,})$/i,'');
    key=key.replace(/[-_:](?:\d{6,}|\d+(?:\.\d+)?[km])$/i,'');
    key=key.replace(/[^a-z0-9.]+/g,'-').replace(/^-+|-+$/g,'');
    return key;
  }
  function resolveRate(model,table,custom,aliases){
    const key=modelKey(model);
    for(const candidate of [model,key]){
      const fixed=custom.get(candidate);
      if(Array.isArray(fixed) && fixed.length===3 && fixed.every(n=>Number.isFinite(n)&&n>=0)){
        return {fixed:true,rate:{input:fixed[0],cachedInput:fixed[1],output:fixed[2]}};
      }
    }
    if(!table||!model)return {};
    const original=model.trim().toLowerCase();
    const candidates=[original,key].filter((value,index,list)=>value&&list.indexOf(value)===index);
    for(const candidate of candidates){
      const mapped=aliases.get(candidate) || table.aliases?.[candidate] || candidate;
      if(Object.hasOwn(table.models,mapped))return {target:mapped,rate:table.models[mapped]};
    }
    // A few relay UIs omit the provider prefix from a display name, such as
    // “6.2 Sol · ACELab”. Only accept this when the remaining model key is an
    // exact suffix of one known pricing key, preserving strict matching.
    if(key){
      const matches=Object.keys(table.models).filter(target=>target.replace(/^gpt-/,'')===key);
      if(matches.length===1)return {target:matches[0],rate:table.models[matches[0]]};
    }
    // Last-resort relay matching. A provider may append or prepend a short
    // label without using a slash or bullet. Match only whole hyphen-delimited
    // model segments and prefer the longest known model name.
    const rough=key.replace(/[^a-z0-9.]+/g,'-').replace(/^-+|-+$/g,'');
    const roughMatches=Object.keys(table.models).filter(target=>{
      const candidate=target.replace(/[^a-z0-9.]+/g,'-');
      return rough===candidate || rough.startsWith(candidate+'-') || rough.endsWith('-'+candidate)
        || rough.includes('-'+candidate+'-');
    }).sort((a,b)=>b.length-a.length);
    if(roughMatches.length)return {target:roughMatches[0],rate:table.models[roughMatches[0]]};
    return {};
  }
  function isOffPeak(time,table){
    const local=new Date(time+8*3600000);
    const date=local.toISOString().slice(0,10);
    const weekday=local.getUTCDay();
    const hour=local.getUTCHours();
    return weekday===0 || weekday===6 || table.holidays.some(([from,to])=>from<=date&&date<=to)
      || !table.peakHoursBeijing.some(([from,to])=>hour>=from&&hour<to);
  }
  function calculate(points,table,custom,aliases){
    const result={models:new Map(),turns:new Map(),count:0,requests:points.length,input:0,read:0,output:0,saved:0,total:0};
    for(const point of points){
      const model=typeof point.model==='string'?point.model:'';
      if(!result.models.has(model)){
        result.models.set(model,{...resolveRate(model,table,custom,aliases),count:0,requests:0,total:0,tiers:new Map()});
      }
      const line=result.models.get(model);
      line.requests++;
      const {input,cached,output,time}=point;
      if(!line.rate || ![input,cached,output].every(n=>Number.isSafeInteger(n)&&n>=0) || cached>input)continue;
      const long=line.rate.longContext && input>line.rate.longContext.threshold;
      const tier=long?line.rate.longContext:line.rate;
      if(tier.offPeak && (!Number.isFinite(time)||Math.abs(time)>8e15))continue;
      const off=tier.offPeak && isOffPeak(time,table);
      const rate=off?tier.offPeak:tier;
      const tierId=[long?'long':'',tier.offPeak?(off?'off':'peak'):''].filter(Boolean).join('+')||'base';
      line.tiers.set(tierId,(line.tiers.get(tierId)||0)+1);
      const fresh=(input-cached)*rate.input/1e6;
      const read=cached*rate.cachedInput/1e6;
      const generated=output*rate.output/1e6;
      result.input+=fresh;
      result.read+=read;
      result.output+=generated;
      result.saved+=cached*(rate.input-rate.cachedInput)/1e6;
      const amount=fresh+read+generated;
      line.total+=amount;
      if(point.turn){
        const turn=result.turns.get(point.turn)||{count:0,total:0};
        turn.total+=amount;
        turn.count++;
        result.turns.set(point.turn,turn);
      }
      line.count++;
      result.count++;
    }
    result.total=result.input+result.read+result.output;
    return result;
  }
  function money(usd,compact=false){
    const yuan=preferred==='CNY' && pricing.table;
    const value=yuan?usd*pricing.table.usdToCny:usd;
    const digits=value!==0 && Math.abs(value)<0.01?6:2;
    const options={minimumFractionDigits:2,maximumFractionDigits:digits};
    if(compact && value>=10000)options.notation='compact';
    return (yuan?'￥':'$')+value.toLocaleString('en-US',options);
  }
  let footerSurface=null;
  function updateBill(){
    bill=calculate((metric.board?.points||[]).filter(point=>point.priceable!==false),pricing.table,preferences(rateKey),preferences(aliasKey));
    const partial=metric.remoteUsagePartial||bill.count<bill.requests;
    const value=bill.count?(partial?'≥':'')+money(bill.total,true):'—';
    const label=tr('会话参考费用 ','Session estimate ')+value+' · '+bill.count+'/'+bill.requests;
    onCost?.(value.replace(/[￥$]/,''),label);
    const coin=document.querySelector('#diy-thread-metrics .meter-cost');
    if(coin)coin.dataset.currency=preferred==='CNY' && pricing.table?'CNY':'USD';
    if(footerSurface?.isConnected)syncFooters(footerSurface,thread);
  }
  function costSettings(models){
    const panel=el('details','board-tech board-cost-settings');
    panel.append(el('summary','',tr('单价与模型映射','Rates and model mapping')));
    const modelSelect=el('select','board-turn-select');
    modelSelect.setAttribute('aria-label',tr('会话模型','Session model'));
    for(const model of models)modelSelect.add(new Option(model,model));
    if(models.includes(editing))modelSelect.value=editing;
    const editor=el('div');
    function edit(){
      const model=modelSelect.value;
      editing=model;
      editor.replaceChildren();
      const custom=preferences(rateKey),aliases=preferences(aliasKey);
      const line=resolveRate(model,pricing.table,custom,aliases);
      const mapped=el('select','board-turn-select');
      mapped.setAttribute('aria-label',tr('参考模型','Pricing model'));
      mapped.add(new Option(tr('自动匹配','Automatic'),''));
      for(const key of Object.keys(pricing.table?.models||{}))mapped.add(new Option(key,key));
      mapped.value=aliases.get(model)||'';
      const note=el('small','board-note');
      function save(key,value){
        const current=preferences(key);
        if(value==null)current.delete(model);
        else current.set(model,value);
        try{localStorage.setItem(key,JSON.stringify(Object.fromEntries(current)));}
        catch{note.textContent=tr('保存失败','Could not save');return;}
        updateBill();
        draw();
        body.querySelector('.board-cost-settings').open=true;
      }
      mapped.onchange=()=>save(aliasKey,mapped.value||null);
      small(editor,tr('参考模型','Pricing model'));
      editor.append(mapped);
      small(editor,tr('固定单价优先 · 美元 / 百万 Token','Fixed rates override tiers · USD per million tokens'));
      const form=el('form','board-rates'),fields=[];
      for(const [key,zh,en] of [['input','新增输入','Uncached'],['cachedInput','缓存读取','Cached'],['output','输出','Output']]){
        const label=el('label','',tr(zh,en)),input=el('input');
        input.type='number';input.min='0';input.step='any';input.required=true;
        input.placeholder=String(line.rate?.[key]??'—');
        if(line.fixed)input.value=String(line.rate[key]);
        label.append(input);fields.push(input);form.append(label);
      }
      const apply=el('button','board-link',tr('保存','Save'));
      apply.type='submit';
      form.append(apply);
      form.onsubmit=event=>{event.preventDefault();save(rateKey,fields.map(f=>f.valueAsNumber));};
      editor.append(form,note);
      if(line.fixed)editor.append(button(tr('恢复自动计价','Remove fixed rate'),()=>save(rateKey,null),'board-link'));
    }
    modelSelect.onchange=edit;
    panel.append(modelSelect,editor);
    edit();
    return panel;
  }
  function costPage(){
    const {table,status}=pricing;
    const section=block(tr('会话参考费用','Session estimate'));
    section.classList.add('board-cost');
    if(table){
      strip(section,[['￥ CNY','CNY'],['$ USD','USD']].map(([text,code])=>[text,preferred===code,()=>{
        preferred=code;
        try{localStorage.setItem(currencyKey,preferred);}catch{}
        updateBill();draw();
      }]));
    }
    const subtotal=metric.remoteUsagePartial||bill.count<bill.requests;
    section.append(el('strong','board-big',bill.count?(subtotal?'≥':'')+money(bill.total):'—'));
    small(section,bill.requests?tr('已计价 ','Priced ')+bill.count+' / '+bill.requests+tr(' 次请求',' requests'):
      tr('暂无逐请求用量','Per-request usage unavailable'));
    if(bill.count){
      const bar=el('div','board-cost-bar');
      section.append(bar);
      for(const [key,zh,en,color] of [['input','新增输入','Uncached','var(--meter-accent)'],['read','缓存读取','Cache reads','var(--board-cache)'],['output','模型输出','Output','var(--board-output)']]){
        const piece=el('i');
        piece.style.width=(bill.total?100*bill[key]/bill.total:0)+'%';
        piece.style.background=color;
        bar.append(piece);
        const label=el('span','',tr(zh,en)),dot=el('i');
        dot.style.background=color;label.prepend(dot);
        const r=el('div','board-pair');
        r.append(label,el('b','',money(bill[key])));section.append(r);
      }
      smallRow(section,tr('缓存节省','Cache savings'),money(bill.saved));
    }
    if(bill.count<bill.requests)small(section,tr('小计仅含有单价和完整用量的请求','Subtotal covers priced requests with complete usage'));
    body.append(section);
    const tierNames={base:tr('标准','Standard'),long:tr('长上下文','Long context'),peak:tr('高峰','Peak'),off:tr('闲时','Off-peak')};
    if(bill.models.size){
      const list=block(tr('模型明细','By model'));
      for(const [model,line] of [...bill.models].sort((a,b)=>b[1].total-a[1].total)){
        const details=el('details','board-cost-line');
        const head=el('summary');
        head.append(el('span','',model||tr('模型未知','Unknown model')),el('b','',line.count?money(line.total):'—'));
        details.append(head);
        if(line.rate){
          const rate=line.rate;
          const rates=r=>[r.input,r.cachedInput,r.output].join(' / ');
          small(details,line.fixed?tr('自定义固定单价','Fixed price'):line.target);
          small(details,tr('美元 / 百万 Token · 新增输入 / 缓存 / 输出','USD per million · Input / Cache / Output'));
          function showTier(prefix,r){
            smallRow(details,prefix+(r.offPeak?tierNames.peak:tierNames.base),rates(r));
            if(r.offPeak)smallRow(details,prefix+tierNames.off,rates(r.offPeak));
          }
          showTier('',rate);
          if(rate.longContext)showTier('> '+fmt(rate.longContext.threshold)+' · ',rate.longContext);
          if(rate.offPeak||rate.longContext?.offPeak){
            small(details,tr('北京时间工作日高峰 ','Weekday peak (UTC+8) ')+table.peakHoursBeijing.map(([a,b])=>a+':00–'+b+':00').join(' · '));
          }
        }else small(details,tr('缺少匹配单价','No matching rates'));
        const tags=[line.count+'/'+line.requests+tr(' 次',' requests')];
        if(line.fixed)tags.push(tr('自定义','Custom'));
        else for(const [tier,count] of line.tiers)tags.push(tier.split('+').map(k=>tierNames[k]).join(' ')+' ×'+count);
        list.append(details);
        small(list,tags.join(' · '));
      }
      body.append(list);
    }
    const models=[...new Set([metric.board?.model,...bill.models.keys()].filter(Boolean))];
    if(models.length)body.append(costSettings(models));
    const footer=el('div','board-cost-sync');
    const statusText=status==='checking'?tr('检查中…','Checking…'):status==='offline'?tr('同步失败，使用本地表','Offline · local rates'):tr('参考价','Reference');
    const info=el('div');
    small(info,statusText+' · '+(table?.asOf||'—'));
    if(table)small(info,'$1 = ￥'+table.usdToCny+' · '+table.fxDate);
    const refresh=button(tr('刷新价格','Refresh'),()=>{
      window.__diyRefreshPrices=true;
      refresh.disabled=true;
      refresh.textContent=tr('检查中…','Checking…');
    },'board-link');
    refresh.disabled=status==='checking';
    footer.append(info,refresh);
    body.append(footer);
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
    footerSurface=surface;
    for(const final of surface.querySelectorAll('[data-local-conversation-final-assistant="true"]')){
      const key=final.closest('[data-content-search-turn-key]')?.getAttribute('data-content-search-turn-key');
      const t=completedTurns.get(key);let box=final.nextElementSibling;
      if(!box?.classList.contains('diy-turn-usage'))box=null;
      if(!t){box?.remove();continue;}
      if(!box){box=el('details','diy-turn-usage');box.append(el('summary'),el('div'));final.after(box);}
      box.dataset.turn=key;
      const input=t.samples?t.inputs:null,out=t.output??(t.samples?t.outputs:null);
      const hit=input>0&&Number.isFinite(t.cached)?(100*t.cached/input).toFixed(1)+'%':'—';
      const priced=bill.turns.get(key);
      const cost=priced?(priced.count<t.samples?'≥':'')+money(priced.total):'—';
      const line=[tr('输入 ','In ')+short(input),tr('输出 ','Out ')+short(out),tr('缓存 ','Cache ')+hit,
        tr('耗时 ','Elapsed ')+duration(t.ms),tr('费用 ','Cost ')+cost].join(' · ');
      const coverage=t.samples && priced?.count!==t.samples
        ? tr('已计价 ','Priced ')+(priced?.count||0)+'/'+t.samples : '';
      const detail=[t.model,tr('首个 Token ','First token ')+duration(t.first),
        tr('整轮均速 ','Turn average ')+(t.ms>0&&Number.isFinite(out)?(1000*out/t.ms).toFixed(1)+' tok/s':'—'),
        tr('请求 ','Requests ')+fmt(t.requests),coverage].filter(Boolean).join(' · ');
      if(box.firstChild.textContent!==line)box.firstChild.textContent=line;
      if(box.lastChild.textContent!==detail)box.lastChild.textContent=detail;
    }
  }
  let grouping='kind', drill=null, ranking='tool', timingId=null;
  const categories={
    base:['基础指令','Base instructions','#c8b4e9'],system:['系统指令','Instructions','#bca2e7'],
    user:['用户提问','Prompts','#a9c6f5'],answer:['历史回复','Replies','#b5d2e6'],
    summary:['压缩摘要','Summary','#a6ded0'],rules:['项目规则','Project rules','#d7b8df'],
    call:['工具参数','Tool inputs','#ead7a9'],result:['工具结果','Tool results','#f0c3a8'],
    unknown:['未归类','Unattributed','#aeb7c2'],remaining:['剩余空间','Remaining','#d8dee6']
  };
  const questionLabel=seq=>Number.isInteger(seq)?tr('第 ','Q')+(seq+1)+tr(' 条',''):tr('无轮次','Unlinked');
  function tileGroups(parts) {
    const groups=new Map();
    for(const part of parts) {
      const kind=categories[part.kind]||categories.unknown;
      let label=tr(kind[0],kind[1]),color=kind[2];
      if(grouping==='turn' && Number.isInteger(part.seq)){
        label=questionLabel(part.seq);
        color=['#a8c5f5','#b2dcd4','#c8b4e9','#e1bfd3'][part.seq%4];
      }else if(grouping==='tool'){
        label=part.tool||tr('其他输入','Other input');
        if(!part.tool)color='#808894';
      }
      const group=groups.get(label)||{label,color,value:0,parts:[]};
      group.parts.push(part);
      group.value+=part.value;
      groups.set(label,group);
    }
    const sorted=[...groups.values()].sort((a,b)=>b.value-a.value);
    const limit=grouping==='turn'?24:9;
    if(sorted.length>limit){
      const rest=sorted.splice(limit-1);
      sorted.push({label:tr('其余 ','More · ')+rest.length,color:'#c4cbd3',
        value:rest.reduce((sum,g)=>sum+g.value,0),parts:rest.flatMap(g=>g.parts)});
    }
    return sorted;
  }
  // Split near half the weight along the longer axis. CSS hides labels on narrow tiles.
  function layoutTiles(items,x,y,w,h,render){
    if(items.length===1){render(items[0],x,y,w,h);return;}
    const weightOf=g=>Number.isFinite(g.layoutValue)?g.layoutValue:g.value;
    const sum=items.reduce((n,g)=>n+weightOf(g),0);
    let weight=weightOf(items[0]),cut=1;
    while(cut<items.length-1 && weight+weightOf(items[cut])/2<sum/2)weight+=weightOf(items[cut++]);
    const share=weight/sum;
    const dx=w*2>=h?w*share:0,dy=dx?0:h*share;
    layoutTiles(items.slice(0,cut),x,y,dx||w,dy||h,render);
    layoutTiles(items.slice(cut),x+dx,y+dy,w-dx,h-dy,render);
  }
  function composition(sample){
    if(!sample?.parts?.length || sample.input!==metric.lastRequest?.input_tokens)return;
    const section=block(tr('上下文构成','Context breakdown')+' · '+tr('估算','Estimated'));
    section.classList.add('board-composition');
    const modes=[['kind','内容','Content'],['turn','轮次','Turns'],['tool','工具','Tool']];
    strip(section,modes.map(([id,zh,en])=>[tr(zh,en),grouping===id,()=>{grouping=id;drill=null;draw();}]));
    const totalWindow=sample.window||sample.input;
    const groups=tileGroups(sample.parts);
    if(Number.isFinite(sample.remaining)&&sample.remaining>0&&sample.window>sample.input){
      groups.push({label:tr('剩余空间','Remaining'),color:categories.remaining[2],value:sample.remaining,
        layoutValue:Math.min(sample.remaining,sample.input/2),parts:[],remaining:true});
    }
    groups.sort((a,b)=>b.value-a.value);
    const map=el('div','board-map'),keys=el('div','board-map-keys');
    map.addEventListener('mouseleave',()=>{delete map.dataset.hovered;for(const tile of map.querySelectorAll('.board-tile'))delete tile.dataset.hover;});
    layoutTiles(groups,0,0,100,100,(g,x,y,w,h)=>{
      const select=()=>{if(g.remaining)return;drill=drill===g.label?null:g.label;draw();};
      const label=g.label+' · '+fmt(g.value)+' Token · '+(100*g.value/totalWindow).toFixed(1)+'%';
      const cell=button('',select,'board-tile');
      cell.dataset.remaining=String(!!g.remaining);
      cell.addEventListener('mouseenter',()=>{map.dataset.hovered='true';for(const tile of map.querySelectorAll('.board-tile'))delete tile.dataset.hover;cell.dataset.hover='true';});
      cell.addEventListener('mouseleave',()=>{delete map.dataset.hovered;delete cell.dataset.hover;});
      Object.assign(cell.style,{left:x+'%',top:y+'%',width:w+'%',height:h+'%'});
      const title=el('span','',g.label);
      cell.append(title,el('b','',short(g.value)));
      const key=button('',select,'board-map-key');
      key.append(el('i'),el('span','',g.label),el('b','',short(g.value)));
      for(const node of [cell,key]){
        node.style.setProperty('--tile',g.color);
        node.setAttribute('aria-label',label);
        node.setAttribute('aria-pressed',String(drill===g.label));
      }
      if(g.remaining)key.disabled=true;
      map.append(cell);
      keys.append(key);
    });
    section.append(map,keys);
    const chosen=groups.find(g=>g.label===drill&&!g.remaining);
    if(chosen){
      const detail=el('div','board-map-items');
      smallRow(detail,chosen.label,fmt(chosen.value)+' · '+(chosen.value/totalWindow*100).toFixed(1)+'%');
      for(const part of [...chosen.parts].sort((a,b)=>b.value-a.value)){
        const kind=categories[part.kind]||categories.unknown;
        const name=[part.tool,tr(kind[0],kind[1]),questionLabel(part.seq)].filter(Boolean).join(' · ');
        row(detail,name,'≈ '+fmt(part.value)+' Token',part.seq);
      }
      section.append(detail);
    }
    smallRow(section,tr('已用 / 窗口','Used / window'),fmt(sample.input)+' / '+fmt(totalWindow)+' Token');
    if(Number.isFinite(sample.remaining))smallRow(section,tr('剩余空间','Remaining'),fmt(sample.remaining)+' Token · '+(sample.remaining/totalWindow*100).toFixed(1)+'%');
    if(sample.images)small(section,tr('图片数量 ','Images ')+sample.images+tr(' · 占用未单列',' · tokens unavailable'));
    small(section,sample.scaled?tr('估算超出实报，已按输入总量等比缩放','Estimates scaled to reported input'):
      tr('按可见文本估算，差额计入未归类','Visible text estimate. Remainder unattributed.'));
    body.append(section);
  }
  function waterfall(b){
    const turns=[...completedTurns.values()].reverse().filter(t=>t.ms>0 && Number.isFinite(t.start));
    const t=turns.find(t=>t.id===timingId)||turns[0];
    if(!t)return;
    const section=block(tr('单轮时间线','Turn timeline'));
    const select=el('select','board-turn-select');
    select.setAttribute('aria-label',tr('已完成轮次','Completed turns'));
    for(const turn of turns){
      const option=el('option','',questionLabel(turn.question)+' · '+duration(turn.ms)+' · '+new Date(turn.start).toLocaleTimeString());
      option.value=turn.id;
      option.selected=turn.id===t.id;
      select.append(option);
    }
    select.onchange=()=>{timingId=select.value;draw();};
    section.append(select);
    const durationMs=Math.max(1,t.ms);
    const intervals=(t.intervals||[]).map(item=>({
      start:Math.max(0,Math.min(durationMs,item.start-t.start)),
      end:Math.max(0,Math.min(durationMs,item.end-t.start)),
      name:item.name||item.kind||tr('事件','Event'),kind:item.kind,
      phase:item.phase||'tool',phaseLabel:item.phaseLabel||tr('工具','Tool')
    })).filter(item=>item.end>item.start);
    const first=Number.isFinite(t.first)?Math.min(durationMs,Math.max(0,t.first)):0;
    const waitLabel=metric.remote?tr('未归因耗时','Unattributed time'):tr('服务器等待','Server wait');
    const boundaries=new Set([0,first,durationMs]);
    for(const item of intervals){boundaries.add(item.start);boundaries.add(item.end);}
    const cuts=[...boundaries].sort((a,b)=>a-b);
    const segments=[];
    for(let i=0;i<cuts.length-1;i++){
      const start=cuts[i],end=cuts[i+1];
      const active=intervals.filter(item=>item.start<end&&item.end>start);
      let label,color,kind;
      const compaction=active.filter(item=>item.phase==='compaction');
      const tools=active.filter(item=>item.phase.startsWith('tool'));
      const reasoning=active.filter(item=>item.phase==='reasoning');
      const response=active.filter(item=>item.phase==='response');
      if(compaction.length){
        label=tr('上下文压缩','Context compaction');color='var(--timeline-compaction)';kind='compaction';
      }else if(tools.length){
        label=[...new Set(tools.map(item=>item.name))].join(' · ');color='var(--timeline-tool)';kind='tool';
      }else if(reasoning.length){
        label=tr('模型推理','Model reasoning');color='var(--timeline-reasoning)';kind='reasoning';
      }else if(response.length){
        label=tr('模型回复','Model response');color='var(--timeline-response)';kind='response';
      }else if(end<=first){
        label=tr('首字等待','First token');color='var(--timeline-first)';kind='first';
      }else{
        label=waitLabel;color='var(--timeline-server)';kind='server';
      }
      segments.push({start,end,label,color,kind});
    }
    const total=segments.reduce((sum,item)=>sum+item.end-item.start,0)||durationMs;
    const stack=el('div','board-timeline-stack');
    for(const item of segments){
      const mark=el('button','board-timeline-segment');
      mark.type='button';mark.title=item.label+' · '+duration(item.end-item.start)+' · '+(100*(item.end-item.start)/total).toFixed(1)+'%';
      mark.style.width=(100*(item.end-item.start)/total)+'%';mark.style.background=item.color;
      mark.setAttribute('aria-label',mark.title);stack.append(mark);
    }
    section.append(stack);
    const totals=new Map(),kindLabels={
      first:tr('首字等待','First token'),server:waitLabel,tool:tr('工具执行','Tool execution'),
      reasoning:tr('模型推理','Model reasoning'),response:tr('模型回复','Model response'),compaction:tr('上下文压缩','Context compaction')
    };
    for(const item of segments){
      const previous=totals.get(item.kind)||{label:kindLabels[item.kind]||item.label,color:item.color,value:0};
      previous.value+=item.end-item.start;totals.set(item.kind,previous);
    }
    const legend=el('div','board-timeline-legend');
    for(const item of totals.values()){
      const r=el('div');r.append(el('i',''));r.firstChild.style.background=item.color;
      r.append(el('span','',item.label),el('b','',duration(item.value)+' · '+(100*item.value/total).toFixed(1)+'%'));legend.append(r);
    }
    section.append(legend);
    const lanes=el('div','board-phase-lanes');
    const phaseGroups=[
      ['first',tr('首字等待','First token'),'var(--timeline-first)',segments.filter(item=>item.kind==='first')],
      ['reasoning',tr('模型推理','Model reasoning'),'var(--timeline-reasoning)',intervals.filter(item=>item.phase==='reasoning')],
      ['response',tr('模型回复','Model response'),'var(--timeline-response)',intervals.filter(item=>item.phase==='response')],
      ['tool',tr('工具执行','Tool execution'),'var(--timeline-tool)',intervals.filter(item=>item.phase.startsWith('tool'))],
      ['compaction',tr('上下文压缩','Context compaction'),'var(--timeline-compaction)',intervals.filter(item=>item.phase==='compaction')],
      ['server',waitLabel,'var(--timeline-server)',segments.filter(item=>item.kind==='server')]
    ];
    for(const [kind,label,color,items] of phaseGroups){
      if(!items.length)continue;
      const lane=el('div','board-phase-lane'),name=el('span','',label),track=el('div');
      for(const item of items){
        const mark=el('i');
        mark.style.left=(100*item.start/total)+'%';mark.style.width=(100*(item.end-item.start)/total)+'%';mark.style.background=color;
        mark.title=(item.name||label)+' · '+duration(item.end-item.start);track.append(mark);
      }
      lane.append(name,track);lanes.append(lane);
    }
    section.append(lanes);
    const details=el('div','board-timeline-details');
    for(const item of intervals.slice().sort((a,b)=>a.start-b.start)){
      const r=el('div');r.append(el('span','',item.name),el('b','',duration(item.end-item.start)+' · '+(100*(item.end-item.start)/total).toFixed(1)+'%'));details.append(r);
    }
    if(details.children.length){const title=el('small','board-note',tr('事件明细','Event details'));section.append(title,details);}
    if(t.markers?.length){
      const markers=el('div','board-timeline-markers');
      for(const marker of t.markers)markers.append(el('small','',marker.kind==='error'?tr('错误','Error'):tr('已中止','Aborted')));
      section.append(markers);
    }
    small(section,tr('分段合计 100%','Segment total 100%')+' · '+duration(total));
    if(canJump(t.question))section.append(button(tr('跳到原提问','Go to question'),()=>go(t.question),'board-link'));
    body.append(section);
  }
  function timing(b){
    body.append(toolsCard(b));
    waterfall(b);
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
    detailTitle.textContent=tr('完整 Token 明细','Full token details');
    body.append(grid);
    composition(b.context);
    body.append(details);
  }
  function cacheShare(point){
    if(!(point?.input>0) || !Number.isFinite(point.cached) || point.cached<0 || point.cached>point.input)return null;
    return point.cached/point.input;
  }
  function chartFrame(chart,labels){
    const frame=el('div','board-chart-frame'),axis=el('div','board-axis');
    for(const label of labels)axis.append(el('span','',label));
    frame.append(axis,chart);return frame;
  }
  function trend(b) {
    const c=block(tr('上下文趋势','Context trend'));
    strip(c,[[tr('按请求','Requests'),!byTurn,()=>{byTurn=false;selection=null;draw();}],[tr('按轮','Turns'),byTurn,()=>{byTurn=true;selection=null;draw();}],[tr('增量 Δ','Change Δ'),delta,()=>{delta=!delta;draw();}]]);
    let points=(b.points||[]).filter(p=>Number.isFinite(p.input));
    if(byTurn){const last=new Map();for(const p of points)last.set(p.turn??p.seq,p);points=[...last.values()];}
    const index=Math.min(selection??points.length-1,points.length-1);
    const start=Math.max(0,Math.min(points.length-48,index-24));
    const series=points.slice(start,start+48).map((p,i)=>{
      const previous=points[start+i-1];
      const change=previous?p.input-previous.input:null;
      const hit=cacheShare(p),prior=cacheShare(previous);
      const drop=hit!=null&&prior!=null?prior-hit:null;
      return {...p,index:start+i,change,hit,drop,value:delta?change??0:p.input};
    });
    const selected=series.find(p=>p.index===selection)||series.at(-1);
    if(series.length){
      const chart=el('div','board-bars');chart.dataset.trend='';const max=Math.max(...series.map(p=>Math.abs(p.value)),1);
      series.forEach((p,i)=>{const bar=button('',()=>{selection=p.index;draw();},'board-bar');bar.dataset.negative=String(p.value<0);bar.setAttribute('aria-pressed',String(p===selected));bar.setAttribute('aria-label',(i+1)+' · '+fmt(p.value)+' Token');const line=el('i');line.style.height=Math.max(3,Math.abs(p.value)/max*100)+'%';bar.append(line);chart.append(bar);});
      c.append(chartFrame(chart,[short(max),short(max/2),'0']));
      const drops=series.some(p=>p.drop>=0.2);
      small(c,drops?tr('缓存命中率 · 红点标记下降 ≥20 个百分点','Cache hit rate · red dots mark drops ≥20 pp'):tr('缓存命中率','Cache hit rate'));
      const cache=el('div','board-bars board-cache-bars');
      for(const point of series){
        const bar=button('',()=>{selection=point.index;draw();},'board-bar');
        bar.setAttribute('aria-pressed',String(point===selected));
        bar.setAttribute('aria-label',point.hit==null?'—':(point.hit*100).toFixed(1)+'%');
        if(point.hit!=null){
          const line=el('i');
          if(point.drop>=0.2)bar.classList.add('board-cache-drop');
          line.style.height=Math.max(2,point.hit*100)+'%';
          bar.append(line);
        }
        cache.append(bar);
      }
      c.append(chartFrame(cache,['100%','50%','0%']));
      const p=selected;
      const label=questionLabel(p.seq)+' · '+(byTurn?tr('轮末','Turn end'):tr('请求','Request'))+' '+(p.index+1)+' / '+points.length;
      const chooser=el('select','board-point-select');
      chooser.setAttribute('aria-label',tr('选择请求','Select request'));
      for(let i=0;i<points.length;i++){
        const option=el('option','',questionLabel(points[i].seq)+' · '+short(points[i].input));
        option.value=String(i);option.selected=i===index;chooser.append(option);
      }
      chooser.onchange=()=>{selection=Number(chooser.value);draw();};
      c.append(chooser);
      const controls=el('div','board-segment');
      for(const [text,next] of [[tr('上一条','Previous'),index-1],[tr('下一条','Next'),index+1],[tr('最新','Latest'),null]]){
        const control=button(text,()=>{selection=next;draw();});
        control.disabled=next===null?selection===null:next<0||next>=points.length;
        controls.append(control);
      }
      c.append(controls);
      const step=el('section','board-step-detail');step.dataset.point=String(p.index);
      const prompt=canJump(p.seq)?question(history[p.seq].user).text:'';
      step.append(el('strong','',label));if(prompt)step.append(el('p','board-prompt',prompt));
      if(p.model)small(step,[p.model,p.effort].filter(Boolean).join(' · '));
      if(p.tools?.length)small(step,tr('关联工具 ','Tools ')+p.tools.join(' · '));
      if(Number.isFinite(p.time))small(step,new Date(p.time).toLocaleString());
      smallRow(step,tr('缓存命中率','Cache hit rate'),p.hit==null?'—':(100*p.hit).toFixed(2)+'%');
      if(p.drop>=0.2)small(step,tr('较前一点下降 ','Down ')+(100*p.drop).toFixed(1)+tr(' 个百分点',' pp'));
      smallRow(step,tr('请求输入','Request input'),fmt(p.input)+' Token');
      smallRow(step,byTurn?tr('较上轮末次请求','vs. previous turn end'):tr('较上次请求','vs. previous request'),p.change==null?'—':(p.change>0?'+':'')+fmt(p.change)+' Token');
      smallRow(step,tr('缓存读取 / 新增输入','Cached / uncached'),fmt(p.cached)+' / '+fmt(Number.isFinite(p.cached)?p.input-p.cached:null));
      smallRow(step,tr('本次输出','Request output'),fmt(p.output)+' Token');
      if(Number.isFinite(p.reasoning))smallRow(step,tr('其中推理','Of which reasoning'),fmt(p.reasoning));
      smallRow(step,tr('输入与输出合计','Input + output'),fmt(p.input+p.output));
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
    if(!changes.children[1])small(changes,'—');body.append(changes);
    if(b.compactions?.length){
      const card=block(tr('压缩前后请求','Requests around compaction')+' · '+b.compactions.length);
      for(const e of [...b.compactions].reverse()){
        const diff=e.before>0&&Number.isFinite(e.after)?((e.after/e.before-1)*100).toFixed(1)+'%':'';
        const retained=Number.isInteger(e.retained)?tr('保留记录 ','Retained ')+e.retained:'';
        row(card,fmt(e.before)+' → '+fmt(e.after)+'  '+diff,[new Date(e.time).toLocaleString(),retained].filter(Boolean).join(' · '),e.seq);
      }
      body.append(card);
    }
  }
  function outputRank(b){
    const card=block(tr('会话用量排行','Session usage ranking'));
    const modes=[['tool','工具','Tool'],['call','单次返回','Single result'],['turn','提问','Question']];
    strip(card,modes.map(([id,zh,en])=>[tr(zh,en),ranking===id,()=>{ranking=id;draw();}]));
    let entries=b.toolsBySize||[];
    if(ranking==='call')entries=b.largestOutputs||[];
    if(ranking==='turn'){
      const sums=new Map();
      for(const p of b.points||[]){
        if(Number.isInteger(p.seq)&&Number.isFinite(p.input+p.output))sums.set(p.seq,(sums.get(p.seq)||0)+p.input+p.output);
      }
      entries=[...sums].map(([seq,value])=>({seq,value})).sort((a,b)=>b.value-a.value);
    }
    small(card,ranking==='turn'?tr('累计请求输入与输出','Total request input and output'):tr('工具返回文本估算 · 含压缩前记录','Estimated result text including earlier windows'));
    if(!entries.length)small(card,tr('暂无记录','No data'));
    for(const entry of entries.slice(0,12)){
      const name=[entry.tool,Number.isInteger(entry.seq)?questionLabel(entry.seq):''].filter(Boolean).join(' · ');
      const r=row(card,name,fmt(entry.value)+' Token',entry.seq);
      const line=el('i','board-rank-line');
      line.style.width=100*entry.value/Math.max(entries[0].value,1)+'%';
      r.append(line);
    }
    body.append(card);
  }
  function activity(b) {
    const c=block(tr('执行摘要','Execution summary')),t=b.tools||{};
    c.dataset.activitySummary='';
    const stats=el('div','board-exec-kpis');
    for(const [label,value] of [[tr('命令','Commands'),fmt(t.count)],[tr('失败','Failed'),fmt(t.failed)],[tr('命令占用时间','Command wall time'),duration(t.ms)]]) {
      const tile=el('div');tile.append(el('small','',label),el('strong','',value));stats.append(tile);
    }
    c.append(stats);body.append(c);
    outputRank(b);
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
    if(tab==='overview')overview(b);
    else if(tab==='trend')trend(b);
    else if(tab==='activity')activity(b);
    else if(tab==='timing')timing(b);
    else if(tab==='cost')costPage();
    else ledger(metric);
    panel.dataset.dashboardPage=tab;panel.scrollTop=prev;
    if(focusPage)nav.querySelector('[data-page="'+tab+'"]')?.focus({preventScroll:true});
  }
  panel.addEventListener('toggle',()=>{if(panel.matches(':popover-open'))draw();});
  return {syncFooters,open(page){tab=page;draw();panel.scrollTop=0;},update(m,items,id,prices={}){
    rememberLedger(m?.ledger);
    const next=JSON.stringify([m,id,language(),items.length,prices]);
    if(next===sig)return;
    sig=next;
    if(thread!==id){
      footerSurface=null;
      thread=id;selection=null;expanded=false;detailOpen=false;filter='all';
      drill=null;timingId=null;ranking='tool';grouping='kind';editing=null;
    }
    metric=m||{};history=items;indexCompleted(metric.board);
    pricing=prices||{};
    updateBill();
    if(tab==='cost' && body.querySelector('.board-cost-settings')?.contains(document.activeElement) && metric.board?.points?.some(p=>p.model===editing))return;
    if(panel.matches(':popover-open')||lang!==language()){lang=language();draw();}
  }};
})

