# Rework after round 2

All four reviews passed. The orchestrator, under the user's delegation, wants these gaps in
`packages/shared/src/receipt-check.ts` closed before merge, because the feature says non-USD
amounts are never recorded as USD. These rules override the spec's wording where they differ.
Update the briefs' doc comments to match, and add tests that fail first.

1. **A marker after a number stays with it across a line break.** The exception "unless a digit
   follows it" applies only when that digit is on the same line as the marker (any line break,
   `\n` or `\r`, ends it). `Total 22.50 EUR\n1 item $22.50` and `22.50 EUR\n1 item\n$22.50`
   must not be `ok` for 2250. The same goes for symbols (`22.50 €\n1 item $22.50`).
   `EUR 5.00`-style markers on one line keep working as now.
2. **A number with a bare decimal point or comma touching its start is not a number.** `.45 USD`,
   `$.45` and `,45 USD` must not count as 4500. They are skipped, not read as 45 cents.
3. **Space-grouped thousands are not split.** When a run of 1 to 3 digits has a currency marker
   before it and is followed, on the same line, by one space (including a no-break or thin space)
   and then a run starting with exactly 3 digits, neither part is a number: `$1 234.56` must not
   be `ok` for 23456 or for 100. Handle longer groups too (`$1 234 567.89`). An unmarked quantity
   before a price (`2 150.00 USD`) must still give 15000.

Out of scope: `($5.00)` and `$5.00-` credits, and everything else the reviews list as optional.

# Rework after round 3

The approver escalated (see `decision.md`). The orchestrator, under the user's delegation, takes
its recommendation. This overrides the spec's rule for unmarked numbers.

1. **An amount with no currency marker of its own never counts as USD**, even with two decimals
   and a `$` or `USD` elsewhere in the text. Return what `checkReceiptAmount` already returns for
   an unmarked amount in a text without any USD marker. The amount is accepted if it also appears
   elsewhere with its own USD marker and the other rules allow it.
   These must not be `ok`: `Total 22.50 euros\nSave $1 today` (2250),
   `Total 500.00 kr\nSave $5` (50000), `Total Rs. 500.00\nSave $5` (50000),
   `Total | 22.50 | eur\nSave $5` (2250), and `Total 45.00\nSave $5` (4500).
   `Total $45.00` and `Total 45.00 USD` must stay `ok`.
2. Remove code, tests and brief wording that only served the old rule.
3. Say in the README's email limits that a receipt whose amount has no `$` or `USD` next to it is
   refused, and that `1 234.56 USD` and `$1'234.56` are read as 234.56. Fix any other text (docs,
   tool description) that states the old rule. Tests that relied on it need a marked amount.

# Rework after round 5

The approver escalated again (see `decision.md`). The orchestrator, under the user's delegation,
takes its recommendation. This is meant to be the last change to the currency rules. In
`packages/shared/src/receipt-check.ts`, tests first:

1. **Dollar prefix with a space.** One of `FOREIGN_DOLLAR_PREFIXES`, as a whole uppercase word one
   same-line space before the `$`, makes the amount foreign: `Total AU $22.50`, `CA $22.50`,
   `HK $22.50`, `MX $22.50`, `C $22.50`. With a space, the single letters `A`, `S` and `R` do not count,
   so `Plan A $22.50` stays `ok`. `C` counts, but only for the amount next to it: it never makes a
   bare `$` elsewhere in the text unclear. `US $22.50` stays USD.
2. **More currencies written with `$`.** Add to both `FOREIGN_CODES` and `DOLLAR_CODES`, where
   missing: ARS, BBD, BMD, BND, BSD, BZD, CLP, COP, CVE, DOP, FJD, GYD, JMD, KYD, LRD, NAD, SBD,
   SRD, TTD, UYU, XCD. Leave out CUP and TOP, which are English words.
3. **Currency words after a `$` or `USD` amount.** A whole word, any letter case, at most one
   same-line space after the number, that names a foreign currency makes it foreign: at least
   peso(s), euro(s), pound(s), yen, yuan, rupee(s), real/reais, krona/kronor/krone/kroner, franc(s),
   and Canadian, Australian, Singapore or Hong Kong followed by dollar(s). Also the lower-case codes
   `cad`, `aud`, `eur`, `gbp`, `mxn`. `$22.50 US dollars` and `$22.50 dollars` stay `ok`.
   If "pound(s)" or "real" would refuse ordinary text such as `$5.00 pound cake`, leave that word out.
4. **Marker alone on the line above.** `USD\n22.50 kr`, `$\n22.50 kr` and `1.00 | USD\n45.00 kr` must
   not be `ok`: a USD marker on another line never belongs to the amount. This reverses the round 4
   allowance for `Total USD\n45.00`. A foreign marker there may keep refusing.
5. **README limits.** Say that a bare `$` in an email that names no other currency is taken as US
   dollars, that unlisted currency words and unusual line separators can be missed, and that the user
   should check the currency before approving. Update anything the points above changed.

**Accepted as documented limits, not to be reopened:** a bare `$` with no other sign of its currency,
currencies and words not listed above, U+2028-style line separators, `1 234.56 USD` read as 234.56,
credits written `($5.00)` or `$5.00-`, and genuine USD receipts refused by these rules.
