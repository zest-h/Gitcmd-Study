/* Deterministic offline search. Shared verbatim by the page and Node tests. */
const AtlasSearch = (() => {
  function normalized(value) {
    return String(value || '').normalize('NFKC').replace(/[`“”「」『』]/g, '').trim().replace(/\s+/g, ' ');
  }
  // Short flags in Git are case-sensitive: -d is not -D, -s is not -S.
  function key(value) {
    return normalized(value).split(' ').map(t => /^-[A-Za-z0-9]+$/.test(t) ? t : t.toLowerCase()).join(' ');
  }
  function titleMatch(title, q, flags) {
    if (!title.includes(q)) return false;
    if (!flags.length) return true;
    const tokens=title.split(' ');
    return flags.every(f => f.startsWith('--') ? tokens.some(t => t.startsWith(f)) : tokens.includes(f));
  }
  function zhKey(value) { return key(value).replace(/[\s，。！？、,.;!?：:]/g, ''); }
  function isHelpProgram(command) { return ['gitk', 'scalar', 'gitweb'].includes(command); }
  const commandName = command => isHelpProgram(command) ? command : 'git ' + command;
  const manualURL = manual => 'https://git-scm.com/docs/' + manual;
  function stableOrder(a, b) { return a.rank - b.rank || a.seq - b.seq; }
  // Ties use the author's usefulness rank, not fabricated usage analytics.

  function create(data) {
    const official = new Map(data.official.commands.map(c => [c.name, c]));
    const groups = new Map(data.official.groups.map(g => [g.id, g]));
    const categories = new Map(data.categories.map(c => [c.id, c]));
    const byId = new Map(), byCommand = new Map(), entries = [];
    const sectionOrder = new Map(data.categories.map((c, i) => [c.id, i]));
    const hints = {
      '取消暂存': ['git restore --staged'], '查看改动': ['git diff', 'git status'],
      '撤销提交': ['git revert', 'git reset --soft'], '撤回提交': ['git revert', 'git reset --soft'],
      '已推送撤销提交': ['git revert'], '撤销已推送的提交': ['git revert'], '未推送撤销提交': ['git reset --soft'],
      '撤销提交保留修改': ['git reset --soft'], '改上一次提交说明': ['git commit --amend --only -m'],
      '怎么取消gitadd': ['git restore --staged'], '取消gitadd': ['git restore --staged'],
      'gitdiff--cached': ['git diff --staged'], 'diff--cached': ['git diff --staged'],
      'gitconfig--globaluser.name': ['git config set --global user.name'], 'gitconfig--globaluser.email': ['git config set --global user.email'],
      '查看暂存区差异': ['git diff --staged'], '列出本地分支': ['git branch --list'],
      '修改最后一次提交信息': ['git commit --amend --only -m'], '解决合并冲突': ['git status', 'git merge --continue', 'git merge --abort'],
      'non-fast-forward': ['git fetch', 'git status', 'git pull --ff-only']
    };
    const intents = new Map(Object.entries(hints).map(([q, titles]) => [zhKey(q), titles]));
    function entry(raw) {
      const e = Object.assign({}, raw, {seq: entries.length});
      e.key = key(e.title); e.short = e.key.replace(/^git /, '');
      e.alt = (e.aliases || []).map(zhKey);
      e.textKey = zhKey(e.summary);
      e.exampleKey = key(e.example);
      e.flags = new Set(e.flags || (normalized(e.title + ' ' + (e.example || '')).match(/--[\w-]+|(?<!\S)-[A-Za-z0-9]+(?=\s|$)/g) || []));
      entries.push(e); byId.set(e.id, e);
      if (e.kind === 'card') {
        if (!byCommand.has(e.command)) byCommand.set(e.command, []);
        byCommand.get(e.command).push(e);
      }
    }
    for (const c of data.cards) entry({...c, kind: 'card', label: categories.get(c.category).name});
    for (const c of data.official.commands) {
      entry({id: 'm-' + c.name, kind: 'manual', title: commandName(c.name), command: c.name, summary: c.summary,
        flags: c.flags, group: c.group, label: groups.get(c.group).name, rank: 200, aliases: [c.english]});
    }
    for (const ref of byCommand.values()) ref.sort((a, b) => sectionOrder.get(a.category) - sectionOrder.get(b.category) || stableOrder(a,b));
    const popular = ['git status', 'git diff', 'git add', 'git commit -m', 'git log --oneline', 'git restore --staged'];
    const defaults = popular.map(t => entries.find(e => e.kind === 'card' && e.title === t)).filter(Boolean);
    function score(e, q, compact, words, flags, preferred) {
      if (e.key === q || e.short === q || e.exampleKey === q) return 1800;
      if (preferred >= 0) return 1650 - preferred;
      if (e.alt.includes(compact)) return 1470;
      if ((e.key.startsWith(q) || e.short.startsWith(q)) && titleMatch(e.key, q, flags)) return 1260;
      // For a documented flag, prefer a matching teaching example over a manual;
      // command + flag must be supported by the SAME entry, not just one token.
      if (flags.length) {
        if (!flags.every(f => e.flags.has(f) || (f.length >= 3 && [...e.flags].some(s => s.startsWith(f))))) return 0;
        const other = words.filter(t => !t.startsWith('-') && t !== 'git');
        if (other.length && !other.every(t => e.command === t || e.key.split(' ').includes(t) || e.exampleKey.split(' ').includes(t))) return 0;
        return flags.every(f => e.flags.has(f)) ? (e.kind === 'card' ? 1195 : 1160) : 990;
      }
      if (e.key.includes(q) || e.short.includes(q)) return 1100;
      // An explicit command prefix should not match the word “git” in an
      // unrelated Chinese description or English manual summary.
      if (q.startsWith('git ') && /^[a-z0-9-]+$/.test(words[1]) && !e.command.startsWith(words[1]) && !e.alt.some(a=>a.includes(compact))) return 0;
      if (e.exampleKey.includes(q)) return 1040;
      if (e.alt.some(a => a.includes(compact))) return 1010;
      if (e.textKey.includes(compact)) return 940;
      if (words.length > 1 && words.every(w => e.key.includes(w) || e.textKey.includes(zhKey(w)) || e.alt.some(a => a.includes(zhKey(w))))) return 890;
      // Short colloquial sentences can contain an exact meaningful alias. No
      // fuzzy character matching: preserve the distinction between keep/delete.
      if (/[\u3400-\u9fff]/.test(q) && e.alt.some(a => a.length >= 4 && compact.includes(a))) return 810;
      return 0;
    }
    function search(value, limit = Infinity) {
      const raw = normalized(value).slice(0, 160);
      const q = key(raw), compact = zhKey(raw);
      if (!q || !compact) return [];
      const words = q.split(' '), flags = words.filter(t => t.startsWith('-') && t !== '--').map(t => t.split('=')[0]);
      const preferred = intents.get(compact) || [];
      const out = entries.map(e => ({e, score: score(e, q, compact, words, flags, e.kind === 'card' ? preferred.indexOf(e.key) : -1)}))
        .filter(x => x.score > 0).sort((a,b) => b.score - a.score || stableOrder(a.e, b.e));
      // If exact same usage is a teaching card, its footer already links to the manual.
      const seen = new Set();
      return out.filter(({e}) => { if (seen.has(e.key)) return false; seen.add(e.key); return true; }).slice(0, limit).map(x => x.e);
    }
    const cardsFor = cat => entries.filter(e => e.kind === 'card' && e.category === cat).sort(stableOrder);
    return {search, cardsFor, defaults, byId, byCommand, official, groups, categories};
  }
  return {create, normalized, key, commandName, manualURL};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = AtlasSearch;
