"""Regression tests for the backend's bounded LRU cache helpers (stdlib only)."""
import ast
from collections import OrderedDict
import threading
from pathlib import Path
import unittest

SOURCE = Path(__file__).resolve().parents[1] / "backend" / "main.py"
TREE = ast.parse(SOURCE.read_text(encoding="utf-8"))
NODES = [n for n in TREE.body if isinstance(n, ast.FunctionDef) and n.name in {"_cache_get", "_cache_put"}]
assert {n.name for n in NODES} == {"_cache_get", "_cache_put"}, "backend cache helpers missing"
MODULE = ast.Module(body=NODES, type_ignores=[])
_CACHE_LOCK = threading.RLock()
exec(compile(MODULE, str(SOURCE), "exec"), globals())


class BackendCacheTests(unittest.TestCase):
    def test_hit_refreshes_recency(self):
        cache = OrderedDict([("old", 1), ("hot", 2)])
        self.assertEqual(_cache_get(cache, "old"), 1)
        self.assertEqual(list(cache), ["hot", "old"])

    def test_put_evicts_only_least_recently_used(self):
        cache = OrderedDict([("hot", 1), ("cold", 2)])
        _cache_get(cache, "hot")
        _cache_put(cache, "new", 3, 2)
        self.assertEqual(list(cache.items()), [("hot", 1), ("new", 3)])

    def test_capacity_is_enforced_for_all_metadata_caches(self):
        for limit in (500, 600, 3000):
            cache = OrderedDict()
            for value in range(limit + 7):
                _cache_put(cache, value, value, limit)
            self.assertEqual(len(cache), limit)
            self.assertEqual(next(iter(cache)), 7)
            self.assertEqual(next(reversed(cache)), limit + 6)


    def test_shared_cache_operations_are_thread_safe(self):
        cache = OrderedDict()
        failures = []

        def worker(offset):
            try:
                for value in range(1000):
                    key = (value + offset) % 120
                    _cache_put(cache, key, key, 64)
                    _cache_get(cache, key)
            except Exception as error:
                failures.append(error)

        threads = [threading.Thread(target=worker, args=(n,)) for n in range(8)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual(failures, [])
        self.assertLessEqual(len(cache), 64)

    def test_existing_backend_cache_limits_are_explicit(self):
        source = SOURCE.read_text(encoding="utf-8")
        self.assertIn("_cache_put(_LC, mid, (time.time(), out), 500)", source)
        self.assertIn("_cache_put(_TIT, m[\"id\"], (time.time(), ks), 600)", source)
        self.assertIn("_cache_put(_NT, r[\"id\"], text, 3000)", source)


if __name__ == "__main__":
    unittest.main()
