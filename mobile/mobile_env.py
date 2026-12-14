"""Copy public configuration into the generated Flutter app without overwriting an existing file."""
from pathlib import Path
import shutil

def install_mobile_env(source: Path, destination: Path) -> None:
    template = source / '.env.example'
    configured = source / '.env'
    asset = destination / '.env'
    if not asset.exists():
        shutil.copy2(configured if configured.exists() else template, asset)
    shutil.copy2(template, destination / '.env.example')
    ignore = destination / '.gitignore'
    previous = ignore.read_text(encoding='utf-8') if ignore.exists() else ''
    if '.env' not in previous.splitlines():
        ignore.write_text(previous.rstrip() + '\n.env\n', encoding='utf-8')
