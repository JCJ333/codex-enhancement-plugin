(() => {
  'use strict';
  if (window.top !== window || /avatar-overlay|quick-chat|prewarm/.test(location.href)) return;
  const KEY='__sidebarToggleProbe', VERSION='1.086', STORAGE='diy-sidebar-enhancement-v2', UI_LANGUAGE_KEY='diy-sidebar-ui-language';
  // Build marker: refresh pricing matcher when dashboard-ui.js changes within a version.
  const BUILD = /* embedded build */ '';
  const REMOTE_ROLLOUT_LIMIT = /* remote rollout limit */ 16777216;
  const metricsPositionKey = 'diy-thread-metrics-position';
  const metricsPositions = [['right','右上角'], ['left','左上角'], ['hidden','隐藏']];
  let metricsPosition = 'right';
  try {
    const saved = localStorage.getItem(metricsPositionKey);
    if (metricsPositions.some(([value]) => value === saved)) metricsPosition = saved;
  } catch {}
  if(window[KEY]?.version===VERSION && window[KEY]?.build===BUILD && !window[KEY]?.disposed)return;
  const previousEnabled=window[KEY]?.enabled;
  const previousActiveId=window[KEY]?.getActiveThreadId?.()||null;
  const previousRunningIds=window[KEY]?.getObservedRunningIds?.()||window[KEY]?.getQuickbarState?.().visible.filter(item=>['active','loading','running'].includes(item.state)).map(item=>item.id)||[];
  const previousVisibleIds=[...document.querySelectorAll('#diy-recent-conversations [data-recent-thread-id]')].map(node=>node.dataset.recentThreadId);
  window[KEY]?.dispose?.();
  for(const selector of ['#diy-sidebar-toggle-probe','#diy-sidebar-compact-css','#diy-enhancement-settings','#diy-input-history','#diy-running-conversations','#diy-input-history-panel','#diy-input-history-expand'])for(const stale of document.querySelectorAll(selector))stale.remove();
  let enabled=true, timer=null,quickBarEnabled=true,rightPanelEnabled=true,allowDismissedReturn=true,capacityRetryEnabled=true,capacityRetryTimer=null,historyCollapsed=false;
  try{quickBarEnabled=localStorage.getItem('diy-quickbar-enabled')!=='off';rightPanelEnabled=localStorage.getItem('diy-rightpanel-enabled')!=='off';allowDismissedReturn=localStorage.getItem('diy-dismissed-recent-return-on-update')!=='off';capacityRetryEnabled=localStorage.getItem('diy-capacity-auto-retry')!=='off';historyCollapsed=localStorage.getItem('diy-history-panel-collapsed')==='on';if(!localStorage.getItem('diy-input-history-right-panel-migrated')){rightPanelEnabled=true;localStorage.setItem('diy-rightpanel-enabled','on');localStorage.setItem('diy-input-history-right-panel-migrated','1');}}catch{}
  let uiLanguagePreference='auto';try{const saved=localStorage.getItem(UI_LANGUAGE_KEY);if(['auto','zh','en'].includes(saved))uiLanguagePreference=saved;}catch{}
  function detectUiLanguage(){if(uiLanguagePreference==='zh'||uiLanguagePreference==='en')return uiLanguagePreference;const nativeLabels=[...document.querySelectorAll('#app-shell-sidebar [data-app-action-sidebar-section-toggle]')].map(el=>(el.textContent||'').trim());if(nativeLabels.some(label=>label==='置顶'))return'zh';if(nativeLabels.some(label=>/^Pinned$/i.test(label)))return'en';const locale=(document.documentElement.lang||navigator.language||navigator.userLanguage||'zh-CN').toLowerCase();return locale.startsWith('zh')?'zh':'en';}
  let uiLanguage=detectUiLanguage(),settingsFormRefresh=null,settingsVersionBadge=null;
  const englishText={
    '开屏动画设置':'Startup animation settings','启动动画':'Enable animation',
    '选择视频':'Select video','播放策略':'Playback','加载完成后淡出':'Fade when ready','播放完毕后淡出':'Fade at end',
    '安装目录':'Install folder',
    '视频文件夹为空':'No videos available',
    '仅冷启动播放':'Cold starts only','允许点击跳过':'Click to skip',
    '动画音量':'Volume','预览动画':'Preview','恢复默认':'Restore defaults','未选择视频':'No video selected',
    '正在应用…':'Applying…','设置或播放失败':'Unable to save or play',
    '统计栏位置':'Stats bar position','右上角':'Top right','左上角':'Top left','隐藏':'Hidden',
    '已开启':'Enabled','个项目':'projects','最近活动排序':'sorted by recent activity','设置':'Settings','侧栏增强设置':'Sidebar Enhancement Settings','项目排序 ':'Project sorting ','快捷栏 ':'Quick bar ','右侧栏 ':'History panel ','容量自动继续 ':'Auto-retry capacity errors ','开':'On','关':'Off',
    '项目按最近主动使用排序':'Sort projects by recent conversation activity','输入框下方快捷会话栏':'Session quick bar below the composer','右侧当前会话历史提问':'Current conversation history panel','移除的会话再次活动后回到快捷栏':'Restore removed sessions when they become active again','失败会话每 10 秒自动重试':'Retry failed sessions every 10 seconds','界面语言':'Interface language','跟随 Codex':'Follow Codex','简体中文':'Chinese (Simplified)',
    '恢复已移除会话':'Restore removed sessions','关闭':'Close','已恢复全部手动移除的会话。':'All manually removed sessions have been restored.',
    '快捷会话':'Session quick bar',' · 正在运行':' · Running',' · 已完成 · 已查看':' · Completed · Viewed',' · 已完成 · 未查看':' · Completed · Not viewed',' · 当前活动会话':' · Current active session','正在运行':'Running',
    '当前会话历史提问':'Current conversation history','当前会话 · ':'Current conversation · ','当前会话 · 历史提问':'Current conversation · History','收起历史提问栏':'Collapse history panel','展开历史提问栏':'Expand history panel','历史':'History','展开右侧历史提问':'Open conversation history','当前会话 · 正在读取历史…':'Current conversation · Loading history…','当前会话 · 暂无历史提问':'Current conversation · No history yet','正在读取当前会话历史…':'Loading conversation history…','当前会话暂无历史提问':'No questions in this conversation yet',' 条历史提问':' questions','定位历史提问：':'Go to question:','单击定位当前会话中的这条提问；拖到输入框可引用提问和 Codex 回复':'Click to jump to this question; drag to the composer to quote the question and Codex reply','当前':'Current','你':'You','暂无可预览的用户输入':'No user input preview available','等待回复…':'Waiting for reply…','拖拽调整右侧会话栏宽度':'Drag to resize the history panel',
    '新建项目会话':'New project conversation','从快捷栏移除':'Remove from quick bar','无法打开该项目的新会话，请从原生项目栏创建。':'Could not open a new conversation for this project. Create it from the native project list.','请先在左侧加载该会话，再使用原版右键菜单':'Load this conversation in the sidebar first, then use the native context menu.','最近项目':'Recent projects','请先展开项目所在分区':'Expand the project section first.','当前客户端导航接口不可用，请从原生侧栏打开会话。':'The client navigation API is unavailable. Open the conversation from the native sidebar.','已关闭 · 原生显示已恢复':'Disabled · Native layout restored','输出内容':'Output content'
  };
  Object.assign(englishText,{'打开会话':'Open conversation','空闲':'Idle','状态未读取':'Status unavailable','运行失败':'Failed','运行已中断':'Interrupted','更多':'More','更多会话':'More conversations','搜索会话或项目':'Search conversations or projects','再显示 50 条':'Show 50 more','没有匹配的会话':'No matching conversations','按主动使用排序；后台运行不会改变顺序':'Sorted by active use; background work does not reorder projects','打开最近使用的会话':'Open the last-used conversation','展开项目会话':'Expand project conversations','收起项目会话':'Collapse project conversations','暂无会话；点击项目名称新建':'No conversations; click the project name to create one'});
  const L=text=>uiLanguage==='en'?(englishText[text]||text):text;
  // BEGIN UX MODEL - pure functions, shared by the targeted regression tests.
  function quickbarGroup(item){return item.running?0:item.completed&&!item.viewed?1:item.failed?2:item.unknown?4:3;}
  function planQuickbar(items,previousOrder,activeId,limit=12){
    const byId=new Map(items.map(item=>[item.id,item]));
    const prior=[...new Set(previousOrder)].filter(id=>byId.has(id)),rank=new Map(prior.map((id,index)=>[id,index]));
    const newcomers=items.filter(item=>!rank.has(item.id)).sort((a,b)=>(b.lastUsed||0)-(a.lastUsed||0)||String(a.id).localeCompare(String(b.id)));
    const base=[...prior,...newcomers.map(item=>item.id)],baseRank=new Map(base.map((id,index)=>[id,index]));
    const ordered=base.map(id=>byId.get(id)).sort((a,b)=>quickbarGroup(a)-quickbarGroup(b)||baseRank.get(a.id)-baseRank.get(b.id));
    const priority=items.slice().sort((a,b)=>quickbarGroup(a)-quickbarGroup(b)||(b.lastUsed||0)-(a.lastUsed||0)||baseRank.get(a.id)-baseRank.get(b.id));
    const active=byId.get(activeId),selected=new Set((active?[active,...priority.filter(item=>item.id!==activeId)]:priority).slice(0,limit).map(item=>item.id));
    return {order:ordered.map(item=>item.id),visible:ordered.filter(item=>selected.has(item.id)),overflow:ordered.filter(item=>!selected.has(item.id))};
  }
  function deriveRecentProjects(catalog,source,usage,limit=5){
    const threads=new Map(source.map(item=>[item.id,item]));
    return catalog.map(project=>{
      const record=usage.projects[project.id];if(!record?.usedAt)return null;
      const projectThreads=source.filter(item=>item.projectId===project.id).sort((a,b)=>(usage.threads[b.id]?.usedAt||b.lastUsed||b.createdAt||0)-(usage.threads[a.id]?.usedAt||a.lastUsed||a.createdAt||0));
      const chosen=threads.get(record.threadId),threadId=chosen?.projectId===project.id?chosen.id:projectThreads[0]?.id;
      return {...project,lastUsed:record.usedAt,threadId};
    }).filter(Boolean).sort((a,b)=>b.lastUsed-a.lastUsed||String(a.id).localeCompare(String(b.id))).slice(0,limit);
  }
  function runtimeStateFromCache(conversation,summary,execution){
    if(execution?.inProgress===true||conversation?.threadGoal?.status==='active')return 'active';
    const type=summary?.threadRuntimeStatus?.type||conversation?.threadRuntimeStatus?.type;
    if(type==='idle'){const turn=conversation?.turns?.at(-1);if(turn?.status==='interrupted')return 'interrupted';if(turn?.status==='failed'||turn?.status==='error'||(turn?.error&&turn?.status!=='completed'))return 'error';}
    return type;
  }
  // END UX MODEL
  const USAGE_STATE_KEY='diy-active-usage-v1',QUICK_ORDER_KEY='diy-quickbar-order-v1';
  let usageState={seeded:false,projects:{},threads:{},userTurns:{}};
  try{const saved=JSON.parse(localStorage.getItem(USAGE_STATE_KEY)||'null');if(saved&&saved.projects&&saved.threads){usageState={seeded:!!saved.seeded,projects:saved.projects,threads:saved.threads,userTurns:saved.userTurns||{}};}}catch{}
  let observedSelection=previousActiveId;
  function persistUsage(){try{const entries=Object.entries(usageState.threads).sort((a,b)=>(b[1].usedAt||0)-(a[1].usedAt||0));if(entries.length>2000){usageState.threads=Object.fromEntries(entries.slice(0,2000));usageState.userTurns=Object.fromEntries(Object.entries(usageState.userTurns).filter(([id])=>usageState.threads[id]));}localStorage.setItem(USAGE_STATE_KEY,JSON.stringify(usageState));}catch{}}
  function seedUsage(source,catalog){
    if(usageState.seeded||window.__diySidebarSnapshotReady!==true)return;
    const valid=new Set(catalog.map(p=>p.id));
    for(const item of source){const time=item.lastUsed||item.createdAt||0;if(!time)continue;usageState.threads[item.id]={usedAt:time,projectId:item.projectId||null};if(valid.has(item.projectId)&&time>(usageState.projects[item.projectId]?.usedAt||0))usageState.projects[item.projectId]={usedAt:time,threadId:item.id};}
    usageState.seeded=true;persistUsage();
  }
  function recordActiveUse(item,time=Date.now()){
    if(!item)return;
    if(item.id&&time>(usageState.threads[item.id]?.usedAt||0))usageState.threads[item.id]={usedAt:time,projectId:item.projectId||null};
    if(item.projectId&&time>(usageState.projects[item.projectId]?.usedAt||0))usageState.projects[item.projectId]={usedAt:time,threadId:item.id||usageState.projects[item.projectId]?.threadId||null};
    persistUsage();projectSignature='';scheduleUIRefresh();scheduleProjectApply();
  }
  function observeActiveUse(source,activeId){
    const item=source.find(item=>item.id===activeId);
    if(activeId&&activeId!==observedSelection&&item){observedSelection=activeId;if(document.visibilityState==='visible'&&document.hasFocus()){recordActiveUse(item);markCompletedViewed(activeId);}}
    const history=window.__diyInputHistoryThreadId===activeId?window.__diyInputHistory||[]:[],turn=history.at(-1);
    if(turn&&usageState.userTurns[activeId]!==turn.id){usageState.userTurns[activeId]=turn.id;recordActiveUse(item,Number(turn.time)||Date.now());}
  }
  function onUserSidebarAction(event){
    const row=event.target.closest?.('[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-id]');
    if(row){const nativeId=row.getAttribute('data-app-action-sidebar-thread-id')?.replace(/^local:/,''),id=[...recentThreadAliases].find(([,alias])=>alias.clientThreadId===nativeId)?.[0]||nativeId;recordActiveUse((window.__diySidebarRecent||[]).find(item=>item.id===id)||recentDrafts.get(id)?.item);return;}
    const header=event.target.closest?.('[data-app-action-sidebar-project-row]');if(header)recordActiveUse({projectId:header.getAttribute('data-app-action-sidebar-project-id')});
  }
  function onUsageStorage(event){if(event.key!==USAGE_STATE_KEY||!event.newValue)return;try{const saved=JSON.parse(event.newValue);if(saved.projects&&saved.threads){usageState=saved;projectSignature='';scheduleUIRefresh();}}catch{}}
  document.addEventListener('click',onUserSidebarAction,true);window.addEventListener('storage',onUsageStorage);

  try{enabled=typeof previousEnabled==='boolean'?previousEnabled:localStorage.getItem(STORAGE)!=='off';}catch{}
  const performanceStats={applyCalls:0,uiRefreshes:0,anchorMoves:0,retryScans:0};
  const pluginSelector='.diy-turn-usage,#diy-quickbar-dock,#diy-recent-conversations,#diy-recent-projects,#diy-sidebar-toggle-probe,#diy-enhancement-settings,#diy-input-history-panel,#diy-input-history-expand,#diy-thread-metrics,#diy-thread-metrics-details';
  function pluginMutation(record){
    const own=node=>{const el=node?.nodeType===1?node:node?.parentElement;return !!el?.closest?.(pluginSelector);};
    if(own(record.target))return true;
    const changed=[...record.addedNodes,...record.removedNodes];
    return record.type==='childList'&&changed.length>0&&changed.every(own);
  }
  let projectApplyTimer=null;
  function scheduleProjectApply(){if(!enabled||projectApplyTimer!==null)return;projectApplyTimer=setTimeout(()=>{projectApplyTimer=null;if(!disposed)apply();},200);}
  const styles=new Map(), expanded=new Set(), nativeStates=new Map(), buttons=new Map();
  let stats={projects:0,compact:0};
  let observer=null, applying=false;
  const requestedAll=new WeakSet();
  const compactCSS=document.createElement('style');compactCSS.id='diy-sidebar-compact-css';
  compactCSS.textContent='';
  document.head.append(compactCSS);
  function observe(){const root=document.getElementById('app-shell-sidebar');if(root)observer?.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-expanded','data-app-action-sidebar-project-collapsed','data-app-action-sidebar-thread-title']});}
  function clearMarkers(){for(const n of document.querySelectorAll('[data-diy-latest],[data-diy-show-all],[data-diy-project-open]')){n.removeAttribute('data-diy-latest');n.removeAttribute('data-diy-show-all');n.removeAttribute('data-diy-project-open');}}

  const props=(element,predicate)=>{
    let f=element?.[Object.keys(element).find(k=>k.startsWith('__reactFiber'))];
    for(let i=0;f&&i<45;f=f.return,i++)if(predicate(f.memoizedProps||{}))return f.memoizedProps;
    return null;
  };
  function style(el,key,value){
    if(!el)return;
    if(!styles.has(el))styles.set(el,new Map());
    if(!styles.get(el).has(key))styles.get(el).set(key,[el.style.getPropertyValue(key),el.style.getPropertyPriority(key)]);
    if(el.style.getPropertyValue(key)!==value)el.style.setProperty(key,value,'important');
  }
  function restore(){for(const [el,fields] of styles)for(const [k,[v,p]] of fields){if(v)el.style.setProperty(k,v,p);else el.style.removeProperty(k);}styles.clear();}
  function rowItem(el,boundary){let n=el;while(n.parentElement&&n.parentElement!==boundary){if(n.parentElement.getAttribute('role')==='list')return n;n=n.parentElement;}return el;}
  function stamp(row){
    const id=row.getAttribute('data-app-action-sidebar-thread-id');
    const p=props(row,p=>p.threadSummary)||props(row,p=>p.entry);
    const s=p?.threadSummary||p?.entry?.task||{};
    return Math.max(window.__diySidebarTimes?.[id]||0,Number(s.updatedAt)||0,Number(s.recencyAt)||0);
  }
  function apply(){
    if(!enabled||applying)return;
    performanceStats.applyCalls++;applying=true;observer?.disconnect();
    try {
    const projects=[];
    for(const header of document.querySelectorAll('[data-app-action-sidebar-project-row]')){
      const group=header.closest('div[data-sidebar-project-kind]');
      if(!group)continue;
      const id=header.getAttribute('data-app-action-sidebar-project-id');
      const gp=props(header,p=>p.group?.projectId===id)?.group;
      if(!nativeStates.has(id))nativeStates.set(id,{showAll:null});
      const project={outer:rowItem(group,document.body),latest:usageState.projects[id]?.usedAt||0,id};
      projects.push(project);
    }
    // 每个原生分区独立排序，非项目项保留相对槽位。
    const parents=new Map();for(const p of projects){if(!parents.has(p.outer.parentElement))parents.set(p.outer.parentElement,[]);parents.get(p.outer.parentElement).push(p);}
    for(const [parent,items] of parents){const slots=[...parent.children];const projectNodes=new Set(items.map(i=>i.outer));const indices=slots.map((n,i)=>projectNodes.has(n)?i:-1).filter(i=>i>=0);const sorted=items.sort((a,b)=>b.latest-a.latest);slots.forEach((n,i)=>style(n,'order',String(i)));sorted.forEach((p,i)=>style(p.outer,'order',String(indices[i])));}
    for(const [id,b]of buttons)if(!projects.some(p=>p.id===id)){b.remove();buttons.delete(id);}
    stats={projects:projects.length,compact:projects.filter(p=>!expanded.has(p.id)).length};
    const text=`${L('已开启')} · ${stats.projects} ${L('个项目')} · ${L('最近活动排序')}`;if(status.textContent!==text)status.textContent=text;
    for(const el of styles.keys())if(!el.isConnected)styles.delete(el);
    } finally {applying=false;if(enabled)observe();}
  }
  const panel=document.createElement('div');panel.id='diy-sidebar-toggle-probe';panel.style.cssText='position:fixed;right:8px;bottom:8px;z-index:2147483647;font:11px system-ui;';
  const status=document.createElement('div');status.hidden=true;
  const settingsButton=document.createElement('button');settingsButton.type='button';settingsButton.textContent=L('设置');settingsButton.style.cssText='padding:3px 7px;cursor:pointer;border:1px solid #64748b;border-radius:6px;background:var(--diy-soft,Canvas);color:var(--diy-ink,CanvasText);font:11px system-ui;';
  panel.append(settingsButton);document.body.append(panel);
  function updateSettingsButton(){settingsButton.title=L('侧栏增强设置')+'\n'+L('项目排序 ')+(enabled?L('开'):L('关'))+' · '+L('快捷栏 ')+(quickBarEnabled?L('开'):L('关'))+' · '+L('右侧栏 ')+(rightPanelEnabled?L('开'):L('关'))+' · '+L('失败自动重试 ')+(capacityRetryEnabled?L('开'):L('关'));}
  const retryableErrorPattern=/(selected model is at capacity|try a different model|unexpected status\s*503|503\s+service unavailable|auth[_ -]?unavailable|no auth available|server[_ -]?error|service unavailable|model[^\n]{0,80}capacity|模型容量|服务不可用)/i;
  const retryButtonPattern=/(^|\s)(继续(?:生成|运行)?|重试|再试一次|重新尝试|继续|retry|try again|continue|resume|retry request|try again now)(\s|$)/i;
  let capacityRetryObserver=null,capacityRetryScanTimer=null,capacityRetryNextAt=0,capacityRetryLastClick=0,capacityRetrySignature='',capacityRetryAttempt=0;
  function retryIsVisible(el){if(!el||el.hidden||el.getAttribute('aria-hidden')==='true')return false;try{if(typeof el.checkVisibility==='function')return el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});}catch{}const style=getComputedStyle(el),rect=el.getBoundingClientRect();return style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity||1)>0&&rect.width>0&&rect.height>0;}
  function retryMainSurface(){return mainContentSurface()||document.body;}
  function retryButtonLabel(el){return [el.innerText,el.textContent,el.getAttribute('aria-label'),el.getAttribute('title'),el.getAttribute('data-testid')].filter(Boolean).join(' ').replace(/\s+/g,' ').trim();}
  function isRetryActionButton(el){if(el.closest('#diy-sidebar-toggle-probe,#diy-enhancement-settings,#diy-input-history,#diy-input-history-panel,#diy-recent-conversations,#diy-recent-projects'))return false;const text=(el.innerText||el.textContent||'').replace(/\s+/g,' ').trim();const aria=(el.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim();const meta=[aria,el.getAttribute('data-testid')||'',el.getAttribute('title')||''].join(' ');return retryButtonPattern.test(text)||retryButtonPattern.test(aria)||/\b(retry|try again|continue|resume|retry request|try again now)\b/i.test(meta);}
  function findCapacityRetryButton(root){return [...root.querySelectorAll('button,[role="button"]')].find(el=>retryIsVisible(el)&&!el.disabled&&el.getAttribute('aria-disabled')!=='true'&&isRetryActionButton(el));}
  function activeRetryDraft(root){const row=document.querySelector('[data-app-action-sidebar-thread-active="true"]'),title=(row?.getAttribute('data-app-action-sidebar-thread-title')||'').replace(/\s+/g,' ').trim(),id=row?.getAttribute('data-app-action-sidebar-thread-id')||'';return {row,title,id,isErrorTitle:!!title&&retryableErrorPattern.test(title),isDraft:id.includes('client-new-thread')};}
  function findNativeResumeAction(){const composer=visibleComposer();let element=composer?.parentElement;for(let depth=0;element&&depth<10;depth++,element=element.parentElement){const key=Object.keys(element).find(name=>name.startsWith('__reactFiber'));if(!key)continue;for(let fiber=element[key];fiber;fiber=fiber.return){const props=fiber.memoizedProps;if(typeof props?.onResume==='function'&&props.submitButtonMode==='stop'&&props.hasMessageContent===false&&props.isResumePending!==true)return props.onResume;}}return null;}
  function capacityRetryTick(){
    if(!capacityRetryEnabled||disposed)return;
    performanceStats.retryScans++;
    const root=retryMainSurface(),text=(root?.textContent||'').replace(/\s+/g,' '),draft=activeRetryDraft(root);
    if(!retryableErrorPattern.test(text)&&!draft.isErrorTitle){capacityRetrySignature='';capacityRetryAttempt=0;capacityRetryNextAt=0;return;}
    const button=findCapacityRetryButton(root),resume=draft.isErrorTitle?findNativeResumeAction():null;
    if(!button&&!resume)return;
    const active=draft.id||location.pathname;
    const matched=draft.isErrorTitle?'active-title:'+draft.title:(text.match(/selected model is at capacity[^\n]{0,180}|unexpected status\s*503[^\n]{0,240}|503\s+service unavailable[^\n]{0,240}|auth[_ -]?unavailable[^\n]{0,180}|no auth available[^\n]{0,180}|server[_ -]?error[^\n]{0,180}|服务不可用[^\n]{0,120}|模型容量[^\n]{0,120}/i)?.[0]||'retryable-error');
    const signature=active+'|'+matched.toLowerCase().slice(0,260);
    const now=Date.now();
    if(signature!==capacityRetrySignature){capacityRetrySignature=signature;capacityRetryAttempt=0;capacityRetryNextAt=now+350;}
    if(now<capacityRetryNextAt||now-capacityRetryLastClick<2000)return;
    capacityRetryLastClick=now;capacityRetryAttempt+=1;capacityRetryNextAt=now+10000;
    try{if(button){button.focus({preventScroll:true});button.click();}else resume();}catch{try{if(button)button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));else resume();}catch{}}
  }
  function queueCapacityRetryScan(delay=1000){if(!capacityRetryEnabled||capacityRetryScanTimer!==null)return;capacityRetryScanTimer=setTimeout(()=>{capacityRetryScanTimer=null;capacityRetryTick();},delay);}
  function setCapacityRetryEnabled(value){
    capacityRetryEnabled=!!value;try{localStorage.setItem('diy-capacity-auto-retry',capacityRetryEnabled?'on':'off');}catch{}
    if(capacityRetryTimer){clearInterval(capacityRetryTimer);capacityRetryTimer=null;}
    if(capacityRetryScanTimer!==null){clearTimeout(capacityRetryScanTimer);capacityRetryScanTimer=null;}
    if(capacityRetryObserver){capacityRetryObserver.disconnect();capacityRetryObserver=null;}
    capacityRetrySignature='';capacityRetryAttempt=0;capacityRetryNextAt=0;
    if(capacityRetryEnabled){
      capacityRetryTimer=setInterval(capacityRetryTick,10000);
      capacityRetryObserver=new MutationObserver(records=>{if(records.some(record=>!pluginMutation(record)))queueCapacityRetryScan();});
      if(document.body)capacityRetryObserver.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['disabled','aria-disabled','hidden']});
      queueCapacityRetryScan(250);
    }
    updateSettingsButton();
  }
  function setQuickBarEnabled(value){quickBarEnabled=!!value;try{localStorage.setItem('diy-quickbar-enabled',quickBarEnabled?'on':'off');}catch{}recentSignature='';updateSettingsButton();mountPanel();}
  function setRightPanelEnabled(value){rightPanelEnabled=!!value;try{localStorage.setItem('diy-rightpanel-enabled',rightPanelEnabled?'on':'off');}catch{}historySignature='';updateSettingsButton();mountPanel();}
  function setAllowDismissedReturn(value){allowDismissedReturn=!!value;try{localStorage.setItem('diy-dismissed-recent-return-on-update',allowDismissedReturn?'on':'off');}catch{}updateSettingsButton();}
  compactCSS.textContent+='.diy-settings-checkbox{-webkit-appearance:none;appearance:none;box-sizing:border-box;flex:0 0 16px;width:16px;height:16px;margin:0;border:1px solid #7b8491;border-radius:3px;background:transparent;cursor:pointer;}.diy-settings-checkbox:checked{border-color:#3b82f6;background-color:#3b82f6;background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 16 16%27%3E%3Cpath d=%27M3 8l3 3 7-7%27 fill=%27none%27 stroke=%27%23fff%27 stroke-width=%272%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E");background-position:center;background-repeat:no-repeat;background-size:12px 12px;}.diy-settings-checkbox:focus-visible{outline:2px solid #60a5fa;outline-offset:2px;}.diy-output-panel-right-bridge{overflow-x:visible!important;overflow-y:clip!important;}.diy-output-panel-right-portal{translate:var(--diy-output-panel-shift) 0!important;}';
  function settingRow(label,checked){const row=document.createElement('label');row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:pointer;';const text=document.createElement('span');text.textContent=L(label);text.style.cssText='min-width:0;flex:1 1 auto;overflow-wrap:anywhere;';const input=document.createElement('input');input.type='checkbox';input.className='diy-settings-checkbox';input.checked=checked;row.append(text,input);return {row,input,text};}
  function settingSelectRow(label,value,options){const row=document.createElement('label');row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;';const text=document.createElement('span');text.textContent=L(label);const select=document.createElement('select');select.style.cssText='max-width:145px;box-sizing:border-box;padding:4px 6px;background:#151515;color:#eee;border:1px solid #555;border-radius:5px;font:inherit;';for(const [optionValue,optionLabel]of options){const option=document.createElement('option');option.value=optionValue;option.dataset.label=optionLabel;option.textContent=L(optionLabel);select.append(option);}select.value=value;row.append(text,select);return {row,text,select};}
  function openingSettings() {
    const info = window.__diyOpeningInfo;
    const section = document.createElement('details');
    section.id = 'diy-opening-settings';
    if (!info) return section;
    const summary = document.createElement('summary');
    const body = document.createElement('div');
    section.append(summary, body);
    const inputs = {};
    const translate = [];
    function row(key, label, choices) {
      const control = choices ? settingSelectRow(label, info.settings[key], choices) : settingRow(label, info.settings[key]);
      const input = control.input || control.select;
      input.name = key;
      inputs[key] = input;
      input.onchange = () => submit('save');
      translate.push(() => {
        control.text.textContent = L(label);
        if (choices?.length) for (const option of input.options) option.textContent = L(option.dataset.label);
      });
      body.append(control.row);
      return control.row;
    }
    function button(label, action) {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'diy-action';
      element.dataset.action = action;
      element.onclick = () => submit(action);
      translate.push(() => element.textContent = L(label));
      return element;
    }
    row('enabled','启动动画');
    row('video','选择视频',[]);
    const video = inputs.video;
    const folderHint = document.createElement('span');
    folderHint.id = 'diy-video-folder-hint';
    folderHint.style.cssText = 'color:var(--diy-muted);margin-top:-5px;overflow-wrap:anywhere;user-select:text;';
    video.setAttribute('aria-describedby', folderHint.id);
    body.append(folderHint);
    let listKey = '';
    row('policy','播放策略',[['ready','加载完成后淡出'],['finish','播放完毕后淡出']]);
    const volumeRow = document.createElement('label');
    const volumeLabel = document.createElement('span');
    const volume = document.createElement('input');
    const level = document.createElement('output');
    volume.type = 'range';
    volume.min = 0;
    volume.max = 100;
    volume.oninput = () => level.textContent = volume.value + '%';
    volume.onchange = () => submit('save');
    volumeRow.append(volumeLabel,volume,level);
    body.append(volumeRow);
    row('coldOnly','仅冷启动播放');
    row('clickSkip','允许点击跳过');
    const status = document.createElement('span');
    status.setAttribute('role','status');
    const actions = document.createElement('div');
    const preview = button('预览动画','preview');
    const reset = button('恢复默认','reset');
    actions.append(preview,reset);
    body.append(status,actions);
    function submit(action) {
      const settings = {volume:Number(volume.value)};
      for (const [key,input] of Object.entries(inputs)) {
        settings[key] = input.type === 'checkbox' ? input.checked : input.value;
      }
      window.__diyOpeningRequest = {action, settings};
      refresh();
    }
    function refresh() {
      if (!section.isConnected) return;
      const {files,settings,defaults,status:result} = window.__diyOpeningInfo;
      const request = window.__diyOpeningRequest;
      const state = request?.action === 'reset' ? defaults : request?.settings || settings;
      const key = JSON.stringify([uiLanguage,files]);
      if (key !== listKey) {
        listKey = key;
        video.replaceChildren();
        for (const name of files) {
          const option = new Option(name, name);
          option.title = name;
          video.add(option);
        }
        if (!files.length) video.add(new Option(L('视频文件夹为空'), ''));
        video.disabled = !files.length;
      }
      for (const [key,input] of Object.entries(inputs)) {
        if (input.type === 'checkbox') input.checked = state[key];
        else if (input.value !== state[key]) input.value = state[key];
      }
      if (!volume.matches(':active')) volume.value = state.volume;
      volume.oninput();
      video.title = video.value;
      const busy = result === 'playing' || request?.action === 'preview';
      preview.disabled = busy || !video.value;
      reset.disabled = busy;
      status.textContent = request ? L('正在应用…') : result === 'error' ? L('设置或播放失败') : '';
      status.hidden = !status.textContent;
    }
    section.refreshLabels = () => {
      summary.textContent = L('开屏动画设置');
      volumeLabel.textContent = L('动画音量');
      folderHint.textContent = L('安装目录') + '\\videos  ·  MP4 / WMV';
      translate.forEach(update => update());
      refresh();
    };
    window.__diyRefreshOpening = refresh;
    return section;
  }
  function refreshUpdateBadge() {
    const badge = settingsVersionBadge;
    if (!badge || !badge.isConnected) return;
    const info = window.__diyUpdateInfo || {currentVersion:VERSION,status:'idle',available:false};
    const current = info.currentVersion || VERSION;
    const latest = info.latestVersion || '';
    const busy = ['checking','downloading','extracting','installing','restarting'].includes(info.status);
    const available = !!info.available || info.status === 'available';
    const en = uiLanguage === 'en';
    let title;
    if (busy) {
      const labels = {
        checking:en ? 'Checking for updates' : '正在检查更新',
        downloading:en ? 'Downloading update' : '正在下载更新',
        extracting:en ? 'Extracting update' : '正在解压更新',
        installing:en ? 'Installing update and restarting the plugin' : '正在安装并重启插件',
        restarting:en ? 'Restarting the plugin' : '正在重启插件'
      };
      title = labels[info.status];
    } else if (available) {
      title = en ? `v${latest} is available. Click to update automatically.` : `发现 v${latest}，点击自动更新`;
    } else if (info.status === 'error') {
      title = en ? 'Update check failed. Click to retry.' : '检查更新失败，点击重试';
    } else {
      title = en ? `Current version v${current}. Click to check for updates.` : `当前版本 v${current}，点击检查更新`;
    }
    badge.textContent = 'v' + current;
    badge.classList.toggle('has-update', available && !busy);
    badge.classList.toggle('is-busy', busy);
    badge.disabled = busy;
    badge.title = title;
    badge.setAttribute('aria-label', title);
    badge.dataset.updateStatus = info.status || 'idle';
  }
  function requestUpdateCheck() {
    const info = window.__diyUpdateInfo || {status:'idle',available:false};
    if (['checking','downloading','extracting','installing','restarting'].includes(info.status)) return;
    const action = info.available ? 'install' : 'check';
    window.__diyUpdateRequest = {action, version:info.latestVersion || null};
    window.__diyUpdateInfo = {...info, status:action === 'install' ? 'downloading' : 'checking'};
    refreshUpdateBadge();
  }
  settingsButton.onclick=()=>{
    const existing=document.getElementById('diy-enhancement-settings');if(existing){existing.remove();settingsFormRefresh=null;settingsVersionBadge=null;return;}
    const form=document.createElement('section');form.setAttribute('role','dialog');form.id='diy-enhancement-settings';form.style.cssText='position:fixed;right:8px;bottom:42px;z-index:2147483647;width:310px;padding:12px;display:flex;flex-direction:column;gap:9px;background:var(--diy-surface,Canvas);color:var(--diy-ink,CanvasText);border:1px solid var(--diy-rule);border-radius:8px;box-shadow:0 8px 30px #0008;font:12px system-ui;';
    const title=document.createElement('strong');
    const header=document.createElement('div');header.className='diy-settings-header';
    const versionBadge=document.createElement('button');versionBadge.type='button';versionBadge.className='diy-version-badge';versionBadge.onclick=requestUpdateCheck;
    settingsVersionBadge=versionBadge;header.append(title,versionBadge);
    const position = settingSelectRow('统计栏位置', metricsPosition, metricsPositions);
    position.select.id = 'diy-metrics-position';
    position.select.addEventListener('change', () => {
      metricsPosition = position.select.value;
      try { localStorage.setItem(metricsPositionKey, metricsPosition); } catch {}
      mountMetricsHeader();
    });
    const projectSort=settingRow('项目按最近主动使用排序',enabled),quick=settingRow('输入框下方快捷会话栏',quickBarEnabled),right=settingRow('右侧当前会话历史提问',rightPanelEnabled),allowReturn=settingRow('移除的会话再次活动后回到快捷栏',allowDismissedReturn),capacityRetry=settingRow('失败会话每 10 秒自动重试',capacityRetryEnabled),language=settingSelectRow('界面语言',uiLanguagePreference,[['auto','跟随 Codex'],['zh','简体中文'],['en','English']]);
    const separator=document.createElement('div');separator.style.cssText='height:1px;background:var(--diy-rule);margin:2px 0;';
    let messageKey='';const message=document.createElement('div');message.setAttribute('role','status');message.hidden=true;
    const actions=document.createElement('div');actions.style.cssText='display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;';
    const restoreDismissed=document.createElement('button');restoreDismissed.type='button';restoreDismissed.onclick=()=>{dismissedRecent.clear();dismissedAt={};try{localStorage.setItem('diy-dismissed-recent-conversations','[]');localStorage.setItem('diy-dismissed-recent-at','{}');}catch{}recentSignature='';message.hidden=false;messageKey='已恢复全部手动移除的会话。';message.textContent=L(messageKey);mountPanel();};
    const close=document.createElement('button');close.type='button';close.onclick=()=>{form.remove();settingsFormRefresh=null;settingsVersionBadge=null;settingsButton.focus({preventScroll:true});};
    restoreDismissed.className='diy-action';close.className='diy-action diy-close';
    const refreshLabels=()=>{title.textContent=L('侧栏增强设置');projectSort.text.textContent=L('项目按最近主动使用排序');quick.text.textContent=L('输入框下方快捷会话栏');right.text.textContent=L('右侧当前会话历史提问');allowReturn.text.textContent=L('移除的会话再次活动后回到快捷栏');capacityRetry.text.textContent=L('失败会话每 10 秒自动重试');language.text.textContent=L('界面语言');language.select.setAttribute('aria-label',L('界面语言'));for(const option of language.select.options)option.textContent=L(option.dataset.label);message.textContent=L(messageKey);form.setAttribute('aria-label',title.textContent);restoreDismissed.textContent=L('恢复已移除会话');close.textContent=L('关闭');};
    projectSort.input.addEventListener('change',()=>setEnabled(projectSort.input.checked));
    quick.input.addEventListener('change',()=>setQuickBarEnabled(quick.input.checked));
    right.input.addEventListener('change',()=>setRightPanelEnabled(right.input.checked));
    allowReturn.input.addEventListener('change',()=>setAllowDismissedReturn(allowReturn.input.checked));
    capacityRetry.input.addEventListener('change',()=>setCapacityRetryEnabled(capacityRetry.input.checked));
    language.select.addEventListener('change',()=>setUiLanguagePreference(language.select.value));
    actions.append(restoreDismissed,close);
    const opening = openingSettings();
    form.append(header,language.row,position.row,projectSort.row,quick.row,right.row,allowReturn.row,capacityRetry.row,opening,separator,message,actions);
    document.body.append(form);
    settingsFormRefresh = () => {
      refreshLabels();
      opening.refreshLabels?.();
      position.text.textContent = L('统计栏位置');
      for (const option of position.select.options) option.textContent = L(option.dataset.label);
      refreshUpdateBadge();
    };
    settingsFormRefresh();
  };
  updateSettingsButton();
  function setUiLanguagePreference(value){if(!['auto','zh','en'].includes(value))return;uiLanguagePreference=value;try{localStorage.setItem(UI_LANGUAGE_KEY,value);}catch{}const previous=uiLanguage;uiLanguage=detectUiLanguage();if(previous===uiLanguage){settingsFormRefresh?.();return;}settingsButton.textContent=L('设置');updateSettingsButton();status.textContent=`${L('已开启')} · ${stats.projects} ${L('个项目')} · ${L('最近活动排序')}`;recentBar.setAttribute('aria-label',L('快捷会话'));recentProjectsSection.setAttribute('aria-label',L('最近项目'));recentProjectsTitle.textContent=L('最近项目');historyPanel.setAttribute('aria-label',L('当前会话历史提问'));historyContainer.setAttribute('aria-label',L('当前会话历史提问'));historyResizeHandle.setAttribute('aria-label',L('拖拽调整右侧会话栏宽度'));historyExpandButton.textContent=L('历史');historyExpandButton.title=L('展开右侧历史提问');historyExpandButton.setAttribute('aria-label',L('展开右侧历史提问'));historyCollapseButton.title=L(historyCollapsed?'展开历史提问栏':'收起历史提问栏');historyCollapseButton.setAttribute('aria-label',historyCollapseButton.title);recentSignature='';projectSignature='';historySignature='';closeRecentMenu();mountPanel();renderThreadMetrics();settingsFormRefresh?.();}
  const recentBar=document.createElement('div');recentBar.id='diy-recent-conversations';
  recentBar.setAttribute('aria-label',L('快捷会话'));recentBar.style.cssText='position:relative;display:block;width:100%;max-width:100%;box-sizing:border-box;margin-top:5px;padding-bottom:3px;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:thin;';
  const recentDock=document.createElement('div');recentDock.id='diy-quickbar-dock';recentDock.style.cssText='position:relative;display:flex;align-items:flex-start;gap:5px;width:100%;min-width:0;margin-top:5px;';
  recentBar.style.marginTop='0';recentBar.style.flex='1 1 0';recentBar.style.minWidth='0';recentDock.append(recentBar);
  const recentMoreButton=document.createElement('button');recentMoreButton.type='button';recentMoreButton.id='diy-quickbar-more-button';recentMoreButton.hidden=true;recentMoreButton.setAttribute('aria-haspopup','dialog');recentMoreButton.setAttribute('aria-expanded','false');recentMoreButton.style.cssText='flex:0 0 auto;align-self:flex-start;box-sizing:border-box;height:51px;min-width:58px;max-width:78px;padding:5px 7px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:6px;background:transparent;color:inherit;cursor:pointer;font:11px system-ui;';recentMoreButton.onclick=()=>{if(moreMenuState)closeRecentMenu();else openMoreMenu();};recentDock.append(recentMoreButton);
  const recentTrack=document.createElement('div');recentTrack.style.cssText='position:relative;height:51px;';recentBar.append(recentTrack);
  const RECENT_WIDTH=150,RECENT_GAP=5,RECENT_STRIDE=RECENT_WIDTH+RECENT_GAP;
  let recentItems=[],recentRange='',recentRenderFrame=0;
  function updateRecentButton(button,item,index){
    button.dataset.recentThreadId=item.id;button.dataset.quickGroup=item.running?'running':item.completed&&!item.viewed?'unread':item.failed?'error':item.unknown?'unknown':'viewed';button.dataset.runtimeState=item.state||'unknown';
    const nextTitle=item.project+' · '+item.title+' · '+stateLabel(item)+(item.active?L(' · 当前活动会话'):'');if(button.title!==nextTitle)button.title=nextTitle;
    button.style.left=(index*RECENT_STRIDE)+'px';
    button.style.borderColor=item.running?'color-mix(in srgb,#3b82f6 65%,transparent)':item.completed&&!item.viewed?'color-mix(in srgb,#f59e0b 75%,transparent)':item.failed?'color-mix(in srgb,#ef4444 75%,transparent)':item.unknown?'color-mix(in srgb,#94a3b8 40%,transparent)':'color-mix(in srgb,#22c55e 45%,transparent)';
    if(item.completed)button.dataset.completionViewed=String(item.viewed);else delete button.dataset.completionViewed;
    if(item.active){
      // Selection is independent of runtime/completion state; keep the state hue.
      const tint=item.running?'96,165,250':item.completed&&!item.viewed?'251,191,36':item.failed?'248,113,113':item.unknown?'148,163,184':'74,222,128';
      const glow=item.running?'59,130,246':item.completed&&!item.viewed?'245,158,11':item.failed?'239,68,68':item.unknown?'100,116,139':'34,197,94';
      const edge=item.running?'147,197,253':item.completed&&!item.viewed?'252,211,77':item.failed?'252,165,165':item.unknown?'203,213,225':'134,239,172';
      button.dataset.activeSession='true';button.setAttribute('aria-current','true');
      button.style.background='linear-gradient(145deg,rgba(255,255,255,.27),rgba('+tint+',.18) 52%,rgba('+glow+',.12))';
      button.style.backdropFilter='blur(8px) saturate(155%)';button.style.webkitBackdropFilter='blur(8px) saturate(155%)';
      button.style.borderColor='rgba('+edge+',.88)';
      button.style.boxShadow='inset 0 1px 0 rgba(255,255,255,.52),inset 0 0 0 1px rgba(255,255,255,.09),0 0 9px rgba('+glow+',.16)';
    }else{delete button.dataset.activeSession;button.removeAttribute('aria-current');button.style.background='transparent';button.style.backdropFilter='';button.style.webkitBackdropFilter='';button.style.boxShadow='';}
    const project=button.querySelector('[data-recent-project]'),title=button.querySelector('[data-recent-title]'),top=project?.parentElement;
    if(project){project.style.flex='1';project.style.minWidth='0';}if(top)top.style.paddingRight='15px';
    if(project&&project.textContent!==item.project)project.textContent=item.project;if(title&&title.textContent!==item.title)title.textContent=item.title;
    let indicator=top?.querySelector('.diy-runtime-indicator');
    if(item.running&&!indicator){indicator=document.createElement('span');indicator.className='diy-runtime-indicator';indicator.setAttribute('role','status');top.append(indicator);}
    if(item.running&&indicator)indicator.setAttribute('aria-label',L('正在运行'));else if(!item.running)indicator?.remove();
    let mark=top?.querySelector('.diy-status-mark');if((item.failed||item.unknown)&&!mark){mark=document.createElement('span');mark.className='diy-status-mark';mark.style.cssText='flex:0 0 auto;font:700 10px system-ui;';top?.append(mark);}if(mark){if(item.failed||item.unknown){mark.textContent=item.failed?'!':'?';mark.style.color=item.failed?'#f87171':'#94a3b8';mark.title=stateLabel(item);mark.setAttribute('aria-label',mark.title);}else mark.remove();}
  }
  function makeRecentButton(item,index){
    const button=document.createElement('button');button.type='button';
    button.style.cssText='position:absolute;left:0;top:0;box-sizing:border-box;width:'+RECENT_WIDTH+'px;height:51px;min-width:0;text-align:left;padding:5px 7px;border:1px solid color-mix(in srgb,currentColor 14%,transparent);border-radius:6px;background:transparent;color:inherit;cursor:pointer;';
    const project=document.createElement('div');project.dataset.recentProject='';project.style.cssText='font:10px system-ui;opacity:.6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    const title=document.createElement('div');title.dataset.recentTitle='';title.style.cssText='font:12px system-ui;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    const top=document.createElement('div');top.style.cssText='display:flex;align-items:center;gap:4px;min-width:0;';top.append(project);button.append(top,title);
    button.onclick=()=>{const current=recentItems.find(entry=>entry.id===button.dataset.recentThreadId);if(current)openRecent(current);};
    button.oncontextmenu=event=>{const current=recentItems.find(entry=>entry.id===button.dataset.recentThreadId);if(current)showRecentMenu(event,current);};
    updateRecentButton(button,item,index);return button;
  }
  function removeQuickItem(item){
    if(!item?.id)return;dismissedRecent.add(item.id);dismissedAt[item.id]=Math.max(Date.now(),usageState.threads[item.id]?.usedAt||0);saveDismissed();closeRecentMenu();recentSignature='';mountPanel();
  }
  function makeQuickRemoveButton(item){
    const button=document.createElement('button');button.type='button';button.dataset.diyQuickRemoveId=item.id;button.textContent='×';button.style.cssText='position:absolute;top:1px;z-index:2;box-sizing:border-box;width:20px;height:20px;padding:0;border:0;border-radius:4px;background:transparent;color:inherit;opacity:.45;cursor:pointer;font:15px system-ui;line-height:20px;';button.onmouseenter=()=>button.style.opacity='1';button.onmouseleave=()=>button.style.opacity='.45';button.onclick=event=>{event.preventDefault();event.stopPropagation();const current=allQuickItems.find(entry=>entry.id===button.dataset.diyQuickRemoveId);if(current)removeQuickItem(current);};return button;
  }
  function renderRecentWindow(force=false){
    const cards=new Map([...recentTrack.querySelectorAll(':scope > [data-recent-thread-id]')].map(button=>[button.dataset.recentThreadId,button])),removes=new Map([...recentTrack.querySelectorAll(':scope > [data-diy-quick-remove-id]')].map(button=>[button.dataset.diyQuickRemoveId,button])),keep=new Set(recentItems.map(item=>item.id));
    for(const [id,button]of cards)if(!keep.has(id))button.remove();for(const [id,button]of removes)if(!keep.has(id))button.remove();
    recentItems.forEach((item,index)=>{let button=cards.get(item.id);if(!button){button=makeRecentButton(item,index);recentTrack.append(button);}else updateRecentButton(button,item,index);button.style.transition='none';if(recentTrack.children[index]!==button)recentTrack.insertBefore(button,recentTrack.children[index]||null);});
    recentItems.forEach((item,index)=>{const remove=removes.get(item.id)||makeQuickRemoveButton(item);remove.style.left=(index*RECENT_STRIDE+RECENT_WIDTH-21)+'px';remove.title=L('从快捷栏移除')+' · '+item.title;remove.setAttribute('aria-label',remove.title);if(remove.parentElement!==recentTrack)recentTrack.append(remove);});
  }
  function onRecentBarScroll(){if(recentRenderFrame)return;recentRenderFrame=requestAnimationFrame(()=>{recentRenderFrame=0;renderRecentWindow();});}
  function onRecentBarWheel(event){
    if(recentBar.scrollWidth<=recentBar.clientWidth||!event.deltaY)return;
    event.preventDefault();recentBar.scrollLeft+=event.deltaY;renderRecentWindow();
  }
  recentBar.addEventListener('scroll',onRecentBarScroll,{passive:true});
  recentBar.addEventListener('wheel',onRecentBarWheel,{passive:false});
  const metricsButton = document.createElement('div');
  metricsButton.setAttribute('role','group');
  metricsButton.id = 'diy-thread-metrics';
  const metricsDetails = document.createElement('section');
  metricsDetails.id = 'diy-thread-metrics-details';
  metricsDetails.popover = 'auto';
  document.body.append(metricsDetails);
  let lastMeterTrigger=null;
  metricsDetails.setAttribute('aria-labelledby','diy-metrics-heading');
  metricsDetails.innerHTML = `
    <header><strong id="diy-metrics-heading"></strong><button class="meter-close" type="button">×</button></header>
    <div id="diy-metrics-remote-note" class="meter-remote-note" role="status" hidden></div>
    <div class="meter-hero"><div class="meter-label" data-label="total"></div><div class="meter-number"><b data-value="total"></b><small>Token</small></div>
    </div>
    <section class="meter-section"><table class="meter-breakdown"><thead><tr><th scope="col" data-label="breakdown"></th><th scope="col" data-label="session"></th><th scope="col" data-label="request"></th></tr></thead><tbody>
      <tr><th scope="row" data-label="allTokens"></th><td data-value="total"></td><td data-value="lastTotal"></td></tr>
      <tr><th scope="row" data-label="input"></th><td data-value="input"></td><td data-value="lastInput"></td></tr>
      <tr class="meter-sub"><th scope="row" data-label="read"></th><td data-value="read"></td><td data-value="lastRead"></td></tr>
      <tr class="meter-sub"><th scope="row" data-label="uncached"></th><td data-value="uncached"></td><td data-value="lastUncached"></td></tr>
      <tr><th scope="row" data-label="output"></th><td data-value="output"></td><td data-value="lastOutput"></td></tr>
      <tr><th scope="row" data-label="reasoning"></th><td data-value="reasoning"></td><td data-value="lastReasoning"></td></tr>
    </tbody></table></section>
    <section class="meter-section"><div class="meter-line"><b data-label="cache"></b><strong data-value="cachePct"></strong></div><div class="meter-track"><i data-fill="cache"></i></div><small data-value="cacheCount"></small></section>
    <section class="meter-section"><div class="meter-line"><b data-label="speed"></b><strong data-value="speed"></strong></div><small data-value="timing"></small></section>
    <section class="meter-section"><div class="meter-line"><b data-label="context"></b><strong data-value="contextPct"></strong></div><div class="meter-track"><i data-fill="context"></i></div><small data-value="context"></small></section>`;
  const closeMetrics = metricsDetails.querySelector('.meter-close');
  const remoteMetricsNote = metricsDetails.querySelector('#diy-metrics-remote-note');
  closeMetrics.onclick = () => { metricsDetails.hidePopover(); lastMeterTrigger?.focus({preventScroll:true}); };
  const cells = [...metricsDetails.querySelectorAll('[data-label],[data-value]')];
  const meterFills=Object.fromEntries([...metricsDetails.querySelectorAll('[data-fill]')].map(n=>[n.dataset.fill,n]));
  const types = ['context','speed','total','cost'];
  const meterPages={context:'overview',speed:'timing',total:'history',cost:'cost'};
  for (const type of types) {
    const pill = document.createElement('button');
    pill.type='button';pill.dataset.meter=type;
    pill.setAttribute('aria-controls',metricsDetails.id);pill.setAttribute('aria-haspopup','dialog');
    pill.onclick=()=>{
      lastMeterTrigger=pill;
      const page=meterPages[type];
      if(metricsDetails.matches(':popover-open')&&metricsDetails.dataset.dashboardPage===page){metricsDetails.hidePopover();return;}
      if(!metricsDetails.matches(':popover-open'))metricsDetails.showPopover({source:pill});
      dashboardView?.open(page);positionOpenMetrics();
    };
    pill.className = 'meter-pill';
    const icon = document.createElement('i');
    icon.className = 'meter-icon meter-'+type;
    icon.setAttribute('aria-hidden','true');
    pill.append(icon, document.createElement('b'));
    metricsButton.append(pill);
  }
  const buildDashboard = /* embedded dashboard */ null;
  const dashboardView = buildDashboard?.({panel:metricsDetails,language:()=>uiLanguage,question:historyQuestion,
    onCost(value,label){
      const pill=metricsButton.querySelector('[data-meter="cost"]');
      if(pill.lastElementChild.textContent!==value)pill.lastElementChild.textContent=value;
      pill.setAttribute('aria-label',label);
    },
    jump:item=>focusHistoryTurn(item,document.createElement('div'))});
  metricsDetails.insertBefore(remoteMetricsNote,metricsDetails.children[1]||null);
  compactCSS.textContent += `/* dashboard styles */`;
  function mountMetricsHeader(){
    const threadId = currentHistoryThreadId();
    const toolbar = threadId && [...document.querySelectorAll('[data-app-shell-header-toolbar]')]
      .find(el => liveContentElement(el) && el.querySelector('[data-thread-summary-panel-toggle],.conversation-header-control'));
    if (toolbar) dashboardView?.syncFooters(mainContentSurface(), threadId);
    if (!toolbar || metricsPosition === 'hidden') {
      if (metricsDetails.matches(':popover-open')) metricsDetails.hidePopover();
      metricsButton.remove();
      return;
    }
    // The generic header control also matches the title on recent Codex builds.
    const first = toolbar.querySelector(':scope > :not(#diy-thread-metrics)');
    const actions = toolbar.querySelector(':scope > :is([data-thread-summary-panel-toggle], :has([data-thread-summary-panel-toggle]))');
    const rightAnchor = actions === first ? null : actions;
    const anchor = metricsPosition === 'left' ? first : rightAnchor;
    if (metricsButton.parentElement !== toolbar || metricsButton.nextElementSibling !== anchor) {
      toolbar.insertBefore(metricsButton, anchor);
    }
    renderThreadMetrics();
    positionOpenMetrics();
  }
  function positionMetrics(box) {
    const anchor = metricsButton.getBoundingClientRect();
    const width = box.getBoundingClientRect().width;
    const preferred = metricsPosition === 'left' ? anchor.left : anchor.right - width;
    box.style.left='clamp(6px,'+preferred+'px,calc(100vw - min(570px, 100vw - 16px) - 6px))';
    box.style.top = Math.max(4,anchor.bottom+6)+'px';
    box.style.bottom='auto';
    box.style.maxHeight = Math.max(48,innerHeight-anchor.bottom-14)+'px';
  }
  const positionOpenMetrics = () => {
    if (metricsDetails.matches(':popover-open')) positionMetrics(metricsDetails);
  };
  const metricsObserver = new ResizeObserver(positionOpenMetrics);
  metricsObserver.observe(metricsButton);
  metricsObserver.observe(document.documentElement);
  window.addEventListener('resize',positionOpenMetrics);window.addEventListener('resize',positionMoreMenu);
  metricsDetails.addEventListener('toggle',positionOpenMetrics);
  compactCSS.textContent += `
    #diy-thread-metrics,#diy-thread-metrics-details {
      --meter-accent:var(--codex-theme-accent-color,var(--color-accent,Highlight));
      --meter-ink:var(--color-text-primary-surface,CanvasText);--meter-muted:color-mix(in srgb,var(--meter-ink) 65%,transparent);
      --meter-rule:color-mix(in srgb,var(--meter-ink) 12%,transparent);
      color:var(--meter-ink);font-family:inherit;font-variant-numeric:tabular-nums;box-sizing:border-box;
    }
    #diy-thread-metrics { display:flex;align-items:center;justify-content:space-evenly;flex:1 1 auto;flex-wrap:wrap;gap:2px 5px;padding:3px 5px;min-width:0;min-height:29px;cursor:pointer;border:1px solid var(--meter-rule);border-radius:8px;background:color-mix(in srgb,var(--meter-ink) 3%,transparent);font-size:11px; }
    .meter-pill { display:inline-flex;align-items:center;gap:5px;white-space:nowrap;padding:2px; }
    .meter-pill b {font-weight:590;}
    .meter-icon {width:12px;height:12px;display:inline-block;flex:none;background:var(--meter-accent);}
    .meter-total {background:#9477e2;clip-path:polygon(0 67%,22% 67%,22% 100%,0 100%,0 67%,39% 67%,39% 36%,61% 36%,61% 100%,39% 100%,39% 67%,79% 67%,79% 5%,100% 5%,100% 100%,79% 100%,79% 67%);}
    .meter-speed {background:#df8935;clip-path:polygon(56% 0,13% 58%,45% 58%,35% 100%,89% 38%,55% 38%,68% 0);}
    .meter-cache {background:conic-gradient(var(--meter-accent) var(--meter-cache,0%),var(--meter-rule) 0);border-radius:50%;mask:radial-gradient(circle,transparent 42%,black 48%);}
    #diy-thread-metrics:focus-visible,#diy-thread-metrics-details button:focus-visible {outline:2px solid var(--meter-accent);outline-offset:2px;}
    #diy-thread-metrics-details {position:fixed;inset:auto;margin:0;padding:13px 15px;background:var(--color-background,Canvas);border:1px solid var(--meter-rule);border-radius:14px;box-shadow:0 10px 36px #0002,0 2px 7px #0001;overflow:auto;}
    #diy-thread-metrics-details {width:min(328px,calc(100vw - 12px));font-size:12px;line-height:1.45;}
    #diy-thread-metrics-details header,.meter-line,.meter-number {display:flex;align-items:center;justify-content:space-between;gap:8px;}
    #diy-metrics-heading {font-size:14px;font-weight:650;}
    .meter-close {display:grid;place-items:center;line-height:1;width:25px;height:25px;border:0;border-radius:6px;color:var(--meter-muted);background:transparent;font-size:19px;cursor:pointer;}
    .meter-close:hover {background:var(--meter-rule);}
    .meter-remote-note {margin:9px 0 0;padding:8px 10px;border:1px solid color-mix(in srgb,var(--meter-accent) 24%,var(--meter-rule));border-radius:8px;background:color-mix(in srgb,var(--meter-accent) 7%,transparent);color:var(--meter-muted);font-size:11px;line-height:1.45;}
    .meter-hero {margin:9px 0 3px;padding:12px 14px 10px;border-radius:10px;border:1px solid color-mix(in srgb,var(--meter-accent) 23%,var(--meter-rule));background:linear-gradient(110deg,color-mix(in srgb,var(--meter-accent) 12%,transparent),color-mix(in srgb,var(--meter-accent) 3%,transparent));}
    .meter-label,#diy-thread-metrics-details small {font-size:11px;color:var(--meter-muted);}
    .meter-number {justify-content:start;align-items:baseline;gap:6px;margin:1px 0 8px;}
    .meter-number b {font-size:clamp(20px,5vw,27px);font-weight:650;letter-spacing:-.045em;overflow-wrap:anywhere;}
    .meter-breakdown {width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;}
    .meter-breakdown :is(th,td) {padding:3px 1px;text-align:end;font-weight:500;}
    .meter-breakdown :is(th,td):first-child {text-align:start;}
    .meter-breakdown thead th {padding-bottom:6px;color:var(--meter-muted);font-size:11px;border-bottom:1px solid var(--meter-rule);}
    .meter-breakdown tbody th {font-weight:550;}
    .meter-breakdown .meter-sub :is(th,td) {color:var(--meter-muted);}
    .meter-breakdown .meter-sub th {padding-inline-start:9px;}
    .meter-section {padding:9px 1px 7px;}
    .meter-section+.meter-section {border-top:1px solid var(--meter-rule);}
    .meter-line b {font-weight:550;}.meter-line strong {font-weight:650;}
    .meter-track {height:5px;background:var(--meter-rule);border-radius:8px;overflow:hidden;margin:6px 0 3px;}
    .meter-track i {display:block;height:100%;border-radius:inherit;background:var(--meter-accent);}
    .meter-track i[data-fill=context] {background:color-mix(in srgb,var(--meter-accent) 55%,#8b81d6);}
    #diy-enhancement-settings button:hover {filter:brightness(1.15);}
    #diy-enhancement-settings button:focus-visible {outline:2px solid var(--codex-theme-accent-color,Highlight);outline-offset:2px;}
    #diy-enhancement-settings .diy-action { border:1px solid #68717e; border-radius:6px; background:#34383e; color:white; font:600 12px system-ui; padding:5px 11px; min-height:29px; cursor:pointer; }
    #diy-enhancement-settings .diy-close { background:#28599a; border-color:#5481bd; }
    #diy-enhancement-settings .diy-settings-header { display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:29px; }
    #diy-enhancement-settings .diy-settings-header strong { min-width:0;font-size:13px;font-weight:650; }
    #diy-enhancement-settings .diy-version-badge { position:relative;flex:0 0 auto;min-width:50px;padding:4px 8px;border:1px solid var(--diy-rule);border-radius:999px;background:var(--diy-soft,Canvas);color:var(--diy-ink,CanvasText);font:650 11px/1.2 system-ui;font-variant-numeric:tabular-nums;cursor:pointer; }
    #diy-enhancement-settings .diy-version-badge.has-update { border:2px solid transparent;background:linear-gradient(var(--diy-surface,Canvas),var(--diy-surface,Canvas)) padding-box,conic-gradient(#ff4d8d,#ffb84d,#63e6be,#58a6ff,#a78bfa,#ff4d8d) border-box;box-shadow:0 0 0 1px color-mix(in srgb,var(--diy-surface,Canvas) 65%,transparent),0 0 12px color-mix(in srgb,#58a6ff 38%,transparent);animation:diy-update-ring 2.8s linear infinite; }
    #diy-enhancement-settings .diy-version-badge.is-busy { cursor:wait;opacity:.72; }
    @keyframes diy-update-ring { to { filter:hue-rotate(360deg); } }
    @media (prefers-reduced-motion:reduce) { #diy-enhancement-settings .diy-version-badge.has-update { animation:none; } }`;
  let metricsSignature = '';
  function renderThreadMetrics() {
    const {key:threadId, metrics:m, items} = currentConversationData();
    const signature = [threadId,uiLanguage,items.length,m?.revision,m?.lastRequest?.total_tokens,m?.total?.total_tokens,m?.contextWindow,m?.previous?.output,m?.previous?.durationMs,m?.board?.points?.length,window.__diyPricing?.status,window.__diyPricing?.table?.version].join('|');
    if (signature === metricsSignature) return;
    metricsSignature = signature;
    dashboardView?.update(m,items,threadId,window.__diyPricing);
    const en = uiLanguage === 'en';
    const label = (zh, english) => en ? english : zh;
    const num = value => Number.isFinite(value) ? value.toLocaleString(en?'en-US':'zh-CN') : '—';
    const compact = value => Number.isFinite(value) ? Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(value) : '—';
    const total = m?.total, previous = m?.previous;
    const cache = total?.input_tokens > 0 && Number.isFinite(total.cached_input_tokens)
      ? (100 * total.cached_input_tokens / total.input_tokens).toFixed(1)+'%' : '—';
    const speed = previous?.durationMs > 0 && Number.isFinite(previous.output)
      ? (1000 * previous.output / previous.durationMs).toFixed(1) : '—';
    const title = label('当前会话统计','Conversation statistics');
    let remoteNote='';
    if(m?.remoteUsageUnavailable) remoteNote=label(
      '暂未读到远程 Token 用量。可查看已返回的轮次耗时与工具时间线。',
      'Remote token usage is unavailable. Turn timing and tool events are shown when available.');
    else if(m?.remoteUsagePartial) remoteNote=label(
      '请求趋势和参考费用覆盖当前分支记录。继承的历史仅显示可用的轮次和耗时。',
      'Request trends and cost estimates cover the current branch log. Inherited turns show available timing.');
    else if(m?.remote && !m.board?.points.some(point=>point.priceable!==false)) remoteNote=label(
      '当前已取得远程用量摘要。逐请求用量和参考费用等待会话记录。',
      'Remote usage summary is available. Per-request usage and cost require the session log.');
    remoteMetricsNote.hidden = !remoteNote;
    remoteMetricsNote.textContent = remoteNote;
    const names = {total:label('累计用量','Total usage'),input:label('输入','Input'),output:label('输出','Output'),
      breakdown:label('Token 明细','Token breakdown'),session:label('会话累计','Session'),request:label('最近请求','Last request'),allTokens:label('合计','Total'),
      read:label('缓存读取','Cache reads'),uncached:label('未命中缓存','Uncached input'),reasoning:label('推理 Token','Reasoning tokens'),
      speed:label('上轮均速','Last turn speed'),cache:label('缓存命中率','Cached input share'),context:label('最近请求输入 / 窗口','Last request / context window')};
    const ratio = (a,b) => Number.isFinite(a) && b>0 ? 100*a/b : null;
    const last = m?.lastRequest;
    const uncachedInput = usage => Number.isFinite(usage?.input_tokens) && Number.isFinite(usage?.cached_input_tokens)
      && usage.cached_input_tokens <= usage.input_tokens ? usage.input_tokens - usage.cached_input_tokens : null;
    const lastHit = ratio(last?.cached_input_tokens,last?.input_tokens);
    const ctxRatio = ratio(m?.lastRequest?.input_tokens,m?.contextWindow);
    const ctx = ctxRatio===null ? '—' : ctxRatio.toFixed(1)+'%';
    const values = {total:num(total?.total_tokens),input:num(total?.input_tokens),output:num(total?.output_tokens),
      lastTotal:num(last?.total_tokens),lastInput:num(last?.input_tokens),lastOutput:num(last?.output_tokens),
      read:num(total?.cached_input_tokens),lastRead:num(last?.cached_input_tokens),
      uncached:num(uncachedInput(total)),lastUncached:num(uncachedInput(last)),
      reasoning:num(total?.reasoning_output_tokens),lastReasoning:num(last?.reasoning_output_tokens),
      speed:speed+' tok/s', cachePct:cache, contextPct:ctx,
      cacheCount:label('最近请求命中率 ','Last request hit rate ')+(lastHit===null?'—':lastHit.toFixed(1)+'%'),
      timing:num(previous?.output)+' Token / '+(previous?.durationMs>0?(previous.durationMs/1000).toFixed(1)+' s':'—')+label(' · 含工具等待',' · includes waits'),
      context:num(m?.lastRequest?.input_tokens)+' / '+num(m?.contextWindow)+' Token'};
    for (const cell of cells) cell.textContent = cell.dataset.label ? names[cell.dataset.label] : values[cell.dataset.value];
    metricsDetails.querySelector('#diy-metrics-heading').textContent=title;
    closeMetrics.setAttribute('aria-label',label('关闭','Close'));
    for (const [key,percent] of [['cache',ratio(total?.cached_input_tokens,total?.input_tokens)],['context',ctxRatio]]) {
      meterFills[key].style.width=Math.max(0,Math.min(100,percent??0))+'%';
    }
    const short=[compact(last?.input_tokens),values.speed,compact(total?.total_tokens)];
    const meterLabels=[names.context+' '+values.context+' ('+ctx+')',names.speed+' '+values.speed,names.total+' '+short[2]];
    short.forEach((value,index)=>{
      const pill=metricsButton.children[index];
      pill.lastElementChild.textContent=value;
      pill.setAttribute('aria-label',meterLabels[index]);
    });
    metricsButton.style.setProperty('--meter-context',ctx==='—'?'0%':ctx);
    metricsButton.setAttribute('aria-label', title+' · '+meterLabels.join(' · '));
  }
  const historyPanel=document.createElement('section');historyPanel.id='diy-input-history';historyPanel.setAttribute('aria-label',L('当前会话历史提问'));historyPanel.style.cssText='display:flex;flex:1 1 auto;min-height:0;height:100%;flex-direction:column;color:inherit;font:12px system-ui;overflow:hidden;';
  const historyHeading=document.createElement('div');historyHeading.style.cssText='display:flex;flex:0 0 auto;align-items:center;justify-content:flex-start;gap:8px;padding:8px 10px;border-bottom:1px solid color-mix(in srgb,currentColor 14%,transparent);font-weight:600;';
  const historyTitle=document.createElement('span');historyTitle.textContent=L('当前会话 · 历史提问');historyTitle.style.cssText='min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
  const historyCollapseButton=document.createElement('button');historyCollapseButton.type='button';historyCollapseButton.setAttribute('aria-label',L('收起历史提问栏'));historyCollapseButton.title=L('收起历史提问栏');historyCollapseButton.style.cssText='display:flex;flex:0 0 28px;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:1px solid color-mix(in srgb,currentColor 14%,transparent);border-radius:6px;background:transparent;color:inherit;opacity:.8;cursor:pointer;';
  const historyCollapseIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');historyCollapseIcon.setAttribute('viewBox','0 0 20 20');historyCollapseIcon.setAttribute('width','16');historyCollapseIcon.setAttribute('height','16');historyCollapseIcon.setAttribute('fill','none');historyCollapseIcon.setAttribute('stroke','currentColor');historyCollapseIcon.setAttribute('stroke-width','1.8');historyCollapseIcon.setAttribute('stroke-linecap','round');historyCollapseIcon.setAttribute('stroke-linejoin','round');const historyCollapsePath=document.createElementNS('http://www.w3.org/2000/svg','path');historyCollapsePath.setAttribute('d','M7 4l6 6-6 6');historyCollapseIcon.append(historyCollapsePath);historyCollapseButton.append(historyCollapseIcon);historyCollapseButton.onmouseenter=()=>historyCollapseButton.style.background='var(--color-background-primary-ghost-hover,rgba(127,127,127,.12))';historyCollapseButton.onmouseleave=()=>historyCollapseButton.style.background='var(--color-background)';historyCollapseButton.onclick=()=>setHistoryCollapsed(!historyCollapsed,true);historyHeading.append(historyTitle);
  const historyExpandButton=document.createElement('button');historyExpandButton.id='diy-input-history-expand';historyExpandButton.type='button';historyExpandButton.textContent=L('历史');historyExpandButton.title=L('展开右侧历史提问');historyExpandButton.setAttribute('aria-label',L('展开右侧历史提问'));historyExpandButton.style.cssText='position:fixed;right:8px;bottom:8px;z-index:2147483647;padding:3px 7px;border:1px solid #64748b;border-radius:6px;background:#18212f;color:#fff;font:11px system-ui;cursor:pointer;';historyExpandButton.onclick=()=>setHistoryCollapsed(false,true);
  const historyBody=document.createElement('div');historyBody.style.cssText='display:flex;flex:1 1 auto;min-height:0;flex-direction:column;gap:8px;padding:9px;overflow-y:auto;overscroll-behavior:contain;';
  const historyFooter=document.createElement('div');historyFooter.id='diy-input-history-footer';historyFooter.style.cssText='display:flex;flex:0 0 auto;align-items:center;gap:6px;padding:8px;border-top:1px solid color-mix(in srgb,currentColor 14%,transparent);';
  historyPanel.append(historyHeading,historyBody,historyFooter);
  let historySignature='',draggingHistoryText='',historyDragStarted=false;
  function currentHistoryThreadId(){return activeRemoteChat()?.key || selectedThreadId();}

  const emptyHistory = [];
  let remoteConversation = null;

  function routeLocation() {
    const route=findViewRouter()?.state?.location;
    return route || {pathname:location.pathname,search:location.search};
  }
  function decodeRouteValue(value) {
    if(typeof value!=='string'||!value)return '';
    try{return decodeURIComponent(value);}catch{return value;}
  }
  function routeThreadId(route) {
    const direct=route?.threadId||route?.conversationId||route?.params?.threadId;
    if(typeof direct==='string'&&direct)return decodeRouteValue(direct);
    const match=String(route?.pathname||'').match(/\/(?:local|remote|ssh|thread|conversation)\/([^/?#]+)/i);
    return match?decodeRouteValue(match[1]):'';
  }
  function activeRemoteChat() {
    const route=routeLocation(),params=new URLSearchParams(route?.search||location.search||'');
    const hostId=params.get('hostId')||params.get('remoteHostId')||params.get('host')
      ||route?.hostId||route?.remoteHostId||route?.state?.hostId||'';
    const threadId=routeThreadId(route);
    if(!threadId||!hostId||hostId==='local')return null;
    return {hostId,threadId,key:JSON.stringify([hostId,threadId]),source:'remote'};
  }
  function remoteDiagnostic(code,details={}) {
    const entry={time:Date.now(),code,...details};
    const list=Array.isArray(window.__diyRemoteDiagnostics)?window.__diyRemoteDiagnostics:[];
    const previous=list.at(-1);
    if(previous?.code===code&&JSON.stringify(previous.details)===JSON.stringify(details)&&entry.time-previous.time<5000)return;
    list.push({...entry,details});
    window.__diyRemoteDiagnostics=list.slice(-30);
  }

  function currentConversationData() {
    const remote = activeRemoteChat();
    if (remote) {
      const state = remoteConversation?.key === remote.key ? remoteConversation : null;
      return {key:remote.key, ready:state?.ready, failed:state?.failed, items:state?.items || emptyHistory,
        metrics:state?.metrics || null, metadataOnly:state?.metadataOnly};
    }
    const key = selectedThreadId();
    const ready = key && key === window.__diyInputHistoryThreadId;
    return {key, ready, items:ready ? window.__diyInputHistory || emptyHistory : emptyHistory,
      metrics:ready ? window.__diyThreadMetrics : null};
  }

  function remoteUsageNumber(value,...keys) {
    if(!value||typeof value!=='object')return null;
    for(const key of keys){const n=value[key];if(Number.isFinite(n))return Number(n);if(typeof n==='string'&&n.trim()&&Number.isFinite(Number(n)))return Number(n);}
    return null;
  }
  function remoteUsageRecord(value) {
    if(!value||typeof value!=='object')return null;
    const record={
      total_tokens:remoteUsageNumber(value,'total_tokens','totalTokens','total'),
      input_tokens:remoteUsageNumber(value,'input_tokens','inputTokens','input'),
      output_tokens:remoteUsageNumber(value,'output_tokens','outputTokens','output'),
      cached_input_tokens:remoteUsageNumber(value,'cached_input_tokens','cachedInputTokens','cacheReadTokens','cached'),
      reasoning_output_tokens:remoteUsageNumber(value,'reasoning_output_tokens','reasoningOutputTokens','reasoningTokens','reasoning')
    };
    return Object.values(record).some(Number.isFinite)?record:null;
  }
  function normalizeRemoteUsage(candidate) {
    if(!candidate||typeof candidate!=='object')return null;
    const root=candidate.latestTokenUsageInfo || candidate.tokenUsage || candidate.token_usage || candidate.usage || candidate;
    const totalSource=root.total||root.totalUsage||root.threadTokenUsage||root.thread_token_usage||root.total_token_usage||root.cumulative
      ||(remoteUsageRecord(root)?root:null);
    const lastSource=root.last||root.lastRequest||root.lastUsage||root.last_token_usage||root.latest
      ||(remoteUsageRecord(root)?root:null);
    const total=remoteUsageRecord(totalSource),last=remoteUsageRecord(lastSource);
    const contextWindow=remoteUsageNumber(root,'modelContextWindow','model_context_window','contextWindow','context_window')
      ?? remoteUsageNumber(candidate,'modelContextWindow','model_context_window','contextWindow','context_window');
    if(!total&&!last&&!Number.isFinite(contextWindow))return null;
    return {total,last,contextWindow:Number.isFinite(contextWindow)?contextWindow:null,model:candidate.model||root.model||''};
  }
  function remoteUsageKeyMatches(key,hostId,threadId,usageKey) {
    const matches = value => (value?.hostId===hostId && (value.threadId??value.conversationId)===threadId)
      || (Array.isArray(value) && value[0]===hostId && value[1]===threadId);
    if(key===usageKey||matches(key))return true;
    if(typeof key!=='string')return false;
    try { return matches(JSON.parse(key)); }
    catch { return false; }
  }
  function readRemoteBindings({hostId,threadId}) {
    const usageKey = JSON.stringify({hostId,threadId});
    const roots = [
      document.querySelector('[data-app-action-sidebar-thread-active="true"]'),
      document.querySelector('[data-app-action-sidebar-thread-row]'),
      document.querySelector('[data-user-message-bubble]'),
      document.querySelector('main'),
      document.querySelector('[data-app-shell-header-toolbar]'),
      visibleComposer()
    ].filter(Boolean);
    const fibers = new Set(), scopes = new Set(), families = new Set();
    let client, usage;
    const read = slot => {
      const cell = slot?.value;
      try { return typeof cell?.get === 'function' ? cell.get() : cell; }
      catch { return null; }
    };
    for (const root of roots) {
      for (let fiber=root[Object.keys(root).find(key=>key.startsWith('__reactFiber'))]; fiber && !fibers.has(fiber); fiber=fiber.return) {
        fibers.add(fiber);
        for (let dep=fiber.dependencies?.firstContext;dep;dep=dep.next) {
          const value = dep.memoizedValue;
          for (const entry of value instanceof Map ? value.values() : [value]) {
            for (let scope=entry;scope && !scopes.has(scope);scope=scope.parent) {
              scopes.add(scope);
              for (const group of scope.familyBindings?.values?.() || []) {
                if (!(group instanceof Map) || families.has(group)) continue;
                families.add(group);
                if (!client && group.has(hostId)) {
                  const candidate = read(group.get(hostId));
                  if (candidate?.hostId === hostId && typeof candidate.sendRequest === 'function'
                    && typeof candidate.getThreadAccess === 'function') client = candidate;
                }
                if (!usage) {
                  for (const [key,slot] of group) {
                    if (!remoteUsageKeyMatches(key,hostId,threadId,usageKey)) continue;
                    const candidate = read(slot);
                    const normalized=normalizeRemoteUsage(candidate);
                    if (normalized) {
                      usage = normalized;
                      break;
                    }
                  }
                }
                if (client && usage) return {client,usage};
              }
            }
          }
        }
      }
    }
    if(!client)remoteDiagnostic('remote-client-unavailable',{hostId,threadId});
    else if(!usage)remoteDiagnostic('remote-usage-unavailable',{hostId,threadId});
    else remoteDiagnostic('remote-usage-ready',{hostId,threadId});
    return {client,usage};
  }

  function remoteUsageMetrics(usage) {
    if(!usage)return null;
    return {total:usage.total||null,lastRequest:usage.last||null,
      contextWindow:usage.contextWindow>0?usage.contextWindow:null,model:usage.model||''};
  }
  function remoteTurnUsage(turn) {
    if(!turn||typeof turn!=='object')return null;
    const candidates=[turn.usage,turn.tokenUsage,turn.token_usage,turn.metrics,turn,...(Array.isArray(turn.items)?turn.items:[])];
    for(const candidate of candidates){const normalized=normalizeRemoteUsage(candidate);if(normalized)return normalized;}
    return null;
  }
  function remoteTimestamp(value) {
    if(Number.isFinite(value))return value>1e12?value:value*1000;
    if(typeof value==='string'){const n=Date.parse(value);if(Number.isFinite(n))return n;}
    return null;
  }
  function remoteRequest(client,method,params,timeout=8000) {
    let timer;
    const request=Promise.resolve().then(()=>client.sendRequest(method,params));
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(method+' timed out')),timeout);});
    return Promise.race([request,deadline]).finally(()=>clearTimeout(timer));
  }
  function remoteItemPhase(type) {
    if(type==='contextCompaction')return ['compaction','上下文压缩'];
    if(type==='reasoning')return ['reasoning','模型推理'];
    if(type==='agentMessage')return ['response','模型回复'];
    if(type==='commandExecution')return ['tool','命令执行'];
    if(type==='dynamicToolCall')return ['tool-dynamic','工具调用'];
    if(type==='fileChange')return ['tool-file','文件修改'];
    if(type==='listFiles')return ['tool-files','文件列表'];
    if(type==='search')return ['tool-search','搜索'];
    if(type==='webSearch')return ['tool-search','联网搜索'];
    if(type==='read')return ['tool-read','文件读取'];
    if(/toolCall$/.test(type||''))return ['tool-call','工具调用'];
    return null;
  }
  function remoteItemName(item,fallback) {
    let value=item.command??item.tool??item.toolName??item.name??item.query??item.path??item.summary??'';
    if(Array.isArray(value))value=value.join(' ');
    if(item.type==='fileChange'&&item.changes&&typeof item.changes==='object'){
      const paths=Array.isArray(item.changes)?item.changes.map(change=>change?.path):Object.keys(item.changes);
      value=paths.filter(path=>typeof path==='string').map(path=>path.split(/[\\/]/).pop()).join(' · ')||value;
    }
    value=typeof value==='string'?value.replace(/\s+/g,' ').trim():'';
    return (value||fallback).slice(0,160);
  }
  function remoteItemTiming(item) {
    const start=item.startedAtMs??item.started_at_ms??remoteTimestamp(item.startedAt??item.started_at);
    let end=item.completedAtMs??item.completed_at_ms??remoteTimestamp(item.completedAt??item.completed_at);
    const duration=Number.isFinite(item.durationMs)?item.durationMs:null;
    if(!Number.isFinite(end)&&Number.isFinite(start)&&Number.isFinite(duration))end=start+duration;
    return {start,end,duration};
  }
  function remoteUnionMs(events) {
    const ranges=events.filter(event=>Number.isFinite(event.start)&&Number.isFinite(event.end)&&event.end>=event.start)
      .map(event=>[event.start,event.end]).sort((a,b)=>a[0]-b[0]);
    if(!ranges.length)return null;
    let end=-Infinity,total=0;
    for(const [start,finish] of ranges){total+=Math.max(0,finish-Math.max(start,end));end=Math.max(end,finish);}
    return total;
  }
  function remoteMetricsFromTurns(base,turns,items=[],rollout=null,modelHint='') {
    const points=[],rows=[],activity=[],compactions=[],fileMap=new Map();
    const questions=new Map(), storedTurns=new Map(rollout?.turns.map(turn=>[turn.id,turn]));
    items.forEach((item,index)=>{if(!questions.has(item.nativeTurnId))questions.set(item.nativeTurnId,index);});
    for(let index=0;index<turns.length;index++){
      const turn=turns[index],usage=remoteTurnUsage(turn),last=usage?.last||usage?.total;
      const started=remoteTimestamp(turn.startedAt??turn.started_at??turn.startTime);
      const ended=remoteTimestamp(turn.completedAt??turn.completed_at??turn.endTime);
      const elapsed=Number.isFinite(turn.durationMs)?turn.durationMs
        :Number.isFinite(started)&&Number.isFinite(ended)?Math.max(0,ended-started):null;
      const stored=storedTurns.get(turn.id), question=questions.get(turn.id);
      const model=stored?.model||turn.model||usage?.model||base?.model||modelHint;
      const row={id:turn.id||'remote-turn-'+index,question,requests:stored?.requests??(last?1:null),
        input:stored?.input??last?.input_tokens??null,output:stored?.output??last?.output_tokens??null,
        ms:stored?.ms??elapsed,first:stored?.first??null,model,
        start:stored?.start??started,intervals:[],markers:[]};
      if(turn.status==='failed'||turn.status==='error')row.markers.push({kind:'error'});
      if(turn.status==='interrupted'||turn.status==='aborted')row.markers.push({kind:'aborted'});
      if(last){
        const point={input:last.input_tokens,output:last.output_tokens,cached:last.cached_input_tokens,
          reasoning:last.reasoning_output_tokens,seq:question,turn:turn.id,time:started,model,priceable:false};
        points.push(point);
      }
      for(const item of Array.isArray(turn.items)?turn.items:[]){
        const phase=remoteItemPhase(item?.type);
        if(!phase)continue;
        const timing=remoteItemTiming(item),name=remoteItemName(item,phase[1]);
        const failed=item.exitCode!==undefined&&item.exitCode!==null?item.exitCode!==0:/fail|error|cancel/i.test(item.status||'');
        if(Number.isFinite(timing.start)&&Number.isFinite(timing.end)&&timing.end>timing.start&&row.intervals.length<300){
          row.intervals.push({start:timing.start,end:timing.end,name,kind:item.type,phase:phase[0],phaseLabel:phase[1]});
        }
        if(phase[0]==='compaction'){
          compactions.push({time:timing.start??timing.end??started,seq:question});
        }else if(phase[0]==='tool'||phase[0].startsWith('tool-')){
          const event={kind:item.type,seq:question,turn:turn.id,time:timing.start??timing.end??started,
            start:timing.start,end:timing.end,ms:timing.duration,name,failed};
          activity.push(event);
          if(item.type==='fileChange'&&item.changes&&typeof item.changes==='object'){
            const paths=Array.isArray(item.changes)?item.changes.map(change=>change?.path):Object.keys(item.changes);
            for(const filePath of paths.filter(path=>typeof path==='string' && path)){
              const name=String(filePath).split(/[\\/]/).pop()||String(filePath);
              const previous=fileMap.get(filePath)||{name,changed:true,kind:item.type,count:0,seq:question};
              previous.count++;previous.seq=question;fileMap.set(filePath,previous);
            }
          }
        }
      }
      if(last||Number.isFinite(row.ms)||stored?.requests||Number.isInteger(question))rows.push(row);
    }
    const sample = points.at(-1);
    const diskIsNewer=(rollout?.total?.total_tokens??-1)>(base?.total?.total_tokens??-1);
    const primary=diskIsNewer?rollout:base, secondary=diskIsNewer?base:rollout;
    const lastRequest=primary?.lastRequest||secondary?.lastRequest||(sample?{
      input_tokens:sample.input,output_tokens:sample.output,cached_input_tokens:sample.cached,
      reasoning_output_tokens:sample.reasoning
    }:null);
    const contextWindow=primary?.contextWindow??secondary?.contextWindow??null;
    const total=primary?.total||secondary?.total||null;
    const loggedPoints=rollout?.points.map(point=>({...point,seq:questions.get(point.turn)}));
    const lastCompleted=rows.findLast(row=>row.ms>0);
    const toolActivity=activity.filter(event=>event.kind);
    const board={
      model:base?.model||rollout?.model||sample?.model||modelHint,points:loggedPoints?.length?loggedPoints:points,turns:rows,context:null,
      compactions,activity:activity.slice(-250),files:[...fileMap.values()],
      toolsBySize:[],largestOutputs:[],changedFiles:[...fileMap.values()].filter(file=>file.changed).map(file=>file.name),
      failures:toolActivity.filter(event=>event.failed).slice(-3).reverse(),
      slowest:toolActivity.filter(event=>Number.isFinite(event.ms)).sort((a,b)=>b.ms-a.ms).slice(0,3),
      tools:{count:toolActivity.length,failed:toolActivity.filter(event=>event.failed).length,ms:remoteUnionMs(toolActivity)}
    };
    return {...base,total,lastRequest,contextWindow,remote:true,
      previous:lastCompleted?{output:lastCompleted.output,durationMs:lastCompleted.ms}:null,
      remoteUsageUnavailable:!lastRequest&&!total,
      remoteUsagePartial:!!rollout?.partial,
      board};
  }

  function remoteHistoryItems(chat, turns) {
    const items = [];
    const seenMessages = new Set();
    const seenPromptKeys = new Map();
    for (const turn of turns) {
      for (const message of turn.items || []) {
        if (message?.type === 'userMessage' && message.id) {
          if(seenMessages.has(message.id))continue;
          seenMessages.add(message.id);
          const content = Array.isArray(message.content) ? message.content : [];
          const text = content.filter(part=>part.type === 'text').map(part=>part.text).filter(Boolean).join('\n').trim();
          const files = content.flatMap(part=>{
            if (part.type === 'localImage' || part.type === 'local_image') return [String(part.path || 'image.png').split(/[\\/]/).pop()];
            if (part.type === 'image') return ['image.png'];
            return [];
          });
          const user = files.length ? '# Files mentioned by the user:\n\n' + files.map(name=>'## '+name).join('\n') + '\n\n## My request:\n'+text : text;
          if (!user) continue;
          const sourcePriority = message.sourcePriority || (message.id.startsWith('legacy:') ? 2 : message.id.startsWith('rollout:') ? 1 : 3);
          // Attachments are rendered separately from the question text. A
          // legacy record may omit them while its native duplicate contains
          // the same text, so the duplicate key intentionally uses text only.
          const promptKey = String(turn.id || '') + '\0' + text;
          const previous = seenPromptKeys.get(promptKey);
          if (previous && previous.sourcePriority !== sourcePriority) {
            if (sourcePriority > previous.sourcePriority) {
              items[previous.index] = {id:chat.key+':'+message.id, nativeMessageId:message.id, nativeTurnId:turn.id, user, assistant:'',
                title:items[previous.index].title, time:remoteTimestamp(turn.startedAt??turn.started_at??turn.startTime), sourcePriority};
              seenPromptKeys.set(promptKey,{index:previous.index,sourcePriority});
            }
            continue;
          }
          items.push({id:chat.key+':'+message.id, nativeMessageId:message.id, nativeTurnId:turn.id, user, assistant:'',
            title:'第 '+(items.length+1)+' 条提问', time:remoteTimestamp(turn.startedAt??turn.started_at??turn.startTime)});
          seenPromptKeys.set(promptKey,{index:items.length-1,sourcePriority});
        } else if (message?.type === 'agentMessage' && typeof message.text === 'string' && items.length) {
          const item = items[items.length-1];
          item.assistant = [item.assistant,message.text].filter(Boolean).join('\n\n').slice(0,100000);
        }
      }
    }
    for (const item of items) item.text = '你：\n'+item.user+(item.assistant?'\n\nCodex：\n'+item.assistant:'');
    return items;
  }

  async function readRemoteTurnPages(client,threadId,current,itemsView='notLoaded') {
    const pages = [], cursors = new Set();
    let cursor;
    do {
      if (!current()) return null;
      const page = await remoteRequest(client,'thread/turns/list',
        {threadId,cursor,limit:itemsView==='notLoaded'?64:8,itemsView,sortDirection:'desc'});
      if (!current()) return null;
      if (!Array.isArray(page?.data)) throw new Error('Missing turn page');
      pages.push(page.data);
      cursor = page.nextCursor;
      if (cursors.has(cursor)) throw new Error('Repeated turn cursor');
      cursors.add(cursor);
    } while (cursor);
    return pages.flat().reverse();
  }
  async function readRemoteTurns(client,threadId,state,current,onMetadata) {
    if (client.supportsPaginatedThreadHistory?.()) {
      try {
        const metadata=await readRemoteTurnPages(client,threadId,current,'notLoaded');
        if (!metadata) return null;
        onMetadata(metadata);
        const canLoadFull=state.rolloutSize ? state.rolloutSize<=REMOTE_ROLLOUT_LIMIT : metadata.length<=24;
        if (canLoadFull && Date.now()>=(state.nextFullHistory||0)) {
          try {
            const hydrated=await readRemoteTurnPages(client,threadId,current,'full');
            if (hydrated?.length) return hydrated;
          } catch { state.nextFullHistory=Date.now()+120000; }
        }
        return metadata;
      } catch { /* Older hosts can still provide full turns via thread/read. */ }
    }
    if (!current()) return null;
    const result=await remoteRequest(client,'thread/read',{threadId,includeTurns:true},7000);
    if (!Array.isArray(result?.thread?.turns)) throw new Error('Missing remote history');
    return result.thread.turns;
  }

  function remoteRolloutPath(thread,threadId) {
    if (thread?.id!==threadId || typeof thread.path!=='string') return null;
    const path=thread.path, parts=path.replaceAll('\\','/').split('/'), name=parts.pop();
    if (!/^(?:\/|[a-z]:[\\/])/i.test(path) || parts.includes('..') || parts.includes('.')
      || !parts.some(part=>part==='sessions'||part==='archived_sessions') || !name.startsWith('rollout-')) return null;
    return name.endsWith('-'+threadId+'.jsonl') || name.endsWith('_'+threadId+'.jsonl') ? path : null;
  }

  // Emit the usage stream first, then a bounded set of actual user-message events.
  const remoteUsageFilter=String.raw`
    BEGIN { first=0; count=0 }
    NR==1 { print; next }
    {
      prefix=substr($0,1,512)
      payload=match(prefix,/"payload"[[:space:]]*:[[:space:]]*[{]/)
      if (!payload) next
      header=substr(prefix,1,payload-1)
      body=substr(prefix,payload+RLENGTH)
      if (header ~ /"type"[[:space:]]*:[[:space:]]*"turn_context"/ ||
          (header ~ /"type"[[:space:]]*:[[:space:]]*"event_msg"/ &&
           body ~ /^[[:space:]]*"type"[[:space:]]*:[[:space:]]*"task_started"/)) {
        if (match(body,/"turn_id"[[:space:]]*:[[:space:]]*"[^"]+"/)) {
          turn=substr(body,RSTART,RLENGTH)
          sub(/^[^:]+:[[:space:]]*"/,"",turn)
          sub(/"$/,"",turn)
        }
      }
      if (header ~ /"type"[[:space:]]*:[[:space:]]*"(token_usage_record|turn_context)"/ ||
          (header ~ /"type"[[:space:]]*:[[:space:]]*"event_msg"/ &&
           body ~ /^[[:space:]]*"type"[[:space:]]*:[[:space:]]*"(task_started|task_complete|turn_aborted|token_count)"/)) print
      else if (header ~ /"type"[[:space:]]*:[[:space:]]*"compacted"/) print header "\"payload\":{}}"
      else if (length($0)<=1048576 && ((header ~ /"type"[[:space:]]*:[[:space:]]*"event_msg"/ &&
               (body ~ /^[[:space:]]*"type"[[:space:]]*:[[:space:]]*"user_message"/ ||
                (body ~ /^[[:space:]]*"type"[[:space:]]*:[[:space:]]*"item_completed"/ &&
                 body ~ /"item"[[:space:]]*:[[:space:]]*[{][[:space:]]*"type"[[:space:]]*:[[:space:]]*"UserMessage"/))) ||
               (header ~ /"type"[[:space:]]*:[[:space:]]*"response_item"/ &&
                body ~ /^[[:space:]]*"type"[[:space:]]*:[[:space:]]*"message"/ &&
                body ~ /"role"[[:space:]]*:[[:space:]]*"user"/))) {
        record_turn=turn
        if (match(body,/"turn_id"[[:space:]]*:[[:space:]]*"[^"]+"/)) {
          record_turn=substr(body,RSTART,RLENGTH)
          sub(/^[^:]+:[[:space:]]*"/,"",record_turn)
          sub(/"$/,"",record_turn)
        }
        if (record_turn=="") record_turn="response:" count
        record=record_turn "\t" $0
        questions[count++]=record
        bytes+=length(record)+1
      }
      if (header ~ /"type"[[:space:]]*:[[:space:]]*"event_msg"/ &&
          body ~ /^[[:space:]]*"type"[[:space:]]*:[[:space:]]*"(task_complete|turn_aborted)"/) turn=""
    }
    END {
      print "CODEX_USAGE_COMPLETE"
      for (i=first+0;i<count;i++) print questions[i]
      print "CODEX_HISTORY_COMPLETE"
    }
  `;
  async function readLargeRemoteRollout(client,path) {
    if (!path.startsWith('/')) return null;
    const result=await remoteRequest(client,'command/exec',{
      command:['awk',remoteUsageFilter,path],
      env:{LC_ALL:'C'},
      sandboxPolicy:{type:'readOnly'},
      timeoutMs:12000,
      outputBytesCap:48*1024*1024
    },15000);
    const separator='\nCODEX_USAGE_COMPLETE\n', complete='CODEX_HISTORY_COMPLETE\n';
    const end=result?.stdout?.indexOf?.(separator)??-1;
    if (result?.exitCode!==0 || end<0) return null;
    const usage=result.stdout.slice(0,end);
    const history=result.stdout.endsWith(complete)
      ? result.stdout.slice(end+separator.length,-complete.length) : null;
    const bytes=new TextEncoder().encode(usage);
    if (bytes.length>REMOTE_ROLLOUT_LIMIT) return null;
    let binary='';
    for (let offset=0;offset<bytes.length;offset+=32768) {
      binary+=String.fromCharCode(...bytes.subarray(offset,offset+32768));
    }
    let owner;
    try { owner=JSON.parse(usage.split('\n',1)[0]); } catch {}
    return {encoded:btoa(binary),history,owner:owner?.type==='session_meta'?owner.payload?.id:null};
  }
  function remoteUserHistoryFromOutput(chat,history,turns) {
    const nativeTurns=new Set(), legacyTurns=new Set(), rows=[];
    for (const line of history.split('\n')) {
      const separator=line.indexOf('\t');
      let entry;
      try { entry=JSON.parse(line.slice(separator+1)); } catch { continue; }
      const event=entry?.payload, turnId=event?.turn_id||line.slice(0,Math.max(0,separator));
      if (!event || (event.thread_id && event.thread_id!==chat.threadId)) continue;
      if (entry.type==='event_msg' && event.type==='item_completed' && event.item?.type==='UserMessage' && event.item.id && turnId) {
        nativeTurns.add(turnId);
        rows.push({id:turnId,startedAt:entry.timestamp,items:[{...event.item,type:'userMessage',sourcePriority:3}]});
      } else if (entry.type==='event_msg' && event.type==='user_message' && typeof event.message==='string') {
        const content=[{type:'text',text:event.message}];
        if (Array.isArray(event.local_images)) for (const path of event.local_images) content.push({type:'localImage',path});
        if (!content.some(part=>part.type==='localImage') && event.images?.length) content.push({type:'image'});
        const item={type:'userMessage',id:'legacy:'+rows.length,content,sourcePriority:2};
        if (turnId) legacyTurns.add(turnId);
        rows.push({id:turnId,startedAt:entry.timestamp,items:[item],legacy:true});
      } else if (entry.type==='response_item' && event.type==='message' && event.role==='user' && turnId) {
        const content=(event.content||[]).flatMap(part=>part?.type==='input_text'? [{type:'text',text:part.text}]
          : part?.type==='input_image'? [{type:'image'}] : []);
        const text=content.filter(part=>part.type==='text').map(part=>part.text).join('\n').trim();
        if (/^(# AGENTS\.md instructions|Another language model started|<(environment_context|app-context|permissions|collaboration_mode|skills_instructions|apps_instructions|plugins_instructions|codex_internal_context|external_goal_objective|turn_aborted|subagent_notification)\b)/i.test(text)) continue;
        rows.push({id:turnId || 'response:'+event.id,startedAt:entry.timestamp,items:[{type:'userMessage',id:'rollout:'+(event.id||rows.length),content,sourcePriority:1}],fromResponse:true});
      }
    }
    // The rollout can contain parent-branch turns that are absent from the
    // current thread/turns listing. Keep them here. Native events win over
    // legacy and response-only duplicates inside remoteHistoryItems.
    const items=remoteHistoryItems(chat,rows);
    for (const item of items) {
      if (/^(?:legacy|rollout):/.test(item.nativeMessageId)) item.nativeMessageId=null;
      item.questionOnly=true;
    }
    return items;
  }
  async function fetchRemoteRollout(client,chat,state,current) {
    if (state.readingRollout || Date.now() < state.nextRollout) return;
    state.readingRollout = true;
    state.nextRollout = Date.now() + 30000;
    try {
      if (!state.rolloutPath) {
        const {thread}=await remoteRequest(client,'thread/read',{threadId:chat.threadId,includeTurns:false},12000);
        if (!current()) return;
        state.rolloutPath=remoteRolloutPath(thread,chat.threadId);
        if (!state.rolloutPath) {
          state.nextRollout=Date.now()+120000;
          return;
        }
        state.model=typeof thread.model==='string'?thread.model:'';
      }
      const params = {path:state.rolloutPath};
      const meta = await remoteRequest(client,'fs/getMetadata',params);
      if (!current()) return;
      if (meta?.isFile !== true || meta.isSymlink || !Number.isSafeInteger(meta.sizeBytes) || meta.sizeBytes <= 0) {
        state.nextRollout = Date.now()+120000;
        return;
      }
      const large=meta.sizeBytes>REMOTE_ROLLOUT_LIMIT;
      state.rolloutSize=meta.sizeBytes;
      const revision = (large?'filtered-history:':'')+meta.modifiedAtMs+':'+meta.sizeBytes;
      const usageReady=state.rolloutAck===revision;
      if (state.pendingRollout?.revision===revision || (usageReady && (!large || state.rolloutHistoryRevision===revision))) return;
      const projected=large ? await readLargeRemoteRollout(client,state.rolloutPath) : null;
      const encoded=large ? projected?.encoded : (await remoteRequest(client,'fs/readFile',params,15000))?.dataBase64;
      if (!current()) return;
      if (!encoded || encoded.length>Math.ceil(REMOTE_ROLLOUT_LIMIT/3)*4) {
        state.nextRollout=Date.now()+120000;
        return;
      }
      if (projected?.owner===chat.threadId && projected.history!==null) {
        state.rolloutHistory=projected.history;
        state.rolloutHistoryRevision=revision;
        if (usageReady) {
          updateRemoteMetrics(state,chat);
          mountInputHistory();
          renderThreadMetrics();
        }
      }
      if (!usageReady) state.pendingRollout = {key:chat.key,threadId:chat.threadId,revision,encoded};
    } catch {
      state.rolloutPath = null;
      state.nextRollout = Date.now()+120000;
    } finally {
      state.readingRollout = false;
    }
  }
  function takeRemoteRollout() {
    const state = remoteConversation;
    if (!state || activeRemoteChat()?.key!==state.key) return null;
    const pending = state.pendingRollout;
    state.pendingRollout = null;
    return pending || null;
  }
  function updateRemoteMetrics(state,chat) {
    if (state.metadataOnly!==false && typeof state.rolloutHistory==='string') {
      state.items=remoteUserHistoryFromOutput(chat,state.rolloutHistory,state.turns.length?state.turns:null);
      if (state.items.length) state.ready=true;
    }
    state.metrics=remoteMetricsFromTurns(state.baseUsage,state.turns,state.items,state.rollout,state.model);
  }
  function refreshRemoteConversation() {
    const chat = activeRemoteChat();
    if (!chat) { remoteConversation = null; return; }
    if (remoteConversation?.key !== chat.key) remoteConversation = {key:chat.key,items:emptyHistory,turns:[],nextPoll:0,nextHistory:0,nextRollout:0};
    const state = remoteConversation;
    const now = Date.now();
    if (now < state.nextPoll) return;
    state.nextPoll = now + 5000;
    const {client,usage} = readRemoteBindings(chat);
    const report = window.__diyRemoteRolloutStats;
    const newReport = report?.key === state.key && state.rolloutAck !== report.revision;
    if (newReport) {
      state.rolloutAck = report.revision;
      state.rollout = report.metrics;
    }
    const usageSignature=usage?JSON.stringify(usage):null;
    if(usage && state.usageSignature!==usageSignature) {
      state.usageSignature=usageSignature;
      state.baseUsage=remoteUsageMetrics(usage);
      updateRemoteMetrics(state,chat);
    } else if(newReport || !state.metrics) updateRemoteMetrics(state,chat);
    const current = () => !disposed && remoteConversation === state && activeRemoteChat()?.key === state.key;
    if(client && document.visibilityState==='visible') void fetchRemoteRollout(client,chat,state,current);
    if (!client || state.loading || now < state.nextHistory) {
      if (!client && !state.ready) state.failed = true;
      return;
    }
    state.loading = true;
    function applyTurns(turns,metadataOnly) {
      state.turns=turns;
      state.metadataOnly=metadataOnly;
      if (!metadataOnly) state.items=remoteHistoryItems(chat,turns);
      updateRemoteMetrics(state,chat);
      state.ready=true;
      state.failed=false;
      mountInputHistory();
      renderThreadMetrics();
    }
    void readRemoteTurns(client,chat.threadId,state,current,turns=>{
      if (current() && !state.items.length) applyTurns(turns,turns.length>0);
    }).then(turns=>{
      if (!turns || !current()) return;
      applyTurns(turns,turns.some(turn=>turn.itemsView==='notLoaded'));
      state.nextHistory = Date.now() + (turns.at(-1)?.status === 'inProgress' ? 6500 : 18000);
    },()=>{
      if (!current()) return;
      state.failed = true;
      state.nextHistory = Date.now() + 8000;
    }).finally(()=>{
      state.loading = false;
      if (current()) { mountInputHistory(); renderThreadMetrics(); }
    });
  }
  let historyJumpRequest;
  let historyJumpThread;
  let historyHighlight;
  function historyQuestion(value) {
    let body = typeof value === 'string' ? value.trim() : '';
    if (body.startsWith('<send_user_message_question_reply>')) {
      const envelope = /^<send_user_message_question_reply>\s*([\s\S]*?)\s*<\/send_user_message_question_reply>$/.exec(body);
      if (envelope) {
        try {
          const replies = JSON.parse(envelope[1]);
          if (Array.isArray(replies) && replies.length && replies.every(r => typeof r?.question === 'string' && typeof r.answer === 'string')) {
            return {
              text: replies.map(r => r.answer.trim()).join(' · '),
              matchText: replies.flatMap(r => [r.question, r.answer]).join(' ').replace(/\s+/g, ' ').trim(),
              isChoice: true
            };
          }
        } catch { /* Incomplete records can still be displayed as ordinary text. */ }
      }
    }
    const formats = new Set();
    const files = /^# Files mentioned by the user:[^\S\n]*\n([\s\S]*?)^## My request:[^\S\n]*(?:\n|$)/mi;
    const header = body.startsWith('# Files mentioned by the user:') && files.exec(body);
    if (header) {
      for (const entry of header[1].matchAll(/^## (.+?):(?:[ \t]+|$)/gm)) {
        const extension = /\.([a-z0-9][a-z0-9_-]{0,15})$/i.exec(entry[1].trim());
        if (extension) formats.add(extension[1].toLowerCase());
      }
      body = body.slice(header[0].length).trim();
      body = body.replace(/(?:\s*<image name=\[Image #\d+\] path="[^"]*">\s*<\/image>)+\s*$/i, '');
    }
    body = body.replace(/^# Response annotations:[\s\S]*?<\/response-annotations>\s*## My request:\s*/i, '');
    const filesLabel = header ? ['files', ...formats].join(' · ') : '';
    return {text: body.replace(/\s+/g, ' ').trim(), filesLabel};
  }
  function historyQuestionText(value) {
    const question = historyQuestion(value);
    return question.matchText ?? question.text;
  }

  function historySearchSource(transcript) {
    for (let fiber = transcript?.[Object.keys(transcript).find(key => key.startsWith('__reactFiber'))];
      fiber; fiber = fiber.return) {
      // The transcript owns this source even when the floating navigation rail is absent.
      if (!('isDefaultContentSearchController' in (fiber.memoizedProps || {}))) continue;
      let source, persisted;
      for (let state = fiber.memoizedState; state; state = state.next) {
        const value = state.memoizedState;
        const rows = Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : [value];
        for (const row of rows) {
          for (const candidate of Array.isArray(row) ? row : [row]) {
            const value = candidate?.current?.source || candidate?.current || candidate;
            if (typeof value?.search !== 'function') continue;
            if (value.domain === 'conversation' && typeof value.contextId === 'string'
                && typeof value.ensureVisible === 'function') source = value;
            if (typeof value.prepareMatchForNavigation === 'function') persisted = value;
          }
        }
      }
      if (source) return {source, persisted};
    }
    return null;
  }

  function historySearchTerms(question) {
    const parts = question.text.split(/[。！？!?，,·\n]+/).map(part => part.trim()).filter(Boolean);
    const first = parts[0];
    if (!first) return [];
    return [...new Set([first.slice(0, 24), first.slice(0, 12), ...parts.slice(1, 3).map(part => part.slice(0, 24))])];
  }

  async function waitForHistoryNavigation(signal, navigate) {
    signal.throwIfAborted();
    let onAbort;
    const cancelled = new Promise((_, reject) => {
      onAbort = () => reject(signal.reason);
      signal.addEventListener('abort', onAbort, {once:true});
    });
    try {
      return await Promise.race([navigate(), cancelled]);
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  }

  async function focusHistoryTurn(item, card) {
    historyJumpRequest?.abort();
    const request = historyJumpRequest = new AbortController();
    const thread = historyJumpThread = currentHistoryThreadId();
    const current = () => !request.signal.aborted && !disposed && currentHistoryThreadId() === thread;
    const surface = mainContentSurface();
    // Inactive Codex tabs can leave a transcript mounted in the same main surface.
    const transcript = [...(surface?.querySelectorAll('[data-thread-find-target="conversation"]') || [])]
      .find(liveContentElement);
    const question = historyQuestion(item.user);
    const text = question.matchText ?? question.text;
    const history = currentConversationData().items;
    const occurrences = history.filter(entry => historyQuestionText(entry.user) === text);
    const bubbles = '[data-user-message-bubble], [data-message-author-role="user"]';
    const unitKey = 'data-content-search-unit-key';
    const hidden = '[hidden],[inert],[aria-hidden="true"],#diy-input-history';
    const messageId = item.nativeMessageId;
    const turnId = item.nativeTurnId;
    const matchesId = key => messageId && (key === messageId || key?.endsWith(':'+messageId));
    function choose(matches, expected = occurrences) {
      const occurrence = expected.findIndex(entry => entry.id === item.id);
      if (occurrence < 0 || matches.length !== expected.length) return null;
      return matches[occurrence];
    }
    function feedback(message) {
      const title = card.querySelector('strong');
      const label = card.dataset?.historyTitle || item.title;
      if (title) title.textContent = message ? label + ' · ' + message : label;
    }
    function highlight(node) {
      historyHighlight?.cancel();
      node.scrollIntoView({block:'center', inline:'nearest', behavior:'instant'});
      historyHighlight = node.animate([
        {boxShadow:'0 0 0 3px var(--codex-theme-accent-color,var(--color-accent,Highlight))', backgroundColor:'color-mix(in srgb,var(--codex-theme-accent-color,var(--color-accent,Highlight)) 18%,transparent)'},
        {boxShadow:'0 0 0 3px var(--codex-theme-accent-color,var(--color-accent,Highlight))', backgroundColor:'color-mix(in srgb,var(--codex-theme-accent-color,var(--color-accent,Highlight)) 18%,transparent)', offset:.75},
        {boxShadow:'0 0 0 0 transparent'}
      ], {duration:1800});
      feedback('');
    }
    function mountedUnit(selector) {
      if (!surface?.isConnected) return null;
      const units = [...(transcript || surface).querySelectorAll(selector)].filter(node =>
        !node.closest(hidden) && node.getBoundingClientRect().height > 0);
      if (units.length !== 1) return null;
      return units[0].querySelector(bubbles) || units[0];
    }
    function mountedById(id = messageId) {
      if (!id) return null;
      const key = CSS.escape(id);
      return mountedUnit('[data-history-message-id="'+key+'"], ['+unitKey+'="'+key+'"], ['+unitKey+'$=":'+key+'"]');
    }
    function mountedMatch(turnKey) {
      const exact = mountedById();
      if (exact) return exact;
      if (!surface || !text) return null;
      const expected = turnKey && turnId ? occurrences.filter(entry => entry.nativeTurnId === turnId) : occurrences;
      const matches = [...(transcript || surface).querySelectorAll(bubbles)].filter(node =>
        !node.closest(hidden) &&
        !node.parentElement?.closest(bubbles) &&
        (!turnKey || ['data-content-search-turn-key','data-turn-key'].some(attribute =>
          node.closest('['+attribute+']')?.getAttribute(attribute) === turnKey)) &&
        [node.innerText,node.textContent].some(value => historyQuestionText(value) === text));
      return choose(matches, expected);
    }
    async function highlightWhenMounted(find, signal) {
      for (let count = 0; current() && !signal.aborted && count < 40; count++) {
        const target = find();
        if (target) { highlight(target); return true; }
        await new Promise(resolve => setTimeout(resolve, 75));
      }
      return false;
    }
    const findButton = card.querySelector('[data-diy-history-find]');
    if (findButton) findButton.hidden = true;
    const found = mountedById() || (turnId && mountedMatch(turnId)) || ((!turnId || !messageId) && mountedMatch());
    if (found) { highlight(found); return; }

    const navigation = turnId && historySearchSource(transcript);
    const terms = historySearchTerms(question);
    if (navigation && terms.length) {
      const {source,persisted} = navigation;
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10000)]);
      feedback(uiLanguage === 'en' ? 'Locating…' : '正在定位…');
      const clearFeedback = () => feedback('');
      request.signal.addEventListener('abort', clearFeedback, {once:true});
      try {
        for (const query of terms) {
          if (!current() || signal.aborted) break;
          const parameters = {domain:source.domain, contextId:source.contextId, query};
          // The combined search can replace a history match with an in-memory match without a cursor.
          function exactLocation(result) {
            const locations = result?.matches?.map(match => match.location).filter(location =>
              location?.contextId === source.contextId && location.domain === source.domain && location.turnKey === turnId
              && location.unitId && (!messageId || location.unitId === messageId)) || [];
            const units = new Set(locations.map(location => location.unitId));
            return units.size === 1 ? locations.find(location => location.turnCursor != null) || locations[0] : null;
          }
          const historical = persisted && await waitForHistoryNavigation(signal, () => persisted.search(parameters, {signal}));
          const location = exactLocation(historical) || exactLocation(await waitForHistoryNavigation(signal, () => source.search(parameters, {signal})));
          if (!current() || signal.aborted) break;
          if (!location) continue;
          await waitForHistoryNavigation(signal, () => source.ensureVisible(location, {signal}));
          if (await highlightWhenMounted(() => (messageId && mountedById(location.unitId)) || mountedMatch(turnId), signal)) return;
          break;
        }
      } catch { /* Older clients can still use the prompt rail. */ }
      finally { request.signal.removeEventListener('abort', clearFeedback); }
      if (!current()) return;
    }

    // Older clients can reveal messages through the original prompt rail.
    const rail = [...(surface?.querySelectorAll('[data-thread-user-message-navigation-rail-list]') || [])]
      .find(liveContentElement);
    const model = rail && props(rail, value => Array.isArray(value.items) && value.items.some(entry => typeof entry?.getLabel === 'function'));
    const exact = model?.items.find(entry => matchesId(entry.id) || matchesId(entry.bookmarkId));
    const byText = !exact && text && model && choose(model.items.filter(entry => historyQuestionText(entry.getLabel?.()) === text));
    // An unloaded turn can have a blank preview and a temporary key ending in ":0:user".
    const placeholder = turnId && model?.items.find(entry => entry.turnKey === turnId && entry.isLoaded === false);
    const native = exact || byText || placeholder;
    if (native) {
      const key = CSS.escape(native.id);
      const button = rail.querySelector('[data-thread-user-message-navigation-item-id="' + key + '"]');
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(9000)]);
      feedback(uiLanguage === 'en' ? 'Locating…' : '正在定位…');
      try {
        if (typeof model.onRevealItem === 'function') {
          const reveal = native.isLoaded === false && messageId && native.turnKey
            ? {...native,id:native.turnKey+':'+messageId} : native;
          await waitForHistoryNavigation(signal, () => model.onRevealItem(reveal, signal));
        } else {
          button?.click();
        }
      } catch { /* A version change can invalidate the native navigation item. */ }
      if (await highlightWhenMounted(() => (native.isLoaded !== false && mountedUnit('['+unitKey+'="'+key+'"]'))
          || mountedMatch(native.turnKey) || mountedMatch(), signal)) return;
    }
    if (!current()) return;
    const fallback = mountedMatch(turnId) || ((!messageId || !turnId) && mountedMatch());
    if (fallback) { highlight(fallback); return; }
    feedback(uiLanguage === 'en' ? 'Message not located' : '未能定位原文');
    if (findButton && terms.length) findButton.hidden = false;
  }

  function currentProjectThreadIds(){const active=document.querySelector('[data-app-action-sidebar-thread-active="true"]'),group=active?.closest('div[data-sidebar-project-kind]'),header=group?.querySelector('[data-app-action-sidebar-project-row]'),id=header?.getAttribute('data-app-action-sidebar-project-id'),nativeGroup=id?props(header,p=>p.group?.projectId===id)?.group:null;return [...new Set((nativeGroup?.threadKeys||[]).map(key=>String(key).replace(/^local:/,'')).filter(Boolean))];}
  function mountInputHistory(){
    if (historyJumpThread !== currentHistoryThreadId()) historyJumpRequest?.abort();
    if(!rightPanelEnabled||historyCollapsed)return;
    const {key:current,ready,failed,items:history,metadataOnly} = currentConversationData();
    const items = history.filter(item=>item?.id).reverse();
    const signature = JSON.stringify([current,ready,failed,metadataOnly,items.map(item=>[item.id,item.nativeMessageId,item.nativeTurnId,item.current,item.time,item.title,item.user.length,item.assistant?.length||0,item.user.slice(0,120),item.assistant?.slice(0,120)])]);
    if(signature===historySignature)return;historySignature=signature;historyBody.replaceChildren();historyBody.scrollTop=0;
    if(!items.length){
      const message = metadataOnly ? (uiLanguage==='en'?'Turn times loaded. Find past messages in the chat.':'已读取轮次耗时，历史正文可在对话中查找。')
        : failed ? (uiLanguage==='en'?'Remote history is unavailable. Retrying…':'暂时无法读取远程历史，正在重试…')
        : L(current&&!ready?'正在读取当前会话历史…':'当前会话暂无历史提问');
      historyTitle.textContent=L('当前会话 · ')+message;
      const empty=document.createElement('div');empty.textContent=message;empty.style.cssText='padding:8px;opacity:.55;';historyBody.append(empty);return;
    }
    historyTitle.textContent=L('当前会话 · ')+items.length+L(' 条历史提问');
    for(const item of items){const card=document.createElement('div');card.draggable=true;card.tabIndex=0;card.dataset.historyTurnId=item.id;card.setAttribute('role','button');card.setAttribute('aria-label',L('定位历史提问：')+item.title);card.title=L('单击定位当前会话中的这条提问；拖到输入框可引用提问和 Codex 回复');card.style.cssText='position:relative;box-sizing:border-box;flex:0 0 148px;width:100%;height:148px;max-height:148px;min-width:0;padding:9px 10px;overflow:hidden;contain:paint;border:1px solid '+(item.current?'var(--codex-theme-accent-color,var(--color-accent,Highlight))':'color-mix(in srgb,currentColor 15%,transparent)')+';border-radius:9px;background:'+(item.current?'color-mix(in srgb,var(--codex-theme-accent-color,var(--color-accent,Highlight)) 9%,var(--color-background))':'color-mix(in srgb,currentColor 3%,transparent)')+';box-shadow:0 1px 3px rgba(0,0,0,.12);cursor:pointer;user-select:none;transition:background-color .12s,border-color .12s,box-shadow .12s;';
      const meta=document.createElement('div');meta.style.cssText='display:flex;align-items:center;gap:6px;margin-bottom:6px;';const title=document.createElement('strong');title.textContent=item.title;title.style.cssText='min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;';meta.append(title);if(item.current){const badge=document.createElement('span');badge.textContent=L('当前');badge.style.cssText='flex:0 0 auto;padding:1px 5px;border-radius:8px;background:var(--codex-theme-accent-color,var(--color-accent,Highlight));color:var(--color-text-on-accent,CanvasText);font-size:9px;line-height:1.5;';meta.append(badge);}
      const question = historyQuestion(item.user);
      const find = document.createElement('button');
      find.type = 'button';
      find.hidden = true;
      find.dataset.diyHistoryFind = '';
      find.textContent = uiLanguage === 'en' ? 'Find in chat' : '在对话中查找';
      find.style.cssText = 'flex:0 0 auto;padding:2px 5px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:5px;color:inherit;font-size:10px;cursor:pointer;';
      const searchTerm = historySearchTerms(question)[0];
      if (searchTerm) {
        find.title = (uiLanguage === 'en' ? 'Copy a search phrase for Ctrl+F' : '复制关键词，按 Ctrl+F 查找') + ' · ' + searchTerm;
        find.onkeydown = event => event.stopPropagation();
        find.onclick = async event => {
          event.stopPropagation();
          try {
            await navigator.clipboard.writeText(searchTerm);
            title.textContent = uiLanguage === 'en' ? 'Copied · Ctrl+F to find' : '关键词已复制 · Ctrl+F 查找';
          } catch {
            title.textContent = 'Ctrl+F · ' + searchTerm;
            title.title = title.textContent;
          }
        };
        meta.append(find);
      }
      const userLabel=document.createElement('div');userLabel.textContent=[L('你'), question.filesLabel].filter(Boolean).join(' · ');userLabel.style.cssText='font-size:10px;font-weight:600;opacity:.65;';
      const userExcerpt=document.createElement('div');userExcerpt.textContent=question.text || (question.filesLabel ? '' : L('暂无可预览的用户输入'));userExcerpt.style.cssText='display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;max-width:100%;max-height:2.84em;overflow:hidden;line-height:1.42;overflow-wrap:anywhere;word-break:break-word;white-space:normal;';
      const assistantLabel=document.createElement('div');assistantLabel.textContent='Codex';assistantLabel.style.cssText='margin-top:5px;font-size:10px;font-weight:600;opacity:.65;';
      const assistantExcerpt=document.createElement('div');assistantExcerpt.textContent=(item.assistant||L('等待回复…')).replace(/\s+/g,' ').trim();assistantExcerpt.style.cssText='display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;max-width:100%;max-height:4.26em;overflow:hidden;line-height:1.42;overflow-wrap:anywhere;word-break:break-word;white-space:normal;'+(item.assistant?'':'opacity:.45;');if (question.isChoice) {
        title.textContent = item.title + ' · ' + (uiLanguage === 'en' ? 'Your choice' : '你的选择');
        card.dataset.historyTitle = title.textContent;
        card.style.flex = '0 0 auto';
        card.style.height = 'auto';
        card.append(meta, userExcerpt);
      } else if (item.questionOnly && !item.assistant) {
        card.style.flex='0 0 auto';
        card.style.height='auto';
        card.append(meta,userLabel,userExcerpt);
      } else {
        card.append(meta, userLabel, userExcerpt, assistantLabel, assistantExcerpt);
      }
      card.onclick=()=>{if(!historyDragStarted)focusHistoryTurn(item,card);};card.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();focusHistoryTurn(item,card);}};
      card.ondragstart=event=>{historyDragStarted=true;draggingHistoryText=item.text;event.dataTransfer.effectAllowed='copy';event.dataTransfer.setData('application/x-diy-input-history',item.text);event.dataTransfer.setData('text/plain',item.text);card.style.opacity='.55';};card.ondragend=()=>{draggingHistoryText='';card.style.opacity='1';setTimeout(()=>historyDragStarted=false,80);for(const composer of document.querySelectorAll('[data-codex-composer]'))composer.removeAttribute('data-diy-history-drop');};historyBody.append(card);
    }
  }
  function historyDropText(event){return event.dataTransfer?.getData('application/x-diy-input-history')||draggingHistoryText;}
  function onHistoryDragOver(event){const composer=event.target.closest?.('[data-codex-composer]');if(!composer||!historyDropText(event))return;event.preventDefault();event.dataTransfer.dropEffect='copy';composer.setAttribute('data-diy-history-drop','true');}
  function onHistoryDrop(event){const composer=event.target.closest?.('[data-codex-composer]'),text=historyDropText(event);if(!composer||!text)return;event.preventDefault();event.stopImmediatePropagation();composer.removeAttribute('data-diy-history-drop');const transfer=new DataTransfer(),content=text.trimEnd(),padded=content+'\n'+' '.repeat(Math.max(0,12000-content.length));transfer.setData('text/plain',padded);composer.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:transfer}));draggingHistoryText='';}
  document.addEventListener('dragover',onHistoryDragOver,true);document.addEventListener('drop',onHistoryDrop,true);
  compactCSS.textContent+='#diy-input-history [role="button"]:hover,#diy-input-history [role="button"]:focus-visible{background:var(--color-background-primary-ghost-hover,rgba(127,127,127,.12))!important;border-color:color-mix(in srgb,var(--codex-theme-accent-color,var(--color-accent,Highlight)) 65%,currentColor)!important;box-shadow:0 3px 10px rgba(0,0,0,.18)!important;outline:none;}[data-codex-composer][data-diy-history-drop="true"]{outline:2px solid var(--codex-theme-accent-color,var(--color-accent,Highlight))!important;outline-offset:2px!important;}';
  let recentSignature='',recentSource=null,recentActiveId='',recentOrder=previousVisibleIds;
  try{const saved=JSON.parse(localStorage.getItem(QUICK_ORDER_KEY)||'null');if(Array.isArray(saved))recentOrder=saved.filter(id=>typeof id==='string');}catch{}
  let overflowItems=[],allQuickItems=[],moreMenuState=null,lastRevealedSelection='';
  function saveDismissed(){try{localStorage.setItem('diy-dismissed-recent-conversations',JSON.stringify([...dismissedRecent]));localStorage.setItem('diy-dismissed-recent-at',JSON.stringify(dismissedAt));}catch{}}
  const dismissedRecent=new Set();
  try{const ids=JSON.parse(localStorage.getItem('diy-dismissed-recent-conversations')||'[]');if(Array.isArray(ids))ids.forEach(id=>dismissedRecent.add(id));}catch{}
  let dismissedAt={};try{dismissedAt=JSON.parse(localStorage.getItem('diy-dismissed-recent-at')||'{}')||{};}catch{}
  for(const id of dismissedRecent)if(!Number.isFinite(dismissedAt[id]))dismissedAt[id]=window.__diySidebarTimes?.['local:'+id]||0;
  // 旧版永久移除记录迁移：当前最新且重新有活动的会话应重新出现。
  if(!localStorage.getItem('diy-dismissed-recent-migrated')){
    const latest=window.__diySidebarRecent?.[0];if(latest){dismissedRecent.delete(latest.id);delete dismissedAt[latest.id];}
    try{localStorage.setItem('diy-dismissed-recent-migrated','1');localStorage.setItem('diy-dismissed-recent-conversations',JSON.stringify([...dismissedRecent]));}catch{}
  }
  try{localStorage.setItem('diy-dismissed-recent-at',JSON.stringify(dismissedAt));}catch{}
  let recentMenu=null;
  function closeRecentMenu(){recentMenu?.remove();recentMenu=null;moreMenuState=null;recentMoreButton.setAttribute('aria-expanded','false');}
  function recentMenuOutside(event){if(recentMenu&&!recentMenu.contains(event.target)&&!recentMoreButton.contains(event.target))closeRecentMenu();}
  function recentMenuKey(event){if(event.key==='Escape'&&recentMenu){const wasMore=!!moreMenuState;closeRecentMenu();if(wasMore)recentMoreButton.focus({preventScroll:true});}}
  document.addEventListener('pointerdown',recentMenuOutside,true);
  window.addEventListener('keydown',recentMenuKey,true);
  window.addEventListener('blur',closeRecentMenu);
  function projectHeaderFor(item){
    const thread=document.querySelector('[data-app-action-sidebar-thread-id="local:'+CSS.escape(nativeThreadKey(item))+'"]');
    const exact=item.projectId&&document.querySelector('[data-app-action-sidebar-project-row][data-app-action-sidebar-project-id="'+CSS.escape(item.projectId)+'"]');
    if(exact)return exact;
    const fromThread=thread?.closest('div[data-sidebar-project-kind]')?.querySelector('[data-app-action-sidebar-project-row]');
    if(fromThread)return fromThread;
    const label=normalizedTitle(item.project);
    return label?[...document.querySelectorAll('[data-app-action-sidebar-project-row]')].find(row=>normalizedTitle(row.getAttribute('data-app-action-sidebar-project-label')||row.innerText).includes(label)):null;
  }
  function projectNewChatButton(item){
    const header=projectHeaderFor(item),pattern=/开始新聊天|新建会话|新对话|Start new chat|New chat in|New conversation/i;
    const candidates=header?[...header.querySelectorAll('button,[role="button"]')]:[];
    return candidates.find(button=>pattern.test(button.getAttribute('aria-label')||button.getAttribute('title')||button.innerText||''));
  }
  async function waitForProjectNewChatButton(item){
    for(let attempt=0;attempt<12&&!disposed;attempt++){const button=projectNewChatButton(item);if(button&&!button.disabled)return button;await new Promise(resolve=>setTimeout(resolve,80));}
    return projectNewChatButton(item);
  }
  function findViewRouter(){
    const elements=[document.querySelector('[data-app-action-sidebar-thread-row]'),visibleComposer(),document.getElementById('app-shell-sidebar')].filter(Boolean),seenFibers=new Set(),seenValues=new Set();
    for(const element of elements){let fiber=element[Object.keys(element).find(key=>key.startsWith('__reactFiber'))];for(let depth=0;fiber&&depth<180&&!seenFibers.has(fiber);fiber=fiber.return,depth++){seenFibers.add(fiber);for(let dep=fiber.dependencies?.firstContext;dep;dep=dep.next){const value=dep.memoizedValue;if(!value||seenValues.has(value))continue;seenValues.add(value);if(typeof value.router?.navigate==='function')return value.router;}}}
    return null;
  }
  async function sendHostMessage(message){
    if(message?.type==='navigate-to-route'){const router=findViewRouter();if(router){await router.navigate(message.path,{state:message.state});return;}}
    const send=window.electronBridge?.sendMessageFromView;if(typeof send==='function'){await send.call(window.electronBridge,message);return;}throw new Error('host navigation unavailable');
  }
  async function createProjectConversation(item){
    const button=await waitForProjectNewChatButton(item);
    if(button){
      recordActiveUse({projectId:item.projectId});button.click();recentBar.title='';
      setTimeout(()=>{if(!disposed){recentSignature='';projectSignature='';mountPanel();}},180);
      setTimeout(()=>{if(!disposed){recentSignature='';projectSignature='';mountPanel();}},650);
      return;
    }
    if(item.projectId){
      recordActiveUse({projectId:item.projectId});
      await sendHostMessage({type:'navigate-to-route',path:'/',state:{focusComposerNonce:Date.now(),project:{type:'local',projectId:item.projectId}}});
      recentBar.title='';
      setTimeout(()=>{if(!disposed){recentSignature='';projectSignature='';mountPanel();}},180);
      setTimeout(()=>{if(!disposed){recentSignature='';projectSignature='';mountPanel();}},650);
      return;
    }
    throw new Error('project conversation unavailable');
  }
  function stateLabel(item){return L(item.running?'正在运行':item.failed?(item.state==='interrupted'?'运行已中断':'运行失败'):item.unknown?'状态未读取':item.completed?(item.viewed?'已完成 · 已查看':'已完成 · 未查看'):'空闲');}
  function openMoreMenu(projectId=null){
    closeRecentMenu();if(!quickBarEnabled)return;
    const menu=document.createElement('section');menu.id='diy-quickbar-more';menu.setAttribute('role','dialog');menu.setAttribute('aria-label',L('更多会话'));menu.style.cssText='position:fixed;z-index:2147483647;box-sizing:border-box;display:flex;flex-direction:column;width:min(420px,calc(100vw - 16px));height:360px;max-height:calc(100vh - 24px);padding:10px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);border-radius:10px;background:var(--color-background,#202123);color:inherit;box-shadow:0 10px 32px rgba(0,0,0,.28);font:12px system-ui;';
    const heading=document.createElement('div');heading.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:8px;';const title=document.createElement('strong');title.textContent=L('更多会话');const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label',L('关闭'));close.style.cssText='border:0;border-radius:4px;background:transparent;color:inherit;cursor:pointer;font-size:18px;';close.onclick=closeRecentMenu;heading.append(title,close);
    const search=document.createElement('input');search.type='search';search.placeholder=L('搜索会话或项目');search.setAttribute('aria-label',search.placeholder);search.style.cssText='box-sizing:border-box;width:100%;flex:0 0 auto;margin-bottom:8px;padding:7px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);border-radius:6px;background:transparent;color:inherit;font:12px system-ui;';
    const list=document.createElement('div');list.setAttribute('role','list');list.style.cssText='flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;';menu.append(heading,search,list);document.body.append(menu);recentMenu=menu;moreMenuState={menu,list,search,title,projectId,limit:50,signature:''};recentMoreButton.setAttribute('aria-expanded','true');
    search.oninput=()=>{if(!moreMenuState)return;moreMenuState.limit=50;moreMenuState.signature='';list.scrollTop=0;renderMoreMenu();};renderMoreMenu();positionMoreMenu();search.focus({preventScroll:true});
  }
  function positionMoreMenu(){if(!moreMenuState)return;const rect=recentDock.getBoundingClientRect(),menu=moreMenuState.menu,width=menu.getBoundingClientRect().width||420,height=menu.getBoundingClientRect().height;menu.style.left=Math.max(8,Math.min(window.innerWidth-width-8,rect.right-width))+'px';menu.style.top=Math.max(8,Math.min(window.innerHeight-height-8,rect.top-height-6))+'px';}
  function renderMoreMenu(){
    const state=moreMenuState;if(!state)return;const query=state.search.value.trim().toLocaleLowerCase();const source=state.projectId?allQuickItems.filter(item=>item.projectId===state.projectId):query?allQuickItems:overflowItems;
    const matches=source.filter(item=>!query||(item.project+' '+item.title).toLocaleLowerCase().includes(query)),visible=matches.slice(0,state.limit),signature=JSON.stringify([uiLanguage,query,state.limit,visible.map(item=>[item.id,item.title,item.project,item.running,item.completed,item.viewed,item.failed,item.unknown]),matches.length]);if(signature===state.signature)return;state.signature=signature;
    state.title.textContent=L('更多会话')+'  ·  '+matches.length;const existing=new Map([...state.list.querySelectorAll('[data-diy-more-thread-id]')].map(button=>[button.dataset.diyMoreThreadId,button])),keep=new Set(visible.map(item=>item.id));for(const [id,button]of existing)if(!keep.has(id))button.remove();state.list.querySelector('[data-diy-more-footer]')?.remove();
    visible.forEach((item,index)=>{
      let button=existing.get(item.id);if(!button){button=document.createElement('button');button.type='button';button.dataset.diyMoreThreadId=item.id;button.style.cssText='display:block;width:100%;min-width:0;margin-bottom:5px;padding:7px;border:1px solid transparent;border-radius:6px;background:transparent;color:inherit;text-align:left;cursor:pointer;';const label=document.createElement('div');label.dataset.moreLabel='';label.style.cssText='font:12px system-ui;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';const meta=document.createElement('div');meta.dataset.moreMeta='';meta.style.cssText='margin-top:3px;font:10px system-ui;opacity:.65;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';const badge=document.createElement('span');badge.dataset.moreState='';button.append(label,meta,badge);button.onclick=()=>{const current=allQuickItems.find(item=>item.id===button.dataset.diyMoreThreadId);closeRecentMenu();if(current)void openRecent(current);};button.oncontextmenu=event=>{const current=allQuickItems.find(item=>item.id===button.dataset.diyMoreThreadId);if(current)void showRecentMenu(event,current);};}
      button.querySelector('[data-more-label]').textContent=item.title;button.querySelector('[data-more-meta]').textContent=item.project;button.querySelector('[data-more-state]').textContent=item.unknown?'':stateLabel(item);button.dataset.tone=item.running?'running':item.failed?'failed':item.completed&&!item.viewed?'unread':'idle';button.title=item.project+' · '+item.title+' · '+stateLabel(item);button.style.borderColor=item.running?'#3b82f677':item.completed&&!item.viewed?'#f59e0b88':item.failed?'#ef444488':item.unknown?'#94a3b844':'#22c55e55';if(state.list.children[index]!==button)state.list.insertBefore(button,state.list.children[index]||null);
    });
    if(matches.length>state.limit){const more=document.createElement('button');more.type='button';more.dataset.diyMoreFooter='';more.textContent=L('再显示 50 条');more.style.cssText='width:100%;padding:8px;border:0;background:transparent;color:inherit;cursor:pointer;opacity:.65;';more.onclick=()=>{if(!moreMenuState)return;moreMenuState.limit+=50;renderMoreMenu();};state.list.append(more);}else if(!matches.length){const empty=document.createElement('div');empty.dataset.diyMoreFooter='';empty.textContent=L('没有匹配的会话');empty.style.cssText='padding:18px;text-align:center;opacity:.55;';state.list.append(empty);}
  }
  function revealActiveCard(){
    const index=recentItems.findIndex(item=>item.active);if(index<0)return;const key=recentItems[index].id+':'+index;if(key===lastRevealedSelection)return;lastRevealedSelection=key;const left=index*RECENT_STRIDE,right=left+RECENT_WIDTH;if(left<recentBar.scrollLeft)recentBar.scrollLeft=left;else if(right>recentBar.scrollLeft+recentBar.clientWidth)recentBar.scrollLeft=right-recentBar.clientWidth;
  }
  const recentDrafts=new Map();
  const recentThreadAliases=new Map();
  const normalizedTitle=value=>String(value||'').replace(/\s+/g,' ').trim().toLocaleLowerCase();
  const placeholderDraftTitle=value=>/^(新建会话|新建聊天|新对话|新聊天|new chat|new conversation|start new chat)$/i.test(normalizedTitle(value));
  function nativeThreadKey(item){return recentThreadAliases.get(item.id)?.clientThreadId||item.id;}
  function projectDraftsFor(source){
    const now=Date.now(),saved=Array.isArray(source)?source:[];
    for(const row of document.querySelectorAll('[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-id^="local:client-new-thread:"]')){
      const id=row.getAttribute('data-app-action-sidebar-thread-id')?.replace(/^local:/,'');
      if(!id)continue;
      const rowProps=props(row,p=>typeof p.hoverCardProjectId==='string'&&p.hoverCardProjectId.length>0);
      const projectId=rowProps?.hoverCardProjectId||null;
      const cached=nativeClient?.getCachedConversations?.().find(item=>item.id===id),canonical=cached?.sessionId&&saved.find(item=>item.id===cached.sessionId);
      if(canonical){recentThreadAliases.set(canonical.id,{clientThreadId:id,projectId,lastSeen:now});recentDrafts.delete(id);continue;}
      const title=row.getAttribute('data-app-action-sidebar-thread-title')?.trim()||recentDrafts.get(id)?.item.title||'新建会话';
      const project=rowProps?.hoverCardProjectLabel||(projectId?saved.find(item=>item.projectId===projectId)?.project:'非项目')||'项目会话';
      const persisted=saved.find(entry=>entry.id===id||(projectId&&entry.projectId===projectId&&!placeholderDraftTitle(title)&&normalizedTitle(entry.title)===normalizedTitle(title)));
      if(persisted){if(persisted.id!==id)recentThreadAliases.set(persisted.id,{clientThreadId:id,projectId,title,lastSeen:now});recentDrafts.delete(id);continue;}
      const prior=recentDrafts.get(id);
      const item={id,title,project,projectId,time:prior?.item.time||now,draft:true};
      recentDrafts.set(id,{item,lastSeen:now});
    }
    const drafts=[];
    for(const [id,alias] of recentThreadAliases){
      if(!saved.some(entry=>entry.id===id)||now-alias.lastSeen>30*60*1000)recentThreadAliases.delete(id);
    }
    for(const [id,record] of recentDrafts){
      const item=record.item;
      const persisted=saved.some(entry=>entry.id===id||(entry.projectId===item.projectId&&!placeholderDraftTitle(item.title)&&normalizedTitle(entry.title)===normalizedTitle(item.title)));
      if(persisted||now-record.lastSeen>30*60*1000){recentDrafts.delete(id);continue;}
      drafts.push(item);
    }
    return drafts;
  }
  async function nativeMenuWithRemove(row,item){
    let fiber=row[Object.keys(row).find(k=>k.startsWith('__reactFiber'))],menuProps=null,intl=null;
    for(let depth=0;fiber&&depth<45;fiber=fiber.return,depth++){
      if(!menuProps&&fiber.memoizedProps?.getItems&&fiber.memoizedProps?.children)menuProps=fiber.memoizedProps;
      for(let dep=fiber.dependencies?.firstContext;dep;dep=dep.next)if(dep.memoizedValue?.formatMessage)intl=dep.memoizedValue;
      if(menuProps&&intl)break;
    }
    if(!menuProps||!intl||!window.electronBridge?.showContextMenu)return false;
    await menuProps.onBeforeOpen?.();
    const items=await menuProps.getItems();
    const actions=new Map();
    function convert(list){return list.map(entry=>{
      actions.set(entry.id,entry);
      const label=entry.message?intl.formatMessage(entry.message,entry.messageValues):entry.id;
      return {id:entry.id,type:entry.type==='separator'||entry.type==='radio'?entry.type:undefined,checked:entry.type==='radio'?entry.checked===true:undefined,label:entry.type==='separator'?'':entry.type!=='radio'&&entry.checked===true?'✓ '+label:label,icon:typeof entry.icon==='string'?entry.icon:undefined,accelerator:entry.accelerator,enabled:entry.enabled??true,toolTip:entry.tooltipMessage?intl.formatMessage(entry.tooltipMessage,entry.tooltipMessageValues):undefined,submenu:entry.submenu?convert(entry.submenu):undefined};
    });}
    const nativeItems=convert(items);nativeItems.push({id:'diy-remove-separator',type:'separator'},{id:'diy-new-project-conversation',label:L('新建项目会话'),enabled:!!item.projectId&&(typeof window.electronBridge?.sendMessageFromView==='function'||!!projectNewChatButton(item))},{id:'diy-remove-quick-conversation',label:L('从快捷栏移除'),enabled:true});
    document.dispatchEvent(new PointerEvent('pointercancel'));
    const selected=await window.electronBridge.showContextMenu(nativeItems);
    const selectedId=typeof selected==='string'?selected:selected?.id;
    if(selectedId==='diy-new-project-conversation'){try{await createProjectConversation(item);}catch{recentBar.title=L('无法打开该项目的新会话，请从原生项目栏创建。');}}
    else if(selectedId==='diy-remove-quick-conversation')removeQuickItem(item);
    else if(selectedId){const action=actions.get(selectedId);if(action?.enabled!==false)action?.onSelect?.();}
    return true;
  }
  async function showRecentMenu(event,item){
    event.preventDefault();event.stopPropagation();closeRecentMenu();
    const x=event.clientX,y=event.clientY;
    const findRow=()=>document.querySelector('[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-id="local:'+CSS.escape(nativeThreadKey(item))+'"]');
    let row=findRow();
    if(!row&&item.projectId){
      const header=document.querySelector('[data-app-action-sidebar-project-row][data-app-action-sidebar-project-id="'+CSS.escape(item.projectId)+'"]');
      if(header?.getAttribute('aria-expanded')==='false'){header.click();await new Promise(r=>setTimeout(r,60));}
      for(let attempt=0;attempt<8&&!disposed;attempt++){
        row=findRow();if(row)break;
        const list=document.querySelector('[data-app-action-sidebar-project-list-id="'+CSS.escape(item.projectId)+'"]');
        const more=[...(list?.querySelectorAll('button,[role="button"]')||[])].find(e=>/^(展开显示|加载更多|显示更多|Show more|Load more)$/i.test(e.textContent.trim()));
        if(!more)break;more.click();await new Promise(r=>setTimeout(r,100));
      }
      row=findRow();
    }
    if(row&&!disposed){try{if(await nativeMenuWithRemove(row,item))return;}catch{}}
    // Even unloaded/projectless rows must retain working Open and Remove actions.
    const menu=document.createElement('div');menu.id='diy-quick-actions';menu.setAttribute('role','menu');menu.style.cssText='position:fixed;z-index:2147483647;min-width:180px;padding:5px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);border-radius:7px;background:var(--color-background,#202123);color:inherit;box-shadow:0 8px 24px rgba(0,0,0,.25);';
    for(const [label,action]of [[L('打开会话'),()=>void openRecent(item)],[L('从快捷栏移除'),()=>removeQuickItem(item)]]){const button=document.createElement('button');button.type='button';button.setAttribute('role','menuitem');button.textContent=label;button.style.cssText='display:block;width:100%;padding:7px 9px;border:0;border-radius:4px;background:transparent;color:inherit;text-align:left;cursor:pointer;font:12px system-ui;';button.onclick=()=>{closeRecentMenu();action();};menu.append(button);}recentMenu=menu;document.body.append(menu);const rect=menu.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(window.innerWidth-rect.width-8,x||recentBar.getBoundingClientRect().left))+'px';menu.style.top=Math.max(8,Math.min(window.innerHeight-rect.height-8,y||recentBar.getBoundingClientRect().top))+'px';
  }
  let nativeClient=null, nativeUnsubscribe=null, disposed=false, runtimeConnecting=false,uiRefreshTimer=null;
  const spinCSS=document.createElement('style');spinCSS.textContent='.diy-runtime-indicator{display:inline-block;width:7px;height:7px;border-radius:50%;background:#60a5fa;box-shadow:0 0 0 2px rgba(96,165,250,.18);flex:0 0 auto;margin-left:auto;}';document.head.append(spinCSS);
  function runtimeType(id){
    const row=document.querySelector('[data-app-action-sidebar-thread-id="local:'+CSS.escape(nativeThreadKey({id}))+'"]');
    const summaryProps=props(row,p=>p.threadSummary);
    const statusProps=props(row,p=>p.statusState);
    const domType=summaryProps?.threadSummary?.threadRuntimeStatus?.type||statusProps?.statusState?.type;
    if(domType)return domType;
    if(nativeClient){
      const cached=nativeClient.getCachedConversations().find(c=>c.id===id);
      const summary=nativeClient.threadStore?.getThreadSummaries?.().find(c=>c.conversationId===id);
      return (summary?.threadRuntimeStatus||cached?.threadRuntimeStatus)?.type;
    }
  }
  function isRuntimeActive(type){return type==='active'||type==='loading'||type==='running';}
  function isRunning(id){return isRuntimeActive(runtimeType(id));}
  function runtimeTypesFor(items){
    const types=new Map(),wanted=new Set(items.map(item=>item.id));
    if(nativeClient){
      const cache=new Map();for(const item of nativeClient.getCachedConversations?.()||[]){cache.set(item.id,item);if(typeof item.sessionId==='string'&&item.sessionId)cache.set(item.sessionId,item);if(item.sessionId&&item.sessionId!==item.id)recentThreadAliases.set(item.sessionId,{clientThreadId:item.id,lastSeen:Date.now()});}
      for(const [id,item]of cache){let execution;try{execution=nativeClient.getThreadExecutionState?.(item.id);}catch{}const type=runtimeStateFromCache(item,null,execution);if(wanted.has(id)&&type)types.set(id,type);}
      for(const item of nativeClient.threadStore?.getThreadSummaries?.()||[]){const cached=cache.get(item.conversationId),id=cached?.sessionId||item.conversationId;let execution;try{execution=nativeClient.getThreadExecutionState?.(cached?.id||item.conversationId);}catch{}const type=runtimeStateFromCache(cached,item,execution);if(wanted.has(id)&&type)types.set(id,type);}
    }
    const rows=new Map([...document.querySelectorAll('[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-id]')].map(row=>[row.getAttribute('data-app-action-sidebar-thread-id')?.replace(/^local:/,''),row]));
    for(const item of items){const row=rows.get(nativeThreadKey(item));if(!row)continue;const summaryProps=props(row,p=>p.threadSummary),statusProps=props(row,p=>p.statusState),type=summaryProps?.threadSummary?.threadRuntimeStatus?.type||(!nativeClient?statusProps?.statusState?.type:null);if(isRuntimeActive(statusProps?.statusState?.type))types.set(item.id,'active');else if(type&&!types.has(item.id))types.set(item.id,type);}
    return types;
  }
  const observedActive=new Set(previousRunningIds);
  try{const saved=JSON.parse(localStorage.getItem('diy-observed-running-v1')||'[]');if(Array.isArray(saved))for(const id of saved)if(typeof id==='string')observedActive.add(id);}catch{}
  let completedRecent={};try{completedRecent=JSON.parse(localStorage.getItem('diy-completed-recent')||'{}');if(!completedRecent||Array.isArray(completedRecent)||typeof completedRecent!=='object')completedRecent={};}catch{}
  function markCompletedViewed(id){
    const entry=completedRecent[id];if(!entry||entry.viewed)return false;entry.viewed=true;
    try{localStorage.setItem('diy-completed-recent',JSON.stringify(completedRecent));}catch{}return true;
  }
  function updateCompleted(items,runtimeTypes,activeId){
    let changed=false;const completedNow=[];
    for(const item of items){const type=runtimeTypes.get(item.id);
      if(isRuntimeActive(type)){observedActive.add(item.id);if(completedRecent[item.id]){delete completedRecent[item.id];changed=true;}}
      else if(type==='idle'){
        const wasRunning=observedActive.delete(item.id);let nativeUnread=false;try{nativeUnread=!!nativeClient?.getThreadHasUnreadTurn?.(nativeThreadKey(item));}catch{}
        if(wasRunning||(!completedRecent[item.id]&&nativeUnread)){completedRecent[item.id]={id:item.id,projectId:item.projectId,completedAt:Date.now(),viewed:item.id===activeId&&document.visibilityState==='visible'&&document.hasFocus()};completedNow.push(item.id);changed=true;}
      }else if(typeof type==='string'&&/error|fail|interrupt/i.test(type)){observedActive.delete(item.id);if(completedRecent[item.id]){delete completedRecent[item.id];changed=true;}}
    }
    const valid=new Set(items.map(item=>item.id));for(const id of observedActive)if(!valid.has(id))observedActive.delete(id);try{const saved=JSON.stringify([...observedActive]);if(localStorage.getItem('diy-observed-running-v1')!==saved)localStorage.setItem('diy-observed-running-v1',saved);}catch{}
    if(changed){const entries=Object.entries(completedRecent).sort((a,b)=>(b[1].completedAt||0)-(a[1].completedAt||0));let viewed=0;completedRecent=Object.fromEntries(entries.filter(([,entry])=>!entry.viewed||viewed++<100));try{localStorage.setItem('diy-completed-recent',JSON.stringify(completedRecent));}catch{}}return completedNow;
  }
  let initialModulePromise=null;
  async function loadInitialModule(){
    if(initialModulePromise)return initialModulePromise;
    initialModulePromise=(async()=>{
      const indexScript=[...document.scripts].map(script=>script.src).find(src=>/\/assets\/index-[^/]+\.js(?:$|[?#])/.test(src));
      if(!indexScript)throw new Error('app bundle unavailable');
      const source=await (await fetch(indexScript)).text();
      const match=source.match(/["'`](?:\.\/)?(app-initial-[^"'`]+\.js)["'`]/);
      if(!match)throw new Error('app initial bundle unavailable');
      return import(new URL(match[1],indexScript).href);
    })().catch(error=>{initialModulePromise=null;throw error;});
    return initialModulePromise;
  }
  function isNativeRuntimeClient(value){
    return value&&typeof value.getCachedConversations==='function'&&typeof value.subscribe==='function'&&typeof value.getConversation==='function'&&(value.threadStore||typeof value.getThreadExecutionState==='function');
  }
  function runtimeClientFromScope(entry,seenScopes){
    // Only inspect existing local bindings. Never depend on minified bundle export names.
    for(let scope=entry;scope&&!seenScopes.has(scope);scope=scope.parent){
      seenScopes.add(scope);
      if(!(scope.familyBindings instanceof Map))continue;
      for(const members of scope.familyBindings.values()){
        if(!(members instanceof Map))continue;
        const stored=members.get('local')?.value;
        try{
          if(isNativeRuntimeClient(stored))return stored;
          const value=typeof stored?.get==='function'?stored.get():null;
          if(isNativeRuntimeClient(value))return value;
        }catch{} // Disposed/lazy unrelated bindings must not prevent finding the client.
      }
    }
    return null;
  }
  function findNativeRuntimeClient(){
    const elements=[...document.querySelectorAll('[data-app-action-sidebar-thread-active="true"],[data-app-action-sidebar-thread-row],#app-shell-sidebar')];
    const seenFibers=new Set(),seenValues=new Set(),seenScopes=new Set();
    for(const element of elements){
      let fiber=element[Object.keys(element).find(key=>key.startsWith('__reactFiber'))];
      for(let depth=0;fiber&&depth<180&&!seenFibers.has(fiber);fiber=fiber.return,depth++){
        seenFibers.add(fiber);
        for(let dep=fiber.dependencies?.firstContext;dep;dep=dep.next){
          const value=dep.memoizedValue;if(!value||seenValues.has(value))continue;seenValues.add(value);
          if(isNativeRuntimeClient(value))return value;
          const entries=value instanceof Map?value.values():[value];
          for(const entry of entries){const client=runtimeClientFromScope(entry,seenScopes);if(client)return client;}
        }
      }
    }
    return null;
  }
  let runtimeLastAttempt=0;
  async function connectRuntime(){
    if(runtimeConnecting||nativeClient||disposed||Date.now()-runtimeLastAttempt<2000)return;
    runtimeConnecting=true;runtimeLastAttempt=Date.now();
    try{
      const client=findNativeRuntimeClient();if(!client||disposed)return;
      const refresh=()=>{if(!disposed)scheduleUIRefresh();},cleanups=[];
      // Modern subscribe() takes a typed descriptor, not a bare callback.
      // These native events have explicit cleanup functions and cover cache/meta/completion changes.
      if(typeof client.events?.addThreadSummariesCallback==='function'){
        cleanups.push(client.events.addThreadSummariesCallback(refresh));
        if(typeof client.events.addAnyConversationMetaCallback==='function')cleanups.push(client.events.addAnyConversationMetaCallback(refresh));
        if(typeof client.events.addTurnCompletedListener==='function')cleanups.push(client.events.addTurnCompletedListener(refresh));
      }else cleanups.push(client.subscribe(refresh));
      nativeClient=client;nativeUnsubscribe=()=>{for(const cleanup of cleanups)if(typeof cleanup==='function')cleanup();};recentSignature='';scheduleUIRefresh();
    }catch{}finally{runtimeConnecting=false;}
  }

  const recentProjectsSection=document.createElement('section');recentProjectsSection.id='diy-recent-projects';recentProjectsSection.setAttribute('aria-label',L('最近项目'));recentProjectsSection.style.cssText='display:flex;flex-direction:column;margin:4px 0 6px;';
  const recentProjectsTitle=document.createElement('div');recentProjectsTitle.textContent=L('最近项目');recentProjectsTitle.title=L('按主动使用排序；后台运行不会改变顺序');recentProjectsTitle.style.cssText='padding:5px 8px;opacity:.6;font:500 13px system-ui;';
  const recentProjectsList=document.createElement('div');recentProjectsList.setAttribute('role','list');recentProjectsSection.append(recentProjectsTitle,recentProjectsList);
  const recentProjectOpen=new Set(),projectRows=new Map();let projectSignature='';
  function recentProjectThreads(id){return (window.__diySidebarRecent||[]).filter(item=>item.projectId===id).sort((a,b)=>(usageState.threads[b.id]?.usedAt||b.lastUsed||b.createdAt||0)-(usageState.threads[a.id]?.usedAt||a.lastUsed||a.createdAt||0));}
  function projectPreviewRow(item){
    const button=document.createElement('button');button.type='button';button.dataset.diyProjectThreadId=item.id;button.className='sidebar-item hover:bg-primary-ghost-hover';button.style.cssText='display:block;width:100%;min-width:0;padding:5px 8px 5px 30px;border:0;border-radius:5px;text-align:left;color:inherit;background:transparent;font:12px system-ui;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    button.onclick=()=>{const current=(window.__diySidebarRecent||[]).find(entry=>entry.id===button.dataset.diyProjectThreadId);if(current)void openRecent(current);};button.oncontextmenu=event=>{const current=(window.__diySidebarRecent||[]).find(entry=>entry.id===button.dataset.diyProjectThreadId);if(current)void showRecentMenu(event,current);};return button;
  }
  function mountRecentProjects(){
    const root=document.getElementById('app-shell-sidebar');if(!root){recentProjectsSection.remove();return;}
    const pinned=[...root.querySelectorAll('[data-app-action-sidebar-section-toggle]')].find(e=>/^(置顶|Pinned)$/i.test(e.textContent.trim())),section=pinned?.closest('[class*="group/nav-section-title"]')?.parentElement;
    const priority=[...root.querySelectorAll('[role="list"][class*="priority-list"]')].find(node=>!node.closest('#diy-recent-projects'));
    const nativeList=priority||[...root.querySelectorAll('[role="list"]')].find(node=>!node.closest('#diy-recent-projects')&&node.querySelector('[data-app-action-sidebar-thread-row]'));
    if(section?.parentElement){if(section.nextElementSibling!==recentProjectsSection)section.insertAdjacentElement('afterend',recentProjectsSection);}
    else if(nativeList?.parentElement){if(nativeList.previousElementSibling!==recentProjectsSection)nativeList.insertAdjacentElement('beforebegin',recentProjectsSection);}
    else{recentProjectsSection.remove();return;}
    if(window.__diySidebarSnapshotReady!==true)return;
    const items=deriveRecentProjects(window.__diySidebarProjects||[],window.__diySidebarRecent||[],usageState);
    const signature=JSON.stringify([uiLanguage,items.map(item=>({id:item.id,name:item.name,threadId:item.threadId,open:recentProjectOpen.has(item.id),threads:recentProjectOpen.has(item.id)?recentProjectThreads(item.id).slice(0,5).map(t=>[t.id,t.title]):null}))]);if(signature===projectSignature)return;projectSignature=signature;
    const keep=new Set(items.map(item=>item.id));for(const [id,record]of projectRows)if(!keep.has(id)){record.row.remove();projectRows.delete(id);recentProjectOpen.delete(id);}
    items.forEach((item,index)=>{
      let record=projectRows.get(item.id);
      if(!record){
        const row=document.createElement('div');row.setAttribute('role','listitem');row.dataset.diyRecentProjectId=item.id;
        const head=document.createElement('div');head.style.cssText='display:flex;align-items:center;min-width:0;';
        const toggle=document.createElement('button');toggle.type='button';toggle.style.cssText='flex:0 0 22px;width:22px;height:28px;padding:0;border:0;border-radius:4px;background:transparent;color:inherit;cursor:pointer;font:12px system-ui;';toggle.onclick=event=>{event.stopPropagation();if(recentProjectOpen.has(item.id))recentProjectOpen.delete(item.id);else recentProjectOpen.add(item.id);projectSignature='';mountRecentProjects();};
        const open=document.createElement('button');open.type='button';open.dataset.diyRecentProjectOpenId=item.id;open.className='sidebar-item hover:bg-primary-ghost-hover';open.style.cssText='display:flex;align-items:center;gap:7px;flex:1;min-width:0;text-align:left;padding:5px 8px 5px 0;border:0;border-radius:6px;background:transparent;color:inherit;cursor:pointer;font:inherit;';
        const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('width','16');icon.setAttribute('height','16');icon.setAttribute('aria-hidden','true');icon.style.flexShrink='0';const folder=document.createElementNS('http://www.w3.org/2000/svg','path');folder.setAttribute('d','M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10H3Z');folder.setAttribute('fill','none');folder.setAttribute('stroke','currentColor');folder.setAttribute('stroke-width','1.5');icon.append(folder);
        const label=document.createElement('span');label.style.cssText='min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';open.append(icon,label);
        open.onclick=()=>{const current=deriveRecentProjects(window.__diySidebarProjects||[],window.__diySidebarRecent||[],usageState).find(p=>p.id===item.id);if(!current)return;const thread=(window.__diySidebarRecent||[]).find(t=>t.id===current.threadId&&t.projectId===current.id);recordActiveUse({projectId:current.id,id:thread?.id});if(thread)void openRecent(thread);else void createProjectConversation({projectId:current.id}).catch(()=>{open.title=L('当前客户端导航接口不可用，请从原生侧栏打开会话。');});};
        open.oncontextmenu=event=>{const header=projectHeaderFor({projectId:item.id,project:item.name});if(header){event.preventDefault();event.stopPropagation();header.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,view:window,button:2,clientX:event.clientX,clientY:event.clientY}));}};
        const list=document.createElement('div');list.setAttribute('role','list');head.append(toggle,open);row.append(head,list);record={row,toggle,open,label,list};projectRows.set(item.id,record);recentProjectsList.append(row);
      }
      record.label.textContent=item.name;record.open.title=item.name+' · '+L('打开最近使用的会话');record.open.setAttribute('aria-label',record.open.title);const opened=recentProjectOpen.has(item.id);record.toggle.textContent=opened?'▾':'▸';record.toggle.setAttribute('aria-expanded',String(opened));record.toggle.setAttribute('aria-label',L(opened?'收起项目会话':'展开项目会话')+' · '+item.name);record.list.hidden=!opened;
      if(opened){
        const threads=recentProjectThreads(item.id),visible=threads.slice(0,5),existing=new Map([...record.list.querySelectorAll('[data-diy-project-thread-id]')].map(button=>[button.dataset.diyProjectThreadId,button])),ids=new Set(visible.map(t=>t.id));for(const [id,button]of existing)if(!ids.has(id))button.remove();record.list.querySelector('[data-diy-project-more]')?.remove();record.list.querySelector('[data-diy-project-empty]')?.remove();
        visible.forEach((thread,i)=>{const button=existing.get(thread.id)||projectPreviewRow(thread);button.textContent=thread.title;button.title=thread.title;if(record.list.children[i]!==button)record.list.insertBefore(button,record.list.children[i]||null);});
        if(!threads.length){const empty=document.createElement('div');empty.dataset.diyProjectEmpty='';empty.textContent=L('暂无会话；点击项目名称新建');empty.style.cssText='padding:5px 8px 5px 30px;font:12px system-ui;opacity:.55;';record.list.append(empty);}else if(threads.length>5){const more=document.createElement('button');more.type='button';more.dataset.diyProjectMore='';more.textContent=L('更多会话')+' ('+threads.length+')';more.style.cssText='padding:5px 8px 5px 30px;border:0;background:transparent;color:inherit;opacity:.65;cursor:pointer;font:11px system-ui;';more.onclick=()=>openMoreMenu(item.id);record.list.append(more);}
      }
      if(recentProjectsList.children[index]!==record.row)recentProjectsList.insertBefore(record.row,recentProjectsList.children[index]||null);
    });
  }
  async function openRecent(item){
    recordActiveUse(item);dismissedRecent.delete(item.id);delete dismissedAt[item.id];saveDismissed();
    const row=document.querySelector('[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-id="local:'+CSS.escape(nativeThreadKey(item))+'"]');
    const navigation=props(row,p=>typeof p.href==='string'&&typeof p.onClick==='function'&&p.statusState);
    if(navigation){try{await navigation.onClick();recentBar.title='';return;}catch{}}
    const href=navigation?.href||'/local/'+encodeURIComponent(nativeThreadKey(item));
    try{await sendHostMessage({type:'navigate-to-route',path:href});recentBar.title='';}
    catch{recentBar.title=L('当前客户端导航接口不可用，请从原生侧栏打开会话。');}
  }
  let historyPanelWidth=320;try{let stored=localStorage.getItem('diy-history-panel-width');if(!localStorage.getItem('diy-history-panel-width-0412-migrated')){if(stored==='240'){localStorage.removeItem('diy-history-panel-width');stored=null;}localStorage.setItem('diy-history-panel-width-0412-migrated','1');}if(stored!==null&&stored.trim()!==''){const saved=Number(stored);if(Number.isFinite(saved))historyPanelWidth=saved;}}catch{}
  function clampHistoryPanelWidth(value){return Math.max(240,Math.min(Math.min(680,Math.floor(window.innerWidth*.58)),Math.round(value)));}
  const historyContainer=document.createElement('aside');historyContainer.id='diy-input-history-panel';historyContainer.setAttribute('aria-label',L('当前会话历史提问'));historyContainer.style.cssText='position:relative;display:flex;min-width:0;height:100%;overflow:hidden;border-left:1px solid color-mix(in srgb,currentColor 14%,transparent);background:var(--color-background);color:inherit;font:inherit;';
  function mountHistoryControls(docked,hideSettings=false){
    mountMetricsHeader();
    if(docked){
      if(panel.parentElement!==historyFooter)historyFooter.append(panel);
      if(historyCollapseButton.parentElement!==historyFooter)historyFooter.append(historyCollapseButton);
      panel.style.cssText='position:relative;display:flex;flex:0 0 auto;align-items:stretch;z-index:4;font:11px system-ui;';
      settingsButton.style.height='100%';renderThreadMetrics();return;
    }
    if(panel.parentElement!==document.body)document.body.append(panel);
    panel.style.cssText='position:fixed;right:8px;bottom:8px;z-index:2147483647;font:11px system-ui;';
    if(hideSettings)panel.style.display='none';
    settingsButton.style.removeProperty('height');
  }
  function applyHistoryPanelWidth(value,persist=false){historyPanelWidth=clampHistoryPanelWidth(value);historyContainer.style.flex='0 0 '+historyPanelWidth+'px';historyContainer.style.width=historyPanelWidth+'px';document.querySelector('.diy-output-panel-right-bridge')?.style.setProperty('--diy-output-panel-shift',historyPanelWidth+'px');if(persist)try{localStorage.setItem('diy-history-panel-width',String(historyPanelWidth));}catch{}}
  const historyResizeHandle=document.createElement('div');historyResizeHandle.setAttribute('role','separator');historyResizeHandle.setAttribute('aria-label',L('拖拽调整右侧会话栏宽度'));historyResizeHandle.setAttribute('aria-orientation','vertical');historyResizeHandle.tabIndex=0;historyResizeHandle.style.cssText='position:absolute;left:0;top:0;bottom:0;z-index:3;width:7px;transform:translateX(-3px);cursor:col-resize;touch-action:none;background:transparent;transition:background-color .12s;';
  let resizingHistoryPanel=false,historyResizePointer=0,historyResizeStartX=0,historyResizeStartWidth=0;
  historyResizeHandle.onpointerdown=event=>{if(event.button!==0)return;event.preventDefault();event.stopPropagation();resizingHistoryPanel=true;historyResizePointer=event.pointerId;historyResizeStartX=event.clientX;historyResizeStartWidth=historyPanelWidth;historyResizeHandle.setPointerCapture(event.pointerId);historyResizeHandle.style.background='#3b82f688';document.body.style.cursor='col-resize';document.body.style.userSelect='none';};
  historyResizeHandle.onpointermove=event=>{if(!resizingHistoryPanel||event.pointerId!==historyResizePointer)return;applyHistoryPanelWidth(historyResizeStartWidth+historyResizeStartX-event.clientX);};
  historyResizeHandle.onpointerup=historyResizeHandle.onpointercancel=event=>{if(!resizingHistoryPanel||event.pointerId!==historyResizePointer)return;resizingHistoryPanel=false;try{historyResizeHandle.releasePointerCapture(event.pointerId);}catch{}historyResizeHandle.style.background='transparent';document.body.style.removeProperty('cursor');document.body.style.removeProperty('user-select');applyHistoryPanelWidth(historyPanelWidth,true);};
  historyResizeHandle.onmouseenter=()=>{if(!resizingHistoryPanel)historyResizeHandle.style.background='#3b82f644';};historyResizeHandle.onmouseleave=()=>{if(!resizingHistoryPanel)historyResizeHandle.style.background='transparent';};
  historyResizeHandle.onkeydown=event=>{if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;event.preventDefault();applyHistoryPanelWidth(historyPanelWidth+(event.key==='ArrowLeft'?20:-20),true);};
  historyContainer.append(historyResizeHandle,historyPanel);
  function setHistoryCollapsed(value,persist=false){
    historyCollapsed=!!value;
    historyCollapseButton.title=L(historyCollapsed?'展开历史提问栏':'收起历史提问栏');historyCollapseButton.setAttribute('aria-label',historyCollapseButton.title);historyCollapseButton.setAttribute('aria-expanded',String(!historyCollapsed));
    if(persist)try{localStorage.setItem('diy-history-panel-collapsed',historyCollapsed?'on':'off');}catch{}
    mountInputHistoryPanel();
  }
  setHistoryCollapsed(historyCollapsed);
  function syncOutputPanelRightBridge(){
    const thread=document.querySelector('[class~="group/realtime-voice-thread"]'),panelOpen=rightPanelEnabled&&!historyCollapsed&&historyContainer.isConnected;
    const outputNode=panelOpen?[...document.querySelectorAll('[class~="group/summary-panel"]')].find(node=>/(?:输出内容|Output(?: content)?)/i.test(node.textContent||'')&&node.getClientRects().length>0&&!node.closest('[aria-hidden="true"]')):null;
    let origin=outputNode;while(origin&&!origin.classList.contains('origin-top-right'))origin=origin.parentElement;
    for(const stale of document.querySelectorAll('.diy-output-panel-right-bridge'))if(stale!==thread){stale.classList.remove('diy-output-panel-right-bridge');stale.style.removeProperty('--diy-output-panel-shift');}
    for(const stale of document.querySelectorAll('.diy-output-panel-right-portal'))if(stale!==origin)stale.classList.remove('diy-output-panel-right-portal');
    if(thread&&origin){thread.classList.add('diy-output-panel-right-bridge');thread.style.setProperty('--diy-output-panel-shift',historyPanelWidth+'px');origin.classList.add('diy-output-panel-right-portal');}
    else if(thread){thread.classList.remove('diy-output-panel-right-bridge');thread.style.removeProperty('--diy-output-panel-shift');}
  }
  let outputPanelBridgeTimer=null;
  function queueOutputPanelBridgeSync(){if(outputPanelBridgeTimer!==null)return;outputPanelBridgeTimer=setTimeout(()=>{outputPanelBridgeTimer=null;if(!disposed)syncOutputPanelRightBridge();},0);}
  function onOutputPanelBridgeKey(event){if(event.key==='Escape')queueOutputPanelBridgeSync();}
  document.addEventListener('pointerdown',queueOutputPanelBridgeSync,true);document.addEventListener('click',queueOutputPanelBridgeSync,true);window.addEventListener('keydown',onOutputPanelBridgeKey,true);window.addEventListener('blur',queueOutputPanelBridgeSync);
  function liveContentElement(element){
    if(!element?.isConnected||element.closest('[inert],[hidden],[aria-hidden="true"]'))return false;
    try{if(typeof element.checkVisibility==='function'&&!element.checkVisibility({checkVisibilityCSS:true}))return false;}catch{}
    const rect=element.getBoundingClientRect();return rect.width>0&&rect.height>0;
  }
  function visibleComposer(){return [...document.querySelectorAll('[data-codex-composer]')].find(liveContentElement);}
  function mainContentSurface(){
    // Newer Codex keeps inactive tabs and a duplicate titlebar main area mounted.
    const composerMain=visibleComposer()?.closest('[data-app-shell-focus-area="main"]');
    if(liveContentElement(composerMain))return composerMain;
    const candidates=[...document.querySelectorAll('[data-app-shell-focus-area="main"]')].filter(liveContentElement);
    const content=candidates.filter(node=>node.closest('main')||node.getAttribute('role')==='tabpanel'||node.getBoundingClientRect().height>window.innerHeight*.5);
    return content.sort((a,b)=>b.getBoundingClientRect().height-a.getBoundingClientRect().height)[0]||[...document.querySelectorAll('main[data-app-shell-main-surface],main')].find(liveContentElement)||null;
  }
  function mountInputHistoryPanel(){
    const pathname = findViewRouter()?.state?.location?.pathname || location.pathname;
    const settingsOpen = /^\/settings(?:\/|$)/.test(pathname);
    if (!rightPanelEnabled || settingsOpen) {
      if (settingsOpen) historyJumpRequest?.abort();
      historyContainer.remove();
      historyExpandButton.remove();
      mountHistoryControls(false, settingsOpen);
      syncOutputPanelRightBridge();
      return;
    }
    const main=mainContentSurface();
     if(!main?.parentElement){historyContainer.remove();historyExpandButton.remove();mountHistoryControls(false);syncOutputPanelRightBridge();return;}
    if(historyCollapsed){historyContainer.remove();mountHistoryControls(false,true);if(historyExpandButton.parentElement!==document.body)document.body.append(historyExpandButton);syncOutputPanelRightBridge();return;}
    historyExpandButton.remove();
    applyHistoryPanelWidth(historyPanelWidth);
    if(historyContainer.parentElement!==main.parentElement)main.insertAdjacentElement('afterend',historyContainer);
    mountHistoryControls(true);
    syncOutputPanelRightBridge();
  }
  let recentBarLastRect=null,recentBarParked=false,cachedComposerSurface=null,anchorRectFrame=0;
  function queueAnchorRect(){if(anchorRectFrame)return;anchorRectFrame=requestAnimationFrame(()=>{anchorRectFrame=0;if(disposed||!recentDock.isConnected||recentBarParked)return;const rect=recentDock.getBoundingClientRect();if(rect.width&&rect.height)recentBarLastRect={left:rect.left,top:rect.top,width:rect.width};});}
  const anchorResizeObserver=new ResizeObserver(queueAnchorRect);anchorResizeObserver.observe(recentDock);
  window.addEventListener('resize',queueAnchorRect);

  function mountRecentBarAnchor(){
    if(!quickBarEnabled)return false;
    if(!recentBarParked&&liveContentElement(cachedComposerSurface)&&cachedComposerSurface.nextElementSibling===recentDock)return true;
    const input=visibleComposer();
    const surface=input?.closest('[data-composer-surface-variant]');cachedComposerSurface=surface;
    if(surface?.parentElement){
      if(surface.nextElementSibling!==recentDock){
        const scroll=recentBar.scrollLeft;
        surface.insertAdjacentElement('afterend',recentDock);performanceStats.anchorMoves++;
        recentBar.scrollLeft=scroll;
      }
      if(recentBarParked){for(const key of ['position','left','top','width','z-index','margin-top'])recentDock.style.removeProperty(key);recentDock.style.position='relative';recentDock.style.width='100%';recentDock.style.marginTop='5px';recentBarParked=false;}
      queueAnchorRect();
      return true;
    }
    // Preserve the existing bar only while React replaces the composer subtree.
    if(!recentDock.isConnected&&recentBarLastRect){
      const r=recentBarLastRect;
      Object.assign(recentDock.style,{position:'fixed',left:r.left+'px',top:r.top+'px',width:r.width+'px',marginTop:'0',zIndex:'30'});
      document.body.append(recentDock);recentBarParked=true;
    }
    return false;
  }
  function selectedThreadId(){
    const route=routeLocation(),routeId=routeThreadId(route);
    const id=routeId||document.querySelector('[data-app-action-sidebar-thread-active="true"]')?.getAttribute('data-app-action-sidebar-thread-id')?.replace(/^local:/,'')||'';
    return [...recentThreadAliases].find(([,alias])=>alias.clientThreadId===id)?.[0]||id;
  }
  function classifyQuickItem(item,type,activeId){
    const running=isRuntimeActive(type),failed=typeof type==='string'&&/error|fail|interrupt/i.test(type),unknown=!type||type==='notLoaded',completed=type==='idle'&&!!completedRecent[item.id];
    return {...item,state:type||'unknown',running,failed,unknown,completed,viewed:completed&&!!completedRecent[item.id]?.viewed,active:item.id===activeId,lastUsed:usageState.threads[item.id]?.usedAt||item.lastUsed||item.createdAt||item.time||0};
  }
  function mountPanel(){
    if(disposed)return;performanceStats.uiRefreshes++;
    refreshRemoteConversation();
    if(!nativeClient&&!runtimeConnecting)void connectRuntime();
    if(window.__diySidebarSnapshotReady!==true){mountInputHistory();mountInputHistoryPanel();return;}
    const source=window.__diySidebarRecent||[],catalog=window.__diySidebarProjects||[];seedUsage(source,catalog);
    const candidates=[...source,...projectDraftsFor(source)],activeId=selectedThreadId();
    for(const [id,alias]of recentThreadAliases){const draft=usageState.threads[alias.clientThreadId];if(draft&&(draft.usedAt||0)>(usageState.threads[id]?.usedAt||0)){usageState.threads[id]={...draft};if(draft.projectId&&usageState.projects[draft.projectId]?.threadId===alias.clientThreadId)usageState.projects[draft.projectId].threadId=id;persistUsage();}}
    observeActiveUse(candidates,activeId);
    const types=runtimeTypesFor(candidates);updateCompleted(candidates,types,activeId);
    if(document.visibilityState==='visible'&&document.hasFocus())markCompletedViewed(activeId);
    mountInputHistory();mountRecentProjects();mountInputHistoryPanel();
    let restored=false;
    if(allowDismissedReturn)for(const item of candidates)if(dismissedRecent.has(item.id)&&(usageState.threads[item.id]?.usedAt||0)>(dismissedAt[item.id]||0)){dismissedRecent.delete(item.id);delete dismissedAt[item.id];restored=true;}
    if(restored)saveDismissed();
    const domDetails=new Map();for(const row of document.querySelectorAll('[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-id]')){const id=row.getAttribute('data-app-action-sidebar-thread-id')?.replace(/^local:/,'');if(!id)continue;const header=row.closest('div[data-sidebar-project-kind]')?.querySelector('[data-app-action-sidebar-project-row]');domDetails.set(id,{title:row.getAttribute('data-app-action-sidebar-thread-title'),project:header?.getAttribute('data-app-action-sidebar-project-label')});}
    allQuickItems=candidates.map(item=>{const details=domDetails.get(nativeThreadKey(item));return classifyQuickItem({...item,title:details?.title||item.title,project:details?.project||item.project},types.get(item.id),activeId);});
    const available=allQuickItems.filter(item=>!dismissedRecent.has(item.id)),plan=planQuickbar(available,recentOrder,activeId);recentOrder=plan.order;overflowItems=plan.overflow;
    try{const saved=JSON.stringify(recentOrder);if(localStorage.getItem(QUICK_ORDER_KEY)!==saved)localStorage.setItem(QUICK_ORDER_KEY,saved);}catch{}
    recentSource=source;recentActiveId=activeId;recentItems=plan.visible;recentMoreButton.hidden=!overflowItems.length;if(recentMoreButton.dataset.count!==String(overflowItems.length)||recentMoreButton.dataset.locale!==uiLanguage){recentMoreButton.dataset.count=String(overflowItems.length);recentMoreButton.dataset.locale=uiLanguage;const label=document.createElement('span'),count=document.createElement('b');label.textContent=L('更多');count.textContent=String(overflowItems.length);recentMoreButton.replaceChildren(label,count);}recentMoreButton.setAttribute('aria-label',L('更多会话')+' · '+overflowItems.length);renderMoreMenu();
    if(!quickBarEnabled){recentDock.remove();closeRecentMenu();return;}if(!mountRecentBarAnchor())return;
    const scroll=recentBar.scrollLeft;recentTrack.dataset.itemCount=String(recentItems.length);recentTrack.style.width=Math.max(0,recentItems.length*RECENT_STRIDE-RECENT_GAP)+'px';renderRecentWindow(true);recentBar.scrollLeft=Math.min(scroll,Math.max(0,recentBar.scrollWidth-recentBar.clientWidth));revealActiveCard();
  }
  setCapacityRetryEnabled(capacityRetryEnabled);
  mountPanel();
  function scheduleUIRefresh(){if(uiRefreshTimer!==null)return;uiRefreshTimer=setTimeout(()=>{uiRefreshTimer=null;if(!disposed)mountPanel();},200);}
  const uiObserver=new MutationObserver(records=>{
    if(disposed)return;
    const external=records.some(record=>!pluginMutation(record));
    if(external){mountRecentBarAnchor();scheduleUIRefresh();}
  });
  uiObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-app-action-sidebar-thread-active']});
  connectRuntime();
  function setEnabled(value){
    enabled=!!value;clearInterval(timer);timer=null;
    observer?.disconnect();
    document.documentElement.toggleAttribute('data-diy-sidebar-enabled',enabled);
    if(enabled){observer=new MutationObserver(records=>{if(records.some(record=>!pluginMutation(record)))scheduleProjectApply();});apply();}else{
      clearMarkers();
      restore();for(const b of buttons.values())b.remove();buttons.clear();
      for(const state of nativeStates.values()){try{if(state.showAll!==null)state.setExpanded?.(state.showAll);}catch{}}
      nativeStates.clear();status.textContent=L('已关闭 · 原生显示已恢复');
    }
    updateSettingsButton();
    try{localStorage.setItem(STORAGE,enabled?'on':'off');}catch{}
  }
  window[KEY]={version:VERSION,build:BUILD,takeRemoteRollout,get uiLanguage(){return uiLanguage;},get uiLanguagePreference(){return uiLanguagePreference;},setUiLanguagePreference,get enabled(){return enabled;},get quickBarEnabled(){return quickBarEnabled;},get rightPanelEnabled(){return rightPanelEnabled;},get allowDismissedReturn(){return allowDismissedReturn;},get capacityRetryEnabled(){return capacityRetryEnabled;},get stats(){return stats;},get performanceStats(){return {...performanceStats};},get runtimeConnected(){return !!nativeClient;},getCurrentProjectThreadIds:currentProjectThreadIds,getActiveThreadId:()=>recentActiveId,getObservedRunningIds:()=>[...observedActive],getQuickbarState:()=>({visible:recentItems.map(item=>({id:item.id,group:quickbarGroup(item),active:item.active,state:item.state})),overflow:overflowItems.length,order:recentOrder.slice()}),apply,refreshUI:mountPanel,refreshUpdateBadge,setEnabled,setQuickBarEnabled,setRightPanelEnabled,setAllowDismissedReturn,setCapacityRetryEnabled,dispose(){document.removeEventListener('click',onUserSidebarAction,true);window.removeEventListener('storage',onUsageStorage);document.removeEventListener('dragover',onHistoryDragOver,true);document.removeEventListener('drop',onHistoryDrop,true);anchorResizeObserver.disconnect();window.removeEventListener('resize',queueAnchorRect);if(anchorRectFrame)cancelAnimationFrame(anchorRectFrame);if(projectApplyTimer!==null)clearTimeout(projectApplyTimer);document.removeEventListener('click',queueOutputPanelBridgeSync,true);document.removeEventListener('pointerdown',queueOutputPanelBridgeSync,true);window.removeEventListener('keydown',onOutputPanelBridgeKey,true);window.removeEventListener('blur',queueOutputPanelBridgeSync);if(outputPanelBridgeTimer!==null)clearTimeout(outputPanelBridgeTimer);for(const stale of document.querySelectorAll('.diy-output-panel-right-bridge')){stale.classList.remove('diy-output-panel-right-bridge');stale.style.removeProperty('--diy-output-panel-shift');}for(const stale of document.querySelectorAll('.diy-output-panel-right-portal'))stale.classList.remove('diy-output-panel-right-portal');recentBar.removeEventListener('scroll',onRecentBarScroll);recentBar.removeEventListener('wheel',onRecentBarWheel);if(recentRenderFrame)cancelAnimationFrame(recentRenderFrame);if(uiRefreshTimer!==null)clearTimeout(uiRefreshTimer);if(capacityRetryTimer!==null)clearInterval(capacityRetryTimer);if(capacityRetryScanTimer!==null)clearTimeout(capacityRetryScanTimer);capacityRetryObserver?.disconnect();closeRecentMenu();document.removeEventListener('pointerdown',recentMenuOutside,true);window.removeEventListener('keydown',recentMenuKey,true);window.removeEventListener('blur',closeRecentMenu);disposed=true;uiObserver.disconnect();if(typeof nativeUnsubscribe==='function')nativeUnsubscribe();spinCSS.remove();setEnabled(false);compactCSS.remove();settingsButton.onclick=null;historyCollapseButton.onclick=null;historyExpandButton.onclick=null;historyExpandButton.remove();document.getElementById('diy-enhancement-settings')?.remove();settingsVersionBadge=null;window.removeEventListener('resize',positionOpenMetrics);window.removeEventListener('resize',positionMoreMenu);metricsObserver.disconnect();document.querySelectorAll('.diy-turn-usage').forEach(n=>n.remove());metricsButton.remove();metricsDetails.remove();historyPanel.remove();historyContainer.remove();panel.remove();recentDock.remove();recentBar.remove();recentProjectsSection.remove();window[KEY]={version:VERSION,disposed:true};}};
  setEnabled(enabled);
})();






