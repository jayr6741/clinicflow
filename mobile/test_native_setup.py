import json
import plistlib
import tempfile
import unittest
from pathlib import Path
from native_setup import configure_ios, icon_png

class NativeSetupTest(unittest.TestCase):
    def test_runner_settings(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            r = root / 'ios/Runner'
            r.mkdir(parents=True)
            (r/'Info.plist').write_bytes(plistlib.dumps({'CFBundleName':'old'}))
            pbx = root/'ios/Runner.xcodeproj/project.pbxproj'
            pbx.parent.mkdir()
            block = 'buildSettings = {\n\tINFOPLIST_FILE = Runner/Info.plist;\n\tIPHONEOS_DEPLOYMENT_TARGET = 13.0;\n};'
            test_block = 'buildSettings = {\n\tIPHONEOS_DEPLOYMENT_TARGET = 16.0;\n};'
            pbx.write_text('\n'.join([block]*3+[test_block]))
            (root/'ios/Podfile').write_text("# platform :ios, '13.0'\n")
            configure_ios(root, generate_icons=False)
            self.assertEqual(pbx.read_text().count('CODE_SIGN_ENTITLEMENTS = Runner/Runner.entitlements;'), 3)
            self.assertEqual(pbx.read_text().count('IPHONEOS_DEPLOYMENT_TARGET = 15.0;'), 3)
            self.assertIn('IPHONEOS_DEPLOYMENT_TARGET = 16.0;', pbx.read_text())
            self.assertEqual(plistlib.loads((r/'Runner.entitlements').read_bytes()), {'keychain-access-groups': []})
            self.assertEqual(plistlib.loads((r/'Info.plist').read_bytes())['CFBundleDisplayName'], 'ClinicFlow')
            self.assertIn("platform :ios, '15.0'", (root/'ios/Podfile').read_text())
            configure_ios(root, generate_icons=False)
            self.assertEqual(pbx.read_text().count('CODE_SIGN_ENTITLEMENTS = Runner/Runner.entitlements;'), 3)
    def test_png_is_opaque_rgb(self):
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory)/'icon.png'
            icon_png(file, 32)
            data = file.read_bytes()
            self.assertEqual(data[:8], b'\x89PNG\r\n\x1a\n')
            self.assertEqual(data[25], 2)
if __name__ == '__main__':
    unittest.main()
