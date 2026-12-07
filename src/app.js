(() => {
  'use strict';
  const data = JSON.parse(document.getElementById('atlas-data').textContent);
  const engine = AtlasSearch.create(data);
  const el = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const icon = (id, extra='') => `<svg class="ico ${extra}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const link = (view, key='') => '#' + view + (key ? '/' + encodeURIComponent(key) : '');
  const input = el('search'), list = el('suggestions'), panel = el('suggest-panel'), content = el('content');
  let suggestions = [], active = -1, composing = false, current = null, pendingCardFocus = false, resultLimit = 24, toastTimer;
  const categoryPos = id => data.categories.findIndex(c => c.id === id);
  const number = n => String(n).padStart(2,'0');
  const urlFor = e => link(e.kind === 'manual' ? 'manual' : 'card', e.kind === 'manual' ? e.command : e.id);
  const docs = (e, label='官方文档') => `<a class="doc-link" href="${AtlasSearch.manualURL(engine.official.get(e.command).manual)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(e.title)} ${label}（联网，新窗口）">${label} ${icon('away')}</a>`;
  function announce(msg) { el('live').textContent = msg; }
  function toast(msg) {
    announce(msg); const t = el('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }
  function closeList() {
    suggestions = []; active = -1; panel.hidden = true; input.setAttribute('aria-expanded','false'); input.removeAttribute('aria-activedescendant');
  }
  function inputState() { el('clear').hidden = !input.value; document.querySelector('.key-hint').hidden = !!input.value; }
  function revealSearch() {
    const box=input.getBoundingClientRect();
    if (box.top<12 || box.bottom>innerHeight-12) el('search-form').scrollIntoView({block:'center',behavior:'instant'});
  }
  function conditionLabel(e, query) {
    if (['撤销提交','撤回提交'].includes(AtlasSearch.normalized(query))) {
      if (e.title === 'git revert') return '已推送／已共享：新建反向提交，不改写旧历史。';
      if (e.title === 'git reset --soft') return '未推送／未共享：撤回提交，把改动留在暂存区。';
    }
    return e.summary;
  }
  function showList() {
    inputState(); const q = input.value.trim(); suggestions = q ? engine.search(q, 8) : engine.defaults.slice(0,6);
    active = -1; input.removeAttribute('aria-activedescendant'); panel.hidden = false; input.setAttribute('aria-expanded','true');
    el('suggest-title').textContent = q ? '搜索建议 · 命令 / 用途' : '常用入口';
    el('suggest-empty').hidden = suggestions.length !== 0;
    list.innerHTML = suggestions.map((e,i) => `<li id="option-${i}" role="option" aria-selected="false" data-choice="${i}"><code>${esc(e.title)}</code><span class="suggest-desc">${esc(conditionLabel(e,q))}</span><span class="type-tag">${e.kind === 'card' ? '用法' : '索引'}</span></li>`).join('');
  }
  function selectOption(i) {
    if (!suggestions.length) return;
    active = (i + suggestions.length) % suggestions.length;
    Array.from(list.children).forEach((li,n) => li.setAttribute('aria-selected', String(n === active)));
    const selected = el('option-' + active); input.setAttribute('aria-activedescendant',selected.id);
    if (selected.offsetTop < list.scrollTop || selected.offsetTop + selected.offsetHeight > list.scrollTop + list.clientHeight) selected.scrollIntoView({block:'nearest'});
  }
  function go(hash, focusCard=false) {
    pendingCardFocus = focusCard; closeList();
    if (location.hash === hash || (!location.hash && hash === '#')) route(false); else location.hash = hash;
  }
  function choose(i) { const e = suggestions[i]; if (e) go(urlFor(e), true); }
  input.addEventListener('focus', () => { if (!composing) showList(); });
  input.addEventListener('click', () => { if (panel.hidden && !composing) showList(); });
  input.addEventListener('compositionstart', () => { composing = true; closeList(); });
  input.addEventListener('compositionend', () => { composing = false; showList(); });
  input.addEventListener('input', () => { inputState(); if (!composing) showList(); });
  input.addEventListener('keydown', event => {
    if (composing || event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') { if (!panel.hidden) {event.preventDefault(); closeList();} return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); if (panel.hidden) showList(); selectOption(active < 0 ? (event.key === 'ArrowDown' ? 0 : suggestions.length - 1) : active + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Enter' && !panel.hidden && active >= 0) {
      event.preventDefault(); choose(active);
    } else if (event.key === 'Tab' && !event.shiftKey && !panel.hidden && input.value.trim() && suggestions.length) {
      const e = suggestions[Math.max(0,active)];
      if (input.value !== e.title) { event.preventDefault(); input.value = e.title; showList(); selectOption(0); } else closeList();
    }
  });
  list.addEventListener('mousedown', ev => ev.preventDefault());
  list.addEventListener('click', ev => { const item = ev.target.closest('[data-choice]'); if (item) choose(Number(item.dataset.choice)); });
  el('clear').addEventListener('click', () => { input.value=''; input.focus(); showList(); });
  el('search-form').addEventListener('submit', ev => { ev.preventDefault(); if (composing) return; const q=input.value.trim(); if (q) {input.blur();go(link('search',q));} else {input.focus();showList();} });
  el('search-form').addEventListener('focusout', ev => { if (!el('search-form').contains(ev.relatedTarget)) closeList(); });
  document.addEventListener('pointerdown', ev => { if (!el('search-form').contains(ev.target)) closeList(); });
  document.addEventListener('keydown', ev => {
    if (ev.isComposing || ev.ctrlKey || ev.metaKey || ev.altKey || ev.defaultPrevented || ev.target.closest('input,select,textarea,[contenteditable="true"]')) return;
    if (ev.key === '/') { ev.preventDefault();revealSearch();input.focus();input.select(); }
  });
  el('skip-link').addEventListener('click', e => { e.preventDefault();content.tabIndex=-1;content.focus(); });
  function markNav(category, indexView) {
    el('category-nav').innerHTML = data.categories.map((c,n) => `<a class="side-nav-link${c.id===category ? ' active' : ''}" href="${link('learn',c.id)}"${c.id===category ? ' aria-current="page"' : ''}><span class="num">${number(n+1)}</span>${esc(c.name)}<span class="ct">${engine.cardsFor(c.id).length}</span></a>`).join('');
    [['nav-learn',!!category],['nav-index',!!indexView]].forEach(([id,state]) => {el(id).classList.toggle('active',state);if (state) el(id).setAttribute('aria-current','page'); else el(id).removeAttribute('aria-current');});
  }
  function heading(kicker,title,desc,count='') {
    return `<div class="section-head"><div><div class="section-kicker"><span class="hair"></span>${esc(kicker)}</div><h2>${esc(title)}</h2>${desc?`<p class="section-desc">${esc(desc)}</p>`:''}</div>${count ? `<span class="section-count">${esc(count)}</span>` : ''}</div>`;
  }
  function snippet(text, id, risk='') {
    return `<div class="snippet"><code>${esc(text)}</code><button type="button" class="copy-btn"${risk ? ` aria-describedby="risk-${esc(id)}"` : ''} aria-label="复制示例：${esc(text)}">${icon('copy')}<span>复制</span></button></div>${risk ? `<p class="risk" id="risk-${esc(id)}">${icon('warning')}<span><b>注意：</b>${esc(risk)}</span></p>` : ''}`;
  }
  function card(e) {
    return `<article class="command-card" id="entry-${e.id}" tabindex="-1" data-entry="${e.id}" aria-label="${esc(e.title)}"><div class="command-head"><h3>${esc(e.title)}</h3><a class="permalink" href="${urlFor(e)}" title="此条目的固定链接" aria-label="定位 ${esc(e.title)}">${icon('link')}</a></div>${snippet(e.example,e.id,e.risk)}<p class="command-summary">${esc(e.summary)}</p>${e.when?`<p class="when"><b>适用：</b>${esc(e.when)}</p>`:''}<div class="card-footer"><span class="card-chapter">${number(categoryPos(e.category)+1)} / ${esc(e.label)}</span>${docs(e)}</div></article>`;
  }
  function manualResult(e) {
    return `<article class="command-card result-manual" data-entry="${e.id}"><div class="command-head"><h3><a href="${urlFor(e)}">${esc(e.title)}</a></h3><span class="type-tag">索引</span></div><p class="command-summary">${esc(e.summary)}</p><div class="card-footer"><span class="card-chapter">${esc(e.label)}</span><a class="doc-link" href="${urlFor(e)}">查看条目 ${icon('arrow')}</a></div></article>`;
  }
  function back(view,k,label) { return `<a class="back-link" href="${link(view,k)}">${icon('arrow')}${esc(label)}</a>`; }
  function notFound() {
    markNav(null,false); content.innerHTML = heading('NOT FOUND','没有这个条目','这个链接的分类或条目编号不在本版手册里。')+back('learn','start','回到学习目录');
  }
  function learn(key) {
    const c = engine.categories.get(key); if (!c) return notFound(); const entries=engine.cardsFor(key), n=categoryPos(key), next=data.categories[n+1];
    markNav(key,false);
    const guide=n===0 ? c.tip+' 示例中的地址、文件名和分支名可替换为你自己的值。' : c.tip;
    content.innerHTML = heading('CHAPTER '+number(n+1)+' / '+c.eyebrow,c.name,c.intro,entries.length+' 个用法')+`<p class="tip">${icon('terminal')}<span>${esc(guide)}</span></p><div class="card-grid">${entries.map(card).join('')}</div><div class="chapter-next"><span class="muted">学习路径 ${number(n+1)} / ${number(data.categories.length)}</span><a href="${next ? link('learn',next.id) : '#index'}">${esc(next ? '下一章 · '+next.name : '浏览完整命令索引')} ${icon('arrow')}</a></div>`;
  }
  function relatedLinks(es) { return `<div class="related-links">${es.map(e=>`<a href="${urlFor(e)}" title="${esc(e.summary)}">${esc(e.title)}</a>`).join('')}</div>`; }
  function detail(id) {
    const e = engine.byId.get(id); if (!e || e.kind !== 'card') return notFound(); markNav(e.category,false);
    const related=(engine.byCommand.get(e.command)||[]).filter(x=>x.id!==id);
    content.innerHTML = back('learn',e.category,'返回「'+e.label+'」')+`<div class="detail-card">${card(e)}</div><section class="related"><h3>同一命令的其他用法</h3>${related.length ? relatedLinks(related) : '<p class="section-desc">本章没有拆分其他独立示例。</p>'}<div class="related-links"><a href="${link('manual',e.command)}">完整索引 · ${esc(AtlasSearch.commandName(e.command))} →</a></div></section>`;
  }
  function index(group) {
    if (group && !engine.groups.has(group)) return notFound(); markNav(null,true);
    const commands=data.official.commands.filter(c=>!group||c.group===group);
    content.innerHTML=heading('REFERENCE / A–Z','完整命令索引','以 Git '+data.official.version+' 的官方命令清单为准，不含第三方扩展、个人别名和非命令指南。',data.official.commands.length+' 个命令')+`<div class="index-toolbar"><label for="group-filter">官方分类 <select id="group-filter"><option value="">全部分类</option>${data.official.groups.map(g=>`<option value="${g.id}"${g.id===group?' selected':''}>${esc(g.name)}</option>`).join('')}</select></label><span>按名称 A–Z · ${commands.length} 条</span></div><div class="index-list">${commands.map(c=>`<a class="index-row" data-command="${c.name}" href="${link('manual',c.name)}"><code>${esc(AtlasSearch.commandName(c.name))}</code><p>${esc(c.summary)}</p>${icon('chevron')}</a>`).join('')}</div>`;
    el('group-filter').addEventListener('change', ev=>go(link('index',ev.target.value)));
  }
  function manual(key) {
    const c=engine.official.get(key); if (!c) return notFound(); const e=engine.byId.get('m-'+key), uses=engine.byCommand.get(key)||[];
    markNav(null,true);
    content.innerHTML=back('index',c.group,'返回「'+e.label+'」索引')+heading('MANUAL / '+e.label,e.title,c.summary,'命令索引')+`<section class="doc-detail"><h3>查阅完整参数</h3>${c.localManual ? snippet('git help '+key,e.id)+'<p>此示例只打开本机手册，不执行命令本身；需要本机已安装对应文档。</p>' : '<p>基准安装包未附此条目的 HTML 手册；功能与组件是否可用取决于你的 Git 发行版。</p>'}<div class="doc-actions">${docs(e,'打开在线官方手册')}<small class="card-chapter">在线手册可切换版本</small></div>${c.flags.length ? `<details class="flag-detail"><summary>从本版手册提取的可搜索参数（${c.flags.length}）</summary><div class="flags">${c.flags.map(f=>`<a href="${link('search',e.title+' '+f)}">${esc(f)}</a>`).join('')}</div></details>` : ''}</section>`+(uses.length ? `<section class="related"><h3>学习卡片 · ${uses.length} 个用法</h3>${relatedLinks(uses)}</section>` : '');
  }
  function results(q) {
    markNav(null,false); const hits=engine.search(q), es=hits.slice(0,resultLimit), ambiguous=['撤销提交','撤回提交'].includes(AtlasSearch.normalized(q));
    const note=ambiguous ? `<p class="tip">${icon('undo')}<span><b>先看是否已共享：</b>已推送的普通提交通常用 revert；仅本地、想保留改动时看 reset --soft。不要把 --hard 当作默认撤销。</span></p>` : '';
    content.innerHTML=heading('SEARCH / 全站检索','“'+q+'”','精确命令优先；用途、中文别名及参数按匹配度排列，匹配度相同时常用用法优先。',hits.length+' 个结果')+note+(es.length?`<div class="card-grid">${es.map(e=>e.kind==='card'?card(e):manualResult(e)).join('')}</div>${hits.length>es.length?`<button id="more-results" class="more-btn" type="button">显示更多（已显示 ${es.length} / ${hits.length}）</button>`:''}`:`<div class="empty-state"><h3>没有找到对应条目</h3><p>试试较短的中文说法、命令开头，或者一个参数。也可以去完整索引按名称找。</p><a class="shortcut" href="${link('search','查看改动')}">查看改动</a><a class="shortcut" href="${link('search','取消暂存')}">取消暂存</a><a class="shortcut" href="#index">完整命令索引 →</a></div>`);
    if (el('more-results')) el('more-results').addEventListener('click',()=>{const previous=resultLimit; resultLimit+=24;results(q);const firstNew=content.querySelectorAll('[data-entry]')[previous];if(firstNew){firstNew.tabIndex=-1;firstNew.focus({preventScroll:true});}announce('已显示 '+Math.min(resultLimit,hits.length)+' 个结果');});
  }
  function route(initial) {
    closeList(); const fragment=location.hash.slice(1), sep=fragment.indexOf('/'); const view=sep<0?fragment:fragment.slice(0,sep);
    let val=''; try { val=sep<0?'':decodeURIComponent(fragment.slice(sep+1)); } catch { val=''; }
    current={view:view||'learn', key:val}; resultLimit=24;
    if (current.view==='search') { input.value=val.slice(0,160);results(input.value); }
    else {
      input.value='';
      if (current.view==='learn') learn(val||'start');
      else if (current.view==='card') detail(val);
      else if (current.view==='index') index(val);
      else if (current.view==='manual') manual(val);
      else notFound();
    }
    inputState(); const title=content.querySelector('h2,h3')?.textContent || '手册'; document.title=title+' · Git 命令图鉴';
    if (!initial || fragment) {
      if (pendingCardFocus) {const target=content.querySelector('[data-entry],h2'); if(target){target.tabIndex=-1;target.focus({preventScroll:true});}}
      const target = fragment ? el('workspace') : document.body;
      requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'instant'}));
    }
    pendingCardFocus=false;announce(title);
  }
  async function copy(button) {
    const code=button.parentElement.querySelector('code'); if (!code) return; const text=code.textContent; let ok=false;
    try { if (navigator.clipboard && window.isSecureContext) {await navigator.clipboard.writeText(text);ok=true;} } catch { /* file contexts and permission policies can deny the modern API */ }
    if (!ok) {
      const temp=document.createElement('textarea');temp.value=text;temp.readOnly=true;temp.style.cssText='position:fixed;left:0;top:0;opacity:0;pointer-events:none';document.body.append(temp);temp.focus({preventScroll:true});temp.select();
      try {ok=document.execCommand('copy')===true;} catch {ok=false;} finally {temp.remove();button.focus({preventScroll:true});}
    }
    if (!ok) {const range=document.createRange();range.selectNodeContents(code);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);toast('浏览器未允许复制，已选中示例，请按 Ctrl+C 或 ⌘C。');return;}
    button.innerHTML=icon('check')+'<span>已复制</span>';button.classList.add('copied');toast('已复制整条示例命令');
    clearTimeout(button._copyTimer);button._copyTimer=setTimeout(()=>{button.innerHTML=icon('copy')+'<span>复制</span>';button.classList.remove('copied');},1600);
  }
  content.addEventListener('click',ev=>{const b=ev.target.closest('.copy-btn');if(b)copy(b);});
  window.addEventListener('hashchange',()=>route(false));
  // Re-selecting an already active link should still reveal the destination.
  document.addEventListener('click',ev=>{const a=ev.target.closest('a[href^="#"]');if(!a||ev.defaultPrevented||ev.ctrlKey||ev.shiftKey||ev.altKey||ev.metaKey||a.id==='skip-link')return;const url=new URL(a.href);if(url.hash===location.hash){ev.preventDefault();route(false);}});
  el('metrics').innerHTML=`<span><b>${data.categories.length}</b> 学习章节</span><span><b>${data.cards.length}</b> 用法卡片</span><span><b>${data.official.commands.length}</b> 索引命令</span>`;
  el('edition').textContent='INDEX EDITION / Git '+data.official.version;
  route(true);
})();
