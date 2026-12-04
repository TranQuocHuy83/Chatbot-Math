import ast
import math
import re
from collections.abc import Mapping
from typing import Any

import sympy as sp

MAX_EXPRESSION_LENGTH = 500
MAX_EXPRESSION_NODES = 100
MAX_POWER = 100
VARIABLE_PATTERN = re.compile(r"[A-Za-z][A-Za-z0-9]{0,15}\Z")

CONSTANTS = {"pi": sp.pi, "E": sp.E}
FUNCTIONS = {
    "abs": sp.Abs,
    "acos": sp.acos,
    "asin": sp.asin,
    "atan": sp.atan,
    "cos": sp.cos,
    "exp": sp.exp,
    "ln": sp.log,
    "log": sp.log,
    "sin": sp.sin,
    "sqrt": sp.sqrt,
    "tan": sp.tan,
}

MATH_TOOL_DEFINITIONS = [
    {
        "type": "function",
        "name": "solve_equation",
        "description": "Giải một phương trình đại số theo biến được chỉ định.",
        "parameters": {
            "type": "object",
            "properties": {
                "equation": {
                    "type": "string",
                    "description": "Phương trình có đúng một dấu bằng, ví dụ x^2 - 5*x + 6 = 0.",
                },
                "variable": {
                    "type": "string",
                    "description": "Biến cần giải, ví dụ x.",
                },
            },
            "required": ["equation", "variable"],
        },
    },
    {
        "type": "function",
        "name": "differentiate",
        "description": "Tính đạo hàm biểu thức theo một biến, có thể chỉ định bậc đạo hàm.",
        "parameters": {
            "type": "object",
            "properties": {
                "expression": {"type": "string"},
                "variable": {"type": "string"},
                "order": {"type": "integer", "minimum": 1, "maximum": 8},
            },
            "required": ["expression", "variable"],
        },
    },
    {
        "type": "function",
        "name": "integrate",
        "description": "Tính nguyên hàm bất định của biểu thức theo một biến.",
        "parameters": {
            "type": "object",
            "properties": {
                "expression": {"type": "string"},
                "variable": {"type": "string"},
            },
            "required": ["expression", "variable"],
        },
    },
    {
        "type": "function",
        "name": "simplify",
        "description": "Rút gọn biểu thức đại số bằng SymPy.",
        "parameters": {
            "type": "object",
            "properties": {"expression": {"type": "string"}},
            "required": ["expression"],
        },
    },
    {
        "type": "function",
        "name": "evaluate",
        "description": "Thay các giá trị đã cho vào biểu thức và tính kết quả.",
        "parameters": {
            "type": "object",
            "properties": {
                "expression": {"type": "string"},
                "values": {
                    "type": "object",
                    "description": "Giá trị số cho từng biến, ví dụ {\"x\": 2}.",
                    "additionalProperties": {"type": "number"},
                },
            },
            "required": ["expression"],
        },
    },
]


class MathToolError(ValueError):
    pass


def _validate_variable(name: Any) -> sp.Symbol:
    if (
        not isinstance(name, str)
        or VARIABLE_PATTERN.fullmatch(name) is None
        or name in CONSTANTS
        or name in FUNCTIONS
    ):
        raise MathToolError("Tên biến không hợp lệ.")
    return sp.Symbol(name)


def _parse_expression(source: Any) -> sp.Expr:
    if not isinstance(source, str) or not source.strip():
        raise MathToolError("Biểu thức phải là chuỗi không rỗng.")
    if len(source) > MAX_EXPRESSION_LENGTH:
        raise MathToolError("Biểu thức quá dài.")

    try:
        tree = ast.parse(source.strip().replace("^", "**"), mode="eval")
    except SyntaxError as exc:
        raise MathToolError("Biểu thức không đúng cú pháp.") from exc
    if sum(1 for _ in ast.walk(tree)) > MAX_EXPRESSION_NODES:
        raise MathToolError("Biểu thức có quá nhiều thành phần.")

    def convert(node: ast.AST) -> sp.Expr:
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            if isinstance(node.value, float) and not math.isfinite(node.value):
                raise MathToolError("Số trong biểu thức phải hữu hạn.")
            return sp.Rational(str(node.value))
        if isinstance(node, ast.Name):
            if node.id in CONSTANTS:
                return CONSTANTS[node.id]
            if node.id.startswith("_") or node.id in FUNCTIONS:
                raise MathToolError("Tên trong biểu thức không được hỗ trợ.")
            return _validate_variable(node.id)
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            operand = convert(node.operand)
            return operand if isinstance(node.op, ast.UAdd) else -operand
        if isinstance(node, ast.BinOp):
            left = convert(node.left)
            right = convert(node.right)
            if isinstance(node.op, ast.Add):
                return left + right
            if isinstance(node.op, ast.Sub):
                return left - right
            if isinstance(node.op, ast.Mult):
                return left * right
            if isinstance(node.op, ast.Div):
                return left / right
            if isinstance(node.op, ast.Mod):
                return sp.Mod(left, right)
            if isinstance(node.op, ast.Pow):
                if not right.is_number or right.is_real is not True:
                    raise MathToolError("Số mũ phải là số thực.")
                if abs(float(right)) > MAX_POWER:
                    raise MathToolError("Số mũ quá lớn.")
                return left**right
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            function = FUNCTIONS.get(node.func.id)
            if function is not None and not node.keywords:
                if len(node.args) not in (1, 2) or (
                    len(node.args) == 2 and node.func.id != "log"
                ):
                    raise MathToolError("Số lượng đối số hàm không hợp lệ.")
                return function(*(convert(argument) for argument in node.args))
        raise MathToolError("Biểu thức chứa phép toán hoặc hàm không được hỗ trợ.")

    return convert(tree.body)


