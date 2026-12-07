"""Refresh data/official.json from the installed Git, without network access.

Reads Git's own command list (not the binaries found on PATH), then indexes
option headings and the synopsis in the matching installed HTML manuals.
"""
import html
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GROUPS = {
    'Main Porcelain Commands': ('main', '日常命令'),
    'Ancillary Commands / Manipulators': ('manage', '配置与维护'),
    'Ancillary Commands / Interrogators': ('inspect', '检查与诊断'),
    'Interacting with Others': ('interop', '邮件与外部系统'),
    'Low-level Commands / Manipulators': ('write', '底层 · 写入'),
    'Low-level Commands / Interrogators': ('read', '底层 · 查询'),
    'Low-level Commands / Syncing Repositories': ('sync', '底层 · 传输'),
    'Low-level Commands / Internal Helpers': ('helpers', '底层 · 辅助'),
}
NON_COMMAND_HEADERS = {
    'User-facing repository, command and file interfaces',
    'Developer-facing file formats, protocols and other interfaces',
}
SOURCE_ARGS = ['--no-pager', 'help', '--all', '--no-external-commands', '--no-aliases']
SPECIAL_MANUALS = {'gitk': 'gitk', 'scalar': 'scalar', 'gitweb': 'gitweb'}


def git_output(args):
    env = dict(os.environ, LC_ALL='C', LANG='C', GIT_PAGER='cat')
    with tempfile.TemporaryFile(dir=ROOT) as output:
        subprocess.run(['git', *args], env=env, stdout=output, check=True, cwd=ROOT)
        output.seek(0)
        return output.read().decode('utf-8').strip('\r\n')


def parse_list(text):
    entries, current = {}, None
    for line in text.splitlines():
        if not line.strip() or line.startswith("See 'git help"):
            continue
        if not line.startswith(' '):
            if line in GROUPS:
                current = GROUPS[line][0]
            elif line in NON_COMMAND_HEADERS:
                current = None
            else:
                raise ValueError(f'Unrecognized Git heading; review before updating: {line}')
            continue
        if current is None:
            continue
        match = re.fullmatch(r'\s+([a-z0-9-]+)\s+(.+?)\s*', line)
        if not match:
            raise ValueError(f'Unrecognized command row: {line!r}')
        name, description = match.groups()
        if name in entries:
            raise ValueError(f'Duplicate command in help output: {name}')
        entries[name] = (current, description)
    if set(group for group, _ in entries.values()) != {g[0] for g in GROUPS.values()}:
        raise ValueError('Incomplete command-group list; refusing to overwrite the snapshot.')
    return entries


def text_only(fragment):
    return html.unescape(re.sub(r'<[^>]*>', '', fragment)).strip()


# Options, not words in explanatory paragraphs. [no-] expands to both spellings.
FLAG = re.compile(r'(?<![\w-])(--(?:\[no-\])?[A-Za-z0-9][A-Za-z0-9-]*|-[A-Za-z0-9])(?![\w-])')


def options_from_manual(source):
    chunks = re.findall(r'<dt\b[^>]*>(.*?)</dt>', source, re.I | re.S)
    synopsis = re.search(r'<h2\b[^>]*>SYNOPSIS</h2>(.*?)(?=<h2\b|\Z)', source, re.I | re.S)
    rows = [text_only(chunk) for chunk in chunks]
    option_lines = [row for row in rows if row.startswith('-')]
    if synopsis:
        option_lines.append(text_only(synopsis[1]))
    flags = set()
    for row in option_lines:
        for flag in FLAG.findall(row):
            if '[no-]' in flag:
                flags.update([flag.replace('[no-]', ''), flag.replace('[no-]', 'no-')])
            else:
                flags.add(flag)
    return sorted(flags)


def snapshot():
    version = git_output(['--version']).removeprefix('git version ')
    entries = parse_list(git_output(SOURCE_ARGS))
    docs = Path(git_output(['--html-path']))
    if not (docs / 'git-diff.html').is_file():
        sys.exit('Missing installed Git HTML manuals; keep the bundled snapshot or point Git at the matching manuals.')
    translations = json.loads((ROOT / 'data' / 'summaries.json').read_text('utf-8'))
    if set(entries) != set(translations):
        sys.exit(f'Update Chinese descriptions for this Git version first. Missing={sorted(set(entries)-set(translations))}; obsolete={sorted(set(translations)-set(entries))}')
    commands = []
    for name, (group, english) in sorted(entries.items()):
        manual = SPECIAL_MANUALS.get(name, f'git-{name}')
        local = docs / (manual + '.html')
        opts = options_from_manual(local.read_text('utf-8')) if local.is_file() else []
        commands.append(dict(name=name, group=group, summary=translations[name], english=english, manual=manual, flags=opts, localManual=local.is_file()))
    return dict(version=version, source='git help --all --no-external-commands --no-aliases', groups=[dict(id=i, name=n) for i, n in GROUPS.values()], commands=commands)


if __name__ == '__main__':
    data = snapshot()
    target = ROOT / 'data' / 'official.json'
    output = json.dumps(data, ensure_ascii=False, indent=1) + '\n'
    if '--check' in sys.argv:
        if json.loads(target.read_text('utf-8')) != data:
            sys.exit('Official index does not match this installation.')
        print('Snapshot matches the installed Git command list and local manual options.')
    else:
        with target.open('w', encoding='utf-8', newline='\n') as f:
            f.write(output)
    print(f"Git {data['version']}: {len(data['commands'])} commands in {len(data['groups'])} groups; {sum(len(item['flags']) for item in data['commands'])} indexed command/option pairs.")
