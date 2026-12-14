"""Generate standard Android/iOS Flutter runner files and add ClinicFlow source."""
from pathlib import Path
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
from native_setup import configure_ios, configure_android_icons
from mobile_env import install_mobile_env

ROOT = Path(__file__).resolve().parent
DEST = ROOT / 'app'
flutter = shutil.which('flutter') or shutil.which('flutter.bat')
if not flutter:
    sys.exit('Flutter SDK not found. Install Flutter 3.35+ and put flutter/bin on PATH.')
if DEST.exists():
    sys.exit('app/ already exists; move it aside before generating a fresh project.')
def run(*args, cwd=ROOT):
    subprocess.run([flutter, *args], cwd=cwd, check=True, shell=False)
run('create', '--platforms=android,ios', '--org', 'com.clinicflow',
    '--project-name', 'clinicflow_mobile', '--no-pub', str(DEST))
for item in ['lib', 'test']:
    shutil.rmtree(DEST / item, ignore_errors=True)
    shutil.copytree(ROOT / item, DEST / item)
shutil.copy2(ROOT / 'pubspec.yaml', DEST / 'pubspec.yaml')
install_mobile_env(ROOT, DEST)
manifest = DEST / 'android/app/src/main/AndroidManifest.xml'
xml = manifest.read_text(encoding='utf-8')
if 'android.permission.INTERNET' not in xml:
    pos = xml.index('>') + 1
    xml = xml[:pos] + '\n    <uses-permission android:name="android.permission.INTERNET" />' + xml[pos:]
xml = xml.replace('android:label="clinicflow_mobile"', 'android:label="ClinicFlow"')
# Protect encrypted Android token storage from cloud backups.
xml = xml.replace('<application', '<application android:allowBackup="false" android:fullBackupContent="false"', 1)
manifest.write_text(xml, encoding='utf-8')
ET.parse(manifest)
configure_ios(DEST)
configure_android_icons(DEST)
run('pub', 'get', cwd=DEST)
run('analyze', cwd=DEST)
run('test', cwd=DEST)
print('Ready. Set app/.env CLINICFLOW_BASE_URL, then run flutter run in app/. See README.md for release builds.')
if sys.platform == 'darwin':
    print('iOS: open app/ios/Runner.xcworkspace in Xcode after dependencies are installed, '
          'select your signing team, and test on a real iPhone.')
else:
    print('iOS project generated. Use macOS with Xcode to build the IPA.')
