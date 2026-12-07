"""Exercise selected teaching examples in a disposable, purely local Git repo.
No user config, global writes, hooks, remote connections, or workspace Git edits.
"""
import json
import os
import shlex
import subprocess
import shutil
from contextlib import contextmanager
from uuid import uuid4
from pathlib import Path
from tempfile import TemporaryFile

ROOT = Path(__file__).resolve().parents[1]
CARDS = {row['title']: row for source in ['core', 'advanced'] for row in json.loads((ROOT / 'data' / (source+'.json')).read_text('utf-8'))}


@contextmanager
def fixture_root():
    # On recent Windows Python, mkdtemp's explicit 0700 creates a protected
    # directory even its calling AppContainer cannot subsequently open. Use a
    # unique workspace child with normal inherited rights (0700 on POSIX).
    base=(ROOT / ('.atlas-fixture-'+uuid4().hex)).resolve()
    assert base.parent==ROOT and base.name.startswith('.atlas-fixture-')
    base.mkdir(mode=0o777 if os.name=='nt' else 0o700)
    try:
        yield base
    finally:
        assert base.resolve().parent==ROOT and not base.is_symlink()
        def clear_readonly(func,path,exc):
            # Git object files are read-only on Windows. Only retry within this
            # freshly created fixture, and only for the read-only file attribute.
            import stat
            p=Path(path).resolve()
            if not isinstance(exc[1],PermissionError) or base not in p.parents or not p.is_file() or not (p.stat().st_file_attributes & stat.FILE_ATTRIBUTE_READONLY):
                raise exc[1]
            p.chmod(stat.S_IREAD | stat.S_IWRITE); func(path)
        shutil.rmtree(base, onerror=clear_readonly if os.name=='nt' else None)


def test_examples():
    with fixture_root() as base:
        path=base/'working'; path.mkdir()
        env = {k:v for k,v in os.environ.items() if not (k.startswith('GIT_') and k!='GIT_EXEC_PATH')}
        env.update(HOME=str(base), XDG_CONFIG_HOME=str(base), GIT_CONFIG_GLOBAL=str(base/'no-global-config'), GIT_CONFIG_NOSYSTEM='1', GIT_TERMINAL_PROMPT='0', LC_ALL='C', LANG='C')
        def git(*args):
            # File-backed capture also works under hosts that do not allow OS pipes.
            with TemporaryFile(dir=base) as out:
                p=subprocess.run(['git','--no-pager','-c','core.autocrlf=false','-c','commit.gpgSign=false','-c','core.hooksPath='+str(base/'no-hooks'),*args],cwd=path,env=env,stdout=out,stderr=subprocess.STDOUT)
                out.seek(0); msg=out.read().decode('utf-8',errors='replace').rstrip('\r\n')
                assert not p.returncode, (args,msg)
                return msg
        done=[]
        def example(title):
            cmd=shlex.split(CARDS[title]['example']); assert cmd[0]=='git'
            done.append(title)
            return git(*cmd[1:])
        example('git init --initial-branch'); git('config','user.name','Atlas Test');git('config','user.email','atlas@example.invalid')
        readme=path/'README.md';readme.write_text('first\n',encoding='utf-8');example('git add');example('git commit -m');first=git('rev-parse','HEAD')
        readme.write_text('second\n',encoding='utf-8');(path/'untracked.txt').write_text('not staged\n',encoding='utf-8')
        assert '+second' in example('git diff'); assert 'untracked.txt' in example('git status');assert not example('git diff --staged')
        example('git add'); assert '+second' in example('git diff --staged');example('git restore --staged')
        assert not example('git diff --staged');assert '+second' in example('git diff') and readme.read_text('utf-8')=='second\n'
        example('git add');example('git commit -m');second=git('rev-parse','HEAD');assert second!=first
        example('git reset --soft');assert git('rev-parse','HEAD')==first and '+second' in example('git diff --staged')
        example('git commit -m'); n=int(git('rev-list','--count','HEAD')); example('git revert');assert int(git('rev-list','--count','HEAD'))==n+1 and readme.read_text('utf-8')=='first\n'
        # Changing a commit message using --only must not consume already staged work.
        readme.write_text('third\n',encoding='utf-8');example('git add');example('git commit --amend --only -m'); assert git('show','HEAD:README.md')=='first' and '+third' in example('git diff --staged')
        example('git restore --staged');example('git restore');assert readme.read_text('utf-8')=='first\n' and (path/'untracked.txt').exists()
        example('git switch -c');assert git('branch','--show-current')=='feature/docs';example('git switch');assert git('branch','--show-current')=='main';example('git branch -d');assert 'feature/docs' not in git('branch','--list')
        print(f'PASS: {len(set(done))} distinct published command examples, verified with real local Git. No live remote or shared history was used.')


if __name__=='__main__': test_examples()