def _require_arguments(
    arguments: Any,
    required: set[str],
    optional: set[str] | frozenset[str] = frozenset(),
) -> Mapping[str, Any]:
    if not isinstance(arguments, dict):
        raise MathToolError("Tham số công cụ phải là một đối tượng.")
    if required - arguments.keys():
        raise MathToolError("Thiếu tham số bắt buộc cho phép tính.")
    if arguments.keys() - required - optional:
        raise MathToolError("Có tham số không được hỗ trợ cho phép tính.")
    return arguments


def _format_expression(expression: sp.Expr) -> str:
    if expression.has(sp.zoo, sp.nan, sp.oo, -sp.oo):
        raise MathToolError("Phép tính tạo ra kết quả không hữu hạn.")
    return sp.sstr(expression)


def _run_math_tool(name: str, arguments: Any) -> dict[str, Any]:
    if name == "solve_equation":
        args = _require_arguments(arguments, {"equation", "variable"})
        variable = _validate_variable(args["variable"])
        equation = args["equation"]
        if not isinstance(equation, str) or equation.count("=") != 1:
            raise MathToolError("Phương trình cần có đúng một dấu bằng.")
        left, right = equation.split("=", 1)
        solutions = sp.solve(
            _parse_expression(left) - _parse_expression(right),
            variable,
            dict=True,
        )
        return {
            "variable": str(variable),
            "solutions": [
                _format_expression(solution[variable]) for solution in solutions
            ],
        }

    if name == "differentiate":
        args = _require_arguments(
            arguments,
            {"expression", "variable"},
            {"order"},
        )
        order = args.get("order", 1)
        if type(order) is not int or not 1 <= order <= 8:
            raise MathToolError("Bậc đạo hàm phải là số nguyên từ 1 đến 8.")
        result = sp.diff(
            _parse_expression(args["expression"]),
            _validate_variable(args["variable"]),
            order,
        )
        return {"result": _format_expression(result)}

    if name == "integrate":
        args = _require_arguments(arguments, {"expression", "variable"})
        result = sp.integrate(
            _parse_expression(args["expression"]),
            _validate_variable(args["variable"]),
        )
        if result.has(sp.Integral):
            raise MathToolError("SymPy không tìm được nguyên hàm dạng đóng.")
        return {"result": _format_expression(result), "constant": "C"}

    if name == "simplify":
        args = _require_arguments(arguments, {"expression"})
        result = sp.simplify(_parse_expression(args["expression"]))
        return {"result": _format_expression(result)}

    if name == "evaluate":
        args = _require_arguments(arguments, {"expression"}, {"values"})
        values = args.get("values", {})
        if not isinstance(values, dict) or len(values) > 20:
            raise MathToolError("Các giá trị thay thế phải là một đối tượng nhỏ.")
        substitutions = {}
        for name, value in values.items():
            variable = _validate_variable(name)
            if type(value) not in (int, float) or (
                isinstance(value, float) and not math.isfinite(value)
            ):
                raise MathToolError("Giá trị thay thế phải là số hữu hạn.")
            substitutions[variable] = sp.Rational(str(value))

        result = sp.simplify(_parse_expression(args["expression"]).subs(substitutions))
        if result.free_symbols:
            missing = ", ".join(sorted(str(symbol) for symbol in result.free_symbols))
            raise MathToolError(f"Thiếu giá trị cho biến: {missing}.")
        formatted = _format_expression(result)
        output: dict[str, Any] = {"result": formatted}
        if result.is_number and result.is_real:
            output["approximation"] = str(sp.N(result, 12))
        return output

    raise MathToolError("Công cụ tính toán không được hỗ trợ.")


def run_math_tool(name: str, arguments: Any) -> dict[str, Any]:
    try:
        return _run_math_tool(name, arguments)
    except MathToolError:
        raise
    except (
        ArithmeticError,
        TypeError,
        ValueError,
        NotImplementedError,
        sp.SympifyError,
    ) as exc:
        raise MathToolError("SymPy không thể hoàn tất phép tính này.") from exc
