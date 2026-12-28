import unittest
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from worker_config import get_worker_url


class WorkerConfigTests(unittest.TestCase):
    def test_dynamic_environment_config_uses_production_endpoint(self):
        config = '''
        const productionApi = "https://production.example.workers.dev";
        const stagingApi = "https://staging.example.workers.dev";
        window.NX_API = environment === "staging" ? stagingApi : productionApi;
        '''
        self.assertEqual(
            get_worker_url(config),
            "https://production.example.workers.dev",
        )

    def test_legacy_static_config_remains_supported(self):
        self.assertEqual(
            get_worker_url('window.NX_API = "https://legacy.example.workers.dev";'),
            "https://legacy.example.workers.dev",
        )

    def test_trailing_slash_is_removed(self):
        self.assertEqual(
            get_worker_url('const productionApi = "https://api.example.dev/";'),
            "https://api.example.dev",
        )

    def test_missing_endpoint_fails_closed(self):
        self.assertEqual(get_worker_url("window.NX_API = undefined;"), "")


if __name__ == "__main__":
    unittest.main()
