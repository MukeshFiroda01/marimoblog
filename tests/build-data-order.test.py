import ast
from pathlib import Path
import unittest

SOURCE = Path(__file__).resolve().parents[1] / "scripts" / "build_data.py"


class PublicationBuildOrderTests(unittest.TestCase):
    def test_renderer_runs_before_publication_changed_flag_is_read(self):
        tree = ast.parse(SOURCE.read_text(encoding="utf-8"))
        render_line = None
        changed_line = None
        for node in ast.walk(tree):
            if isinstance(node, ast.Assign):
                if any(isinstance(target, ast.Name) and target.id == "publication" for target in node.targets):
                    if isinstance(node.value, ast.Call) and isinstance(node.value.func, ast.Name) and node.value.func.id == "render_publication":
                        render_line = node.lineno
                if any(isinstance(target, ast.Name) and target.id == "changed" for target in node.targets):
                    changed_line = node.lineno
        self.assertIsNotNone(render_line, "publication renderer assignment must exist")
        self.assertIsNotNone(changed_line, "changed flag assignment must exist")
        self.assertLess(render_line, changed_line, "publication must be assigned before publication['changed'] is read")


if __name__ == "__main__":
    unittest.main()
