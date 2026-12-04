import unittest

from backend.math_tools import MathToolError, run_math_tool


class MathToolTests(unittest.TestCase):
    def test_solve_equation_returns_symbolic_roots(self) -> None:
        result = run_math_tool(
            "solve_equation",
            {"equation": "x^2 - 5*x + 6 = 0", "variable": "x"},
        )

        self.assertEqual(result, {"variable": "x", "solutions": ["2", "3"]})

    def test_calculus_and_simplification_tools_return_sympy_results(self) -> None:
        self.assertEqual(
            run_math_tool(
                "differentiate",
                {"expression": "x^3 - 2*x", "variable": "x"},
            ),
            {"result": "3*x**2 - 2"},
        )
        self.assertEqual(
            run_math_tool(
                "integrate",
                {"expression": "x^2", "variable": "x"},
            ),
            {"result": "x**3/3", "constant": "C"},
        )
        self.assertEqual(
            run_math_tool("simplify", {"expression": "x + x"}),
            {"result": "2*x"},
        )

    def test_evaluate_requires_values_for_all_variables(self) -> None:
        result = run_math_tool(
            "evaluate",
            {"expression": "x^2 + 1", "values": {"x": 3}},
        )
        self.assertEqual(result["result"], "10")

        with self.assertRaisesRegex(MathToolError, "Thiếu giá trị cho biến"):
            run_math_tool("evaluate", {"expression": "x + y", "values": {"x": 1}})

    def test_expression_parser_rejects_function_execution_syntax(self) -> None:
        with self.assertRaises(MathToolError):
            run_math_tool(
                "simplify",
                {"expression": "__import__('os').system('echo blocked')"},
            )

    def test_math_tools_reject_unbounded_powers(self) -> None:
        with self.assertRaisesRegex(MathToolError, "Số mũ quá lớn"):
            run_math_tool("simplify", {"expression": "x^1000"})


if __name__ == "__main__":
    unittest.main()
