# Runs the student's solution.py (Python 3.8+), started by codeRunner.js as
#   python -I -B __runner.py
# in a fresh temp folder.
#
# An audit hook is installed before the student's code runs. Audit hooks are
# called by CPython itself for sensitive operations and cannot be removed, so
# blocking an event here blocks it no matter how the student's code reaches it
# (builtins, os/nt functions pulled out of sys.modules, and so on).
#
# The hook never calls the student's code: it only looks at exact str, bytes
# and int values and uses functions bound as default arguments, so code that
# rebinds builtins or module attributes cannot change what it decides.
import sys
import builtins
import traceback  # loaded before the hook, for error reports


def _setup():
    import os

    if sys.version_info < (3, 8):
        # No audit hooks before 3.8. codeRunner passes --unsandboxed only when
        # the administrator set CODE_RUNNER_ALLOW_UNSANDBOXED=1.
        if '--unsandboxed' not in sys.argv:
            sys.stderr.write('Sandbox policy: Python 3.8 or later is required.\n')
            raise SystemExit(1)
        with open('solution.py', 'r', encoding='utf-8') as f:
            return f.read()

    sys.dont_write_bytecode = True
    # Imports normally load cached .pyc files with marshal.loads, which the
    # hook below blocks (hand-made bytecode is a known way past audit hooks).
    # Pointing the cache at an empty folder makes imports compile the standard
    # library from source instead, so marshal.loads is never needed.
    sys.pycache_prefix = os.path.join(os.getcwd(), '__no_pycache__')
    # Talk UTF-8 over the pipes, whatever the Windows code page is.
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding='utf-8')
        except Exception:
            pass
    windows = os.name == 'nt'
    sep = '\\' if windows else '/'

    def norm(p):
        p = os.path.abspath(p)
        return os.path.normcase(p) if windows else p

    workdir = norm(os.getcwd())
    roots = []
    for p in (sys.prefix, sys.base_prefix, sys.exec_prefix, sys.base_exec_prefix):
        if p and norm(p) not in roots:
            roots.append(norm(p))

    with open('solution.py', 'r', encoding='utf-8') as f:
        code = f.read()

    write_flags = 0
    for name in ('O_WRONLY', 'O_RDWR', 'O_APPEND', 'O_CREAT', 'O_TRUNC', 'O_EXCL'):
        write_flags |= getattr(os, name, 0)

    # Events blocked by name prefix.
    blocked_prefixes = (
        'subprocess.', 'os.system', 'os.exec', 'os.spawn', 'os.posix_spawn', 'os.fork',
        'os.startfile', 'os.kill', 'os.putenv', 'os.unsetenv', 'os.remove', 'os.rename',
        'os.rmdir', 'os.mkdir', 'os.symlink', 'os.link', 'os.chmod', 'os.chown',
        'os.truncate', 'os.utime', 'os.chdir', 'os.chflags', 'os.listdrives',
        'os.listvolumes', 'os.listmounts', 'os.add_dll_directory', 'os.setxattr',
        'os.removexattr', 'shutil.', 'socket.', 'ctypes.', 'winreg.', '_winapi.', 'msvcrt.',
        'mmap.', 'gc.', 'sys.monitoring', 'marshal.', 'pickle.', 'urllib.', 'http.',
        'ftplib.', 'smtplib.', 'poplib.', 'imaplib.', 'nntplib.', 'telnetlib.',
        'webbrowser.', 'sqlite3.', 'tempfile.', 'pdb', 'resource.', 'fcntl.', 'signal.'
    )
    # Events blocked by exact name.
    blocked_exact = frozenset((
        'sys._getframe', 'sys._current_frames', 'sys._current_exceptions', 'sys.settrace',
        'sys.setprofile', 'sys._settraceallthreads', 'sys._setprofileallthreads',
        'sys.addaudithook', 'sys.remote_exec', 'code.__new__', 'function.__new__'
    ))
    # Modules that only exist to reach the OS, the network or raw memory.
    # (Modules already loaded at start-up, like os, raise no import event: what
    # they can do is limited by the events above instead.)
    blocked_imports = frozenset((
        'subprocess', 'socket', '_socket', 'select', 'selectors', 'ssl', '_ssl', 'ctypes',
        '_ctypes', 'multiprocessing', '_multiprocessing', 'urllib', 'http', 'ftplib',
        'smtplib', 'poplib', 'imaplib', 'telnetlib', 'webbrowser', 'shutil', 'tempfile',
        'pty', 'fcntl', 'resource', 'winreg', '_winreg', '_winapi', 'msvcrt',
        'mmap', '_posixsubprocess', 'gc', 'marshal', 'pickle', '_pickle', 'sqlite3',
        '_sqlite3', 'asyncio', 'pdb', 'runpy', 'zipimport'
    ))
    protected_attrs = frozenset(('__code__', '__defaults__', '__kwdefaults__'))

    # Frozen standard-library modules (io, codecs, stat, ... on 3.11+) are also
    # unpacked with marshal.loads. Load them now, before the hook exists, so
    # later imports of them come from sys.modules.
    try:
        import _imp
        frozen = _imp._frozen_module_names()
    except Exception:
        frozen = ()
    for name in frozen:
        if name.startswith('__') or name.split('.')[0] in blocked_imports:
            continue
        try:
            __import__(name)
        except Exception:
            pass

    def readable(path, _type=type, _str=str, _bytes=bytes, _work=workdir, _roots=tuple(roots),
                 _sep=sep, _windows=windows):
        """True for a path inside the temp folder or the Python install."""
        t = _type(path)
        if t is _bytes:
            path = path.decode('utf-8', 'replace')
        elif t is not _str:
            return False
        p = path.replace('/', '\\').lower() if _windows else path
        if _windows and p.startswith('\\'):
            return False  # UNC and device paths
        absolute = (len(p) > 2 and p[1] == ':' and p[2] == '\\') if _windows else p.startswith('/')
        if not absolute:
            p = _work if p in ('', '.') else _work + _sep + p
        if ('..' + _sep) in (p + _sep):
            return False
        if p == _work or p.startswith(_work + _sep):
            return True
        for root in _roots:
            if p == root or p.startswith(root + _sep):
                return True
        return False

    def hook(event, args,
             _type=type, _str=str, _int=int, _len=len, _readable=readable,
             _PermissionError=PermissionError, _RuntimeError=RuntimeError, _ImportError=ImportError,
             _blocked=blocked_prefixes, _exact=blocked_exact, _blocked_imports=blocked_imports,
             _protected=protected_attrs, _write_flags=write_flags):
        if event == 'open':
            path, mode, flags = args[0], args[1], args[2]
            if _type(path) is _int:
                if path == 0 or path == 1 or path == 2:
                    return
                raise _PermissionError('Sandbox policy: file system access is restricted.')
            if (_type(mode) is _str and ('w' in mode or 'a' in mode or 'x' in mode or '+' in mode)) or \
                    (_type(flags) is _int and flags & _write_flags):
                raise _PermissionError('Sandbox policy: writing files is not allowed.')
            if not _readable(path):
                raise _PermissionError('Sandbox policy: file system access is restricted.')
            return
        if event == 'os.listdir' or event == 'os.scandir':
            path = args[0] if _len(args) else None
            if not _readable('.' if path is None else path):
                raise _PermissionError('Sandbox policy: file system access is restricted.')
            return
        if event == 'import':
            name = args[0]
            if _type(name) is _str and name.split('.')[0] in _blocked_imports:
                raise _ImportError("Sandbox policy: module '" + name + "' is restricted.")
            return
        if event == 'object.__setattr__':
            # Swapping a function's code is never needed. Its defaults may be
            # changed (namedtuple does), except on the path checker, whose
            # settings live in its defaults.
            if _len(args) > 1 and _type(args[1]) is _str and \
                    (args[1] == '__code__' or (args[0] is _readable and args[1] in _protected)):
                raise _RuntimeError('Sandbox policy: changing functions is not allowed.')
            return
        if event in _exact or event.startswith(_blocked):
            raise _RuntimeError('Sandbox policy: "' + event + '" is not allowed.')

    sys.addaudithook(hook)
    return code


_code = _setup()
del _setup

_ns = {'__name__': '__main__', '__builtins__': builtins}
try:
    exec(compile(_code, 'solution.py', 'exec'), _ns)
except SystemExit:
    raise
except BaseException as _e:
    # Show the student's frames only, not this runner's or the hook's.
    _te = traceback.TracebackException(type(_e), _e, _e.__traceback__)
    _te.stack = traceback.StackSummary.from_list(
        [f for f in _te.stack if not f.filename.endswith('__runner.py')])
    sys.stderr.write(''.join(_te.format()))
    sys.exit(1)
