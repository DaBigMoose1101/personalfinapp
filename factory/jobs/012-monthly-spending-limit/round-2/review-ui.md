VERDICT: PASS

**Required changes**

None.

**Suggestions**

None new.

Round 1 had no required changes. Its key-warning note is fixed (`LimitSummary` returns a fragment with conditionals again). The equal weight of the two `total` lines was left as is because the spec gives both `className="total"`, which is a reasonable answer to an optional point.

Checked from the diff and styles.css (not rendered): no CSS changed; the tables and their aligned amounts are as before; money and dates use `formatCents`, `formatMonth` and `formatDay`; the shortfall is stated in words, not by color.
