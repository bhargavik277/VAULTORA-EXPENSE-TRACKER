"""Helpers for building safe, RFC 4180 CSV responses.

All values are rendered as text. Every field is quoted when needed, and cells
that could be interpreted as spreadsheet formulas are prefixed so opening the
file in Excel or Sheets cannot execute them.
"""
import csv
import io
from collections.abc import Iterable, Sequence
from decimal import Decimal, InvalidOperation

# Characters that spreadsheet programs may treat as a formula prefix.
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")

MONEY_FORMATS = ("income", "expenses", "net", "total", "amount", "limit", "spent")


def _is_plain_number(text: str) -> bool:
    try:
        Decimal(text)
    except (InvalidOperation, ValueError):
        return False
    return True


def safe_cell(value: object) -> str:
    """Return a CSV-safe string for one cell."""
    if value is None:
        return ""
    if isinstance(value, Decimal):
        text = format(value, "f")
    elif isinstance(value, bool):
        text = "true" if value else "false"
    else:
        text = str(value)
    # A leading minus is a negative number, not a formula. Prefix only when
    # the cell starts with a formula operator and is not a plain number.
    if text.startswith(_FORMULA_PREFIXES) and not _is_plain_number(text):
        text = "'" + text
    # Quoting (including doubling of embedded quotes) is handled by the csv
    # writer in build_csv, so there is no double quoting here.
    return text


def build_csv(
    header: Sequence[object], rows: Iterable[Sequence[object]]
) -> str:
    """Serialize a header plus rows to CSV text ending with a newline."""
    buffer = io.StringIO()
    writer = csv.writer(
        buffer,
        quoting=csv.QUOTE_MINIMAL,
        lineterminator="\r\n",
    )
    writer.writerow([safe_cell(cell) for cell in header])
    for row in rows:
        writer.writerow([safe_cell(cell) for cell in row])
    return buffer.getvalue()


def csv_text(value: str) -> str:
    """Ensure a CSV body is text and ends with exactly one newline."""
    if not value.endswith("\n"):
        value += "\r\n"
    return value


def money(value: Decimal) -> str:
    """Render a Decimal with two decimals, no thousands separators."""
    return format(value.quantize(Decimal("0.01")), "f")