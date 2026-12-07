/* Run with: node --test tests/search.cjs. No npm dependencies. */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const AtlasSearch = require('../src/search.js');
const load = name => JSON.parse(fs.readFileSync(path.join(__dirname,'../data',name+'.json'),'utf8'));
const data={cards:[...load('core'),...load('advanced')],official:load('official'),categories:load('categories')};
const engine=AtlasSearch.create(data), find=q=>engine.search(q), first=q=>find(q)[0]?.title;

test('每张卡片均可按完整命令找到自己；目录按常用度排序',()=>{
  for(const c of data.cards){assert.equal(find(c.title)[0]?.id,c.id,c.title);assert.ok(engine.official.has(c.command),c.id);}
  for(const c of data.categories){const cards=engine.cardsFor(c.id);assert.ok(cards.length);assert.deepEqual(cards.map(e=>e.rank),cards.map(e=>e.rank).sort((x,y)=>x-y));}
});
test('官方所有条目均能按命令名检索，无第三方插件或非命令指南',()=>{
  for(const c of data.official.commands){const hits=find(AtlasSearch.commandName(c.name));assert.equal(hits[0]?.command,c.name,c.name);assert.ok(c.summary && /[\u3400-\u9fff]/.test(c.summary));}
  for(const missing of ['lfs','attributes','format-index'])assert.equal(engine.official.has(missing),false);
  assert.equal(first('cat-file'),'git cat-file');assert.equal(first('gitk'),'gitk');assert.equal(first('scalar'),'scalar');
});
test('中文别名、用途和中英文混搜命中正确用法',()=>{
  for(const q of ['取消暂存','撤销暂存','取消 git add','怎么取消gitadd'])assert.equal(first(q),'git restore --staged',q);
  assert.equal(first('查看改动'),'git diff');
  assert.equal(first('改上一次提交说明'),'git commit --amend --only -m');
  assert.equal(first('查看暂存区差异'),'git diff --staged');
  assert.equal(first('git diff --cached'),'git diff --staged');
});
test('撤销提交的搜索先提供已推送及未推送的保留改动选项',()=>{
  for(const q of ['撤销提交','撤回提交']){
    const list=find(q);assert.deepEqual(list.slice(0,2).map(x=>x.title),['git revert','git reset --soft']);
    assert.ok(!list.slice(0,2).some(x=>x.title.includes('--hard')));
  }
  assert.equal(first('撤销已推送的提交'),'git revert');assert.equal(first('未推送撤销提交'),'git reset --soft');
});
test('支持前缀、参数、大小写敏感短参数与手册中的冷门选项',()=>{
  assert.ok(first('git res').startsWith('git res'));assert.equal(first('  GIT   RESET   --HARD  '),'git reset --hard');
  assert.equal(first('restore --staged'),'git restore --staged');assert.ok(find('--staged').some(e=>e.title==='git diff --staged'));
  assert.ok(find('git diff --word-diff-regex').some(e=>e.kind==='manual' && e.command==='diff'));
  assert.equal(first('git branch -d'),'git branch -d');assert.ok(!find('git branch -D').some(e=>e.title==='git branch -d'));
  assert.equal(find('--flag-not-in-git-xyz').length,0);
});
test('搜索建议不会重复、限制条数，并能安静处理空白、异常输入',()=>{
  assert.ok(engine.defaults.length>=4);assert.ok(engine.search('git',8).length===8);
  for(const q of ['git','git status','git reset','撤销','--staged']){const list=find(q);assert.equal(new Set(list.map(x=>x.key)).size,list.length);}
  for(const q of ['', '   ', '!!!','__proto__','constructor','toString','<script>alert(1)</script>','这是一句肯定不存在的词xyz999'])assert.deepEqual(find(q),[]);
});
test('会覆盖未提交工作或改写共享历史的示例有明确警告',()=>{
  for(const t of ['git reset --hard','git restore','git commit --amend --only -m','git push --force-with-lease']){
    const e=find(t)[0];assert.equal(e.title,t);assert.ok(e.risk && e.risk.trim().length>=8,t);
  }
  const safe=find('取消暂存')[0];assert.match(safe.example,/^git restore --staged -- README\.md$/);assert.ok(safe.summary.includes('保留') || safe.summary.includes('不变'));
});
