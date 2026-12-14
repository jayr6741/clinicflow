import tempfile
import unittest
from pathlib import Path
from mobile_env import install_mobile_env

class MobileEnvTest(unittest.TestCase):
    def test_copy_and_preserve_configured_env(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            dest = root / 'app'
            dest.mkdir()
            (root / '.env.example').write_text('CLINICFLOW_BASE_URL=\n')
            (root / '.env').write_text('CLINICFLOW_BASE_URL=https://clinic.example\n')
            install_mobile_env(root, dest)
            self.assertEqual((dest / '.env').read_text(), (root / '.env').read_text())
            self.assertIn('.env', (dest / '.gitignore').read_text().splitlines())
            (dest / '.env').write_text('CLINICFLOW_BASE_URL=https://another.example\n')
            install_mobile_env(root, dest)
            self.assertIn('another.example', (dest / '.env').read_text())
            self.assertEqual((dest / '.gitignore').read_text().splitlines().count('.env'), 1)

    def test_fallback_template_when_source_env_absent(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            dest = root / 'app'
            dest.mkdir()
            (root / '.env.example').write_text('CLINICFLOW_BASE_URL=\n')
            install_mobile_env(root, dest)
            self.assertEqual((dest / '.env').read_text(), 'CLINICFLOW_BASE_URL=\n')

if __name__ == '__main__':
    unittest.main()
