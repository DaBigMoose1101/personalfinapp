Personal financial app starts here

Tracker and planner that runs locally, with an AI agent working through MCP tools.
Read [docs/architecture.md](docs/architecture.md) before designing or changing anything.

## Development

TypeScript in npm workspaces: a React and Vite dashboard served by a small server built on
Node's `http` module. Node runs the server's TypeScript directly, so only the dashboard has a
build step.

Needs Node 22.18 or newer (and the npm that comes with it).

```sh
npm ci        # install
npm run sample-data  # write a year of made-up finances (resets the sample set)
npm start     # build the dashboard, serve it, and print its address
npm test      # type check, then run the tests
```

Run `npm run sample-data` first, then `npm start`, and open the full link it prints, including
the part after `#`. The link changes at each launch and gives access to the data, so don't share
it. It shows the sample set unless you choose the Plaid sandbox or your real banks (below).

The server listens only on this computer, at `http://127.0.0.1:4827` by default. Set
`FINAPP_PORT` to a number from 1024 to 65535 to use another port, for example
`FINAPP_PORT=5000 npm start`. Stop it with Ctrl+C.

Data is kept outside the project, in `~/.local/share/personalfinapp`. Set `FINAPP_DATA_DIR` to
an absolute path to use another directory. `npm run sample-data` writes to the `sample` folder
inside it; each run replaces the sample accounts, liabilities, labels, rules, categories and
transaction months, clears your budgets and goals, the extra payment and terms you entered for
debt payoff (`debt-inputs.json`) and suggestions waiting for approval, empties the email receipts,
and removes your charts and metrics.

### Pages

The dashboard has three pages, linked at the top. Each has its own address, so reload, back and
forward keep you on it.

- **Home** (`/`): "At a glance", "Receipts to review", "Accounts" and "Spending limit".
- **Analysis** (`/analysis`): money in and out, the chat, the cash forecast, debt payoff,
  spending by category, ways to cut costs, charts, your metrics, budgets, goals, rules and
  categories, transactions and "Export".
- **Account** (`/account`): "Banks" (Plaid sandbox and real banks only), "Email" and "Import".

Until there is an account, Home and Analysis point you to the Account page. The line saying whose
data you see shows on all three. A page opened in a new tab may ask for the link `npm start`
printed; open that link once in the tab.

### Try the bank connection with Plaid's sandbox

The sandbox has made-up test banks, so no real bank or money is involved.

1. Sign up at [dashboard.plaid.com](https://dashboard.plaid.com) and copy your `client_id` and
   your **sandbox** secret from the keys page.
2. Create the key file, readable only by you:

   ```sh
   mkdir -p -m 700 ~/.config/personalfinapp
   (umask 077; touch ~/.config/personalfinapp/.env)
   chmod 600 ~/.config/personalfinapp/.env
   ```

   Open it in an editor and add:

   ```
   PLAID_CLIENT_ID=your-client-id
   PLAID_SECRET=your-sandbox-secret
   ```

3. Run `FINAPP_DATA_SET=sandbox npm start` and open the link it prints.
4. On the Account page, press "Connect a bank", then "Continue to Plaid". Pick any test bank and sign in with
   `user_good` / `pass_good`. Come back to the dashboard; the accounts appear on the Home
   page by themselves.

The app syncs each time it starts and when you press "Sync" under "Banks" on the
Account page, which also asks Plaid to check the bank again. Plaid does that in the background, so very new transactions may arrive at the next
sync. Card payments and transfers between accounts are labeled from Plaid's categories, so they
aren't counted as spending; you can change those labels like any other.

What is stored where:

- `~/.config/personalfinapp/.env`: your Plaid keys. The app reads them from this file only,
  never from environment variables.
- `~/.config/personalfinapp/plaid-items.sandbox.json`: one access token per connected bank, in
  plain text, readable only by you.
- `~/.local/share/personalfinapp/sandbox/`: accounts, transactions, debts, labels and how far
  each bank has been synced. No keys or tokens.

#### Signing in again

When a bank's login expires, the next sync (at launch or with "Sync") marks that bank under
"Banks" on the Account page as needing a new sign-in, and its data stops updating. Press "Sign in again", then
"Continue to Plaid", and sign in on Plaid's page. The app then syncs that bank from where it
stopped, with the same accounts, labels and history; new transactions may arrive at the next
sync. To try it, Plaid's sandbox can expire a login with `/sandbox/item/reset_login`.

Your agent can tell you which banks need it (`get_bank_connections`), but only you can do it, in
the dashboard.

Not yet possible: disconnecting a bank, or connecting a second login at the same bank.

#### Start over

1. Revoke the app's access at [my.plaid.com](https://my.plaid.com) **before** deleting anything.
   The items file holds the only copy of each access token, and deleting it doesn't end Plaid's
   access.
2. Stop the app, then delete both the data set's folder in the data directory (`sandbox` or
   `production`) and its items file (`plaid-items.sandbox.json` or `plaid-items.production.json`).

In production, the slots you used don't come back. Keep `plaid-slots.production.json`, so the app
keeps counting them.

### Connect your real banks (Plaid production)

Read [docs/security-check.md](docs/security-check.md) first, including the risks it lists.

1. Try the sandbox above first, including signing in again.
2. Get a Plaid Trial plan at [dashboard.plaid.com/trial-plan](https://dashboard.plaid.com/trial-plan)
   (Plaid offers it to new teams in the US and Canada). It allows **10 bank connections in total,
   for good**: removing a bank doesn't give its slot back.
3. Add your production secret to `~/.config/personalfinapp/.env`, beside the sandbox one:

   ```
   PLAID_PRODUCTION_SECRET=your-production-secret
   ```

4. Run `FINAPP_DATA_SET=production npm start` and open the link it prints.

Before each new connection the dashboard says that it uses a slot, and it shows how many are used.
That is the app's own count: it can miss a connection finished at Plaid just before you cancelled
or stopped the app, or one made outside the app. Plaid's dashboard has the true count. After
signing in on Plaid's page, don't press Cancel or stop the app until the bank appears. Don't pick
a bank that is already connected.

The app asks for up to 730 days of history, which can't be changed later; a bank may supply less.
The first sync waits about a minute, and older transactions arrive over later syncs.

On a paid Plaid plan, "Sync" may be billed, because it asks Plaid to check the bank again, and
each connected bank may carry a monthly charge.

Your production files:

- `~/.config/personalfinapp/plaid-items.production.json`: the access tokens, in plain text.
- `~/.config/personalfinapp/plaid-slots.production.json`: when each slot was used and for which
  bank. No tokens.
- `~/.local/share/personalfinapp/production/`: your accounts, transactions, debts and labels, in
  plain text.

The app refuses to use the items or slots file if other users can read it.

### Let the agent search your receipt email

You can connect an email inbox so that your agent can search it and read its messages, to find
receipts and submit them to the app (see "Receipts" below). Gmail, iCloud, Yahoo and Fastmail work.
Outlook and Hotmail don't, and there is no "Sign in with Google".

**Use a separate address that only receipts go to, not your personal inbox.** The agent can read
every message in the inbox you connect, and a personal one holds sign-in codes, password resets
and private mail. What the agent reads is sent to your AI provider: Anthropic for Claude, Google
for Gemini.

**The app password allows more than reading.** It lets any program that has it read, change and
delete mail, and usually send it. Only this app's code keeps to reading. The app keeps the
password in plain text in `~/.config/personalfinapp/email-inboxes.sandbox.json` or
`email-inboxes.production.json`, readable only by you.

For every provider you make a new address, turn on two-step sign-in, create an app password,
start the app in sandbox or production mode (above; sample mode shows made-up mail and connects
nothing), and connect the inbox under "Email" on the Account page.

#### Gmail

1. Create a new Google account at [accounts.google.com](https://accounts.google.com/signup), used only for receipts.
2. Turn on 2-Step Verification in that account, at [myaccount.google.com/security](https://myaccount.google.com/security).
3. Create an app password at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
   Give it a name such as "Personal Finance" and copy the 16 letters. If Google shows no app
   passwords, check that 2-Step Verification is on and not set up with security keys only.
4. Start the app: `FINAPP_DATA_SET=production npm start` (or `sandbox`), and open the link.
5. Under "Email" on the Account page, choose "Gmail", enter the full address and the app password, and press "Connect".

Changing that account's password revokes its app passwords.

#### iCloud

1. You need an Apple Account with an iCloud Mail address. Use one that only receipts go to.
2. Turn on two-factor authentication for it.
3. Sign in at [account.apple.com](https://account.apple.com), open "Sign-In and Security", then
   "App-Specific Passwords", and generate one.
4. Start the app: `FINAPP_DATA_SET=production npm start` (or `sandbox`), and open the link.
5. Under "Email" on the Account page, choose "iCloud", enter the `@icloud.com` address and that password, and press
   "Connect". The app signs in with the part before the `@`, as Apple says to, so an address on
   your own domain may not work.

#### Yahoo

1. Create a new Yahoo account used only for receipts.
2. Turn on two-step verification on its Account Security page.
3. On the same page, under "External connections", press "Create app password", then "Generate
   password". Yahoo doesn't offer app passwords to every account, and may refuse a new one until
   you have used the same browser for some days. Without one, use another provider.
4. Start the app: `FINAPP_DATA_SET=production npm start` (or `sandbox`), and open the link.
5. Under "Email" on the Account page, choose "Yahoo", enter the full address and the app password, and press "Connect".

#### Fastmail

1. Create an address used only for receipts, on a plan that includes IMAP (Basic doesn't).
2. Turn on two-step verification.
3. Go to Settings, "Privacy & Security", "Connected apps & API tokens", "Manage app passwords and
   access", "New app password". Give it access to mail (IMAP) only.
4. Start the app: `FINAPP_DATA_SET=production npm start` (or `sandbox`), and open the link.
5. Under "Email" on the Account page, choose "Fastmail", enter the full address and the app password, and press
   "Connect".

#### Getting receipts there

Give shops the new address, or forward receipts to it. Forward them **inline**, not as an
attachment: the agent can't open attachments or attached messages. Only the inbox is searched, so
move anything that landed in spam or was archived back into it. A rule in your main mailbox can
forward receipts automatically.

Ask the agent in a terminal, or in the chat on the Analysis page, which appears only once there is at least
one account (connected or imported).

Up to 5 inboxes can be connected, and each data set (sandbox, production) has its own. Connecting
an address again replaces its password. Of the mail, only what a submitted receipt needs is saved
(below); no message body is.
An agent you start yourself in a terminal may keep its own transcript, with the mail it read in it.

#### Receipts

Ask your agent to find receipts in the inbox. It submits each one with a merchant, an amount and a
date, and the app checks it: the amount must be written in the email, clearly in US dollars and
not as a refund; the date can't be in the future or before your bank data starts; and the same
email is only taken once. Then:

- If exactly one transaction has that exact amount, dated from 5 days before to 10 days after the
  receipt, the receipt is attached to it. "Not this receipt" in the transaction list, on the
  Analysis page, undoes that.
- If several do, you pick one under "Receipts to review" on the Home page, or say "None of these".
- If none does, it is suggested as an expense. It counts nowhere until you approve it, and you can
  edit it first. A matching transaction that arrives later takes its place, keeping your label, so
  the purchase isn't counted twice.

"Reject" and "Remove" are permanent: that email can't be submitted again.

Its limits:

- The merchant is not compared, because bank names often differ, so a match can be wrong. A
  different amount, such as a tip added later, is not matched.
- A bill paid more than 5 days before or 10 days after the receipt's date isn't matched, so an
  approved one can count twice until you press "Remove".
- Each transaction takes one receipt, and each email gives one expense: the total charged, without
  line items. Attachments can't be read.
- Refunds are recognized by their wording, and an unclear currency is refused even if it was in US
  dollars.
- The `$` or `USD` must be written directly with the amount, on the same line, as in `$45.00` or
  `45.00 USD`. `Total 45.00`, `45.00 $`, `USD: 45.00` and `USD` on the line above are refused.
- A bare `$` in an email that names no other currency is taken as US dollars. Unlisted currency
  words and unusual line separators can be missed, so check the currency before you approve.
- Grouped thousands can be misread: `1 234.56 USD` and `1'234.56 USD` are read as 234.56, and
  `$1'234.56` as 1.
- A forecast, spending limit, cost cuts and debt payoff ignore an approved expense dated outside
  your bank data.
- Email expenses belong to no account and change no balance.

At most 100 receipts wait at once. The app saves each one's merchant, amount and date with the
email's subject and arrival time, never its body, in `email-receipts.json` in the data folder.
Removing an inbox keeps them.

#### Removing access

Press "Remove" beside the inbox, **and revoke the app password at the provider**, on the page
where you made it. Removing only makes the app forget it.

### What the AI can see

The AI has no access to your bank accounts. It reads only what the app has already saved: what the
server pulled from Plaid and what you imported or entered. It gets no key, token, bank login or
Plaid link, and no tool of the app contacts Plaid or changes a bank connection. If you connect
an email inbox, it can also search that inbox and read its messages; the app signs in for it, and
it never gets the app password.

Whatever it looks up is sent to your AI provider (Anthropic, or Google if you pick Gemini), and in production that is your real data: account
names and balances, transactions with merchants and amounts, debts, your budgets and goals, bank
names and when each last synced, and any email it searched for or read, which can hold your name,
addresses and whatever else is in the message.

This holds for the app's chat and its tools. An agent you start yourself in a terminal outside the
`agent/` folder can use its own shell or file tools to read your files, including the token file.

### Label your spending

Change any transaction's category on the Analysis page; your choice always wins. Suggested rules
("always label this merchant as shopping") wait on the Analysis page, above the transaction list, until you
approve or reject them, and an approved rule can be removed. The Analysis page also shows spending
by category for each month.

You can add your own categories, such as "Kids" or "Hobbies", under "Your categories" on the Analysis
page. The
built-in ones stay, and everything in a category of your own counts as spending. A category
can't be renamed or removed yet.

### Budgets and goals

Ask your agent for a budget or a savings goal, such as "suggest a dining budget" or "I want to
save 5,000 dollars for a vacation by June". Its suggestion appears under "Suggested budgets and
goals" on the Analysis page, where you can approve it, edit the amount or date and then approve, or reject it. Nothing
takes effect until you approve it, and the agent can't approve, reject or remove anything.

A budget is a monthly limit for one category (not income, transfers or card and loan payments).
"Your budgets" shows what was spent against each in the newest month with data, which may be only
partly over. A goal is an amount to save, with a date if you want one; progress toward goals isn't
tracked yet. There is one budget per category and one goal per name, so approving another replaces
it, and there can be up to 20 goal names. Remove a plan with its "Remove" button. You can't create
one by hand or edit an approved one: ask your agent for a new suggestion.

### Cash forecast

The Analysis page finds income and bills that repeat (weekly, every two weeks, twice a month or
monthly) and estimates your checking plus savings for the next 90 days: the balance after 30, 60
and 90 days, the lowest point, and what is expected in the next 30 days. It needs a checking or
savings account and at least 30 days of transactions.

It is an estimate, and what it assumes is listed under it. Recurring items are expected to repeat
at their usual amounts, and everything else you spend is taken off as a daily average over the last
90 days. Income that doesn't repeat is left out. It counts from your newest transaction, not from
today. Card purchases count on the day they are made, so debt already on a card isn't paid off in
the forecast.

Nothing is saved, and you can't yet add, edit or hide a recurring item. Labeling your transactions
improves detection: rent, utilities, insurance, subscriptions and loan payments may vary more in
amount than other bills and still be found. Quarterly and yearly bills aren't treated as recurring.
Your agent can read the same figures with `get_forecast`.

### Spending limit

The Home page shows how much you have left to spend in the current calendar month, broken down
to a daily and a weekly limit, with every number behind it. What you can spend is the whole
month's recurring income, received or still expected, minus its bills, loan payments, your
regular transfers into savings accounts and what you have already spent. Every monthly bill, rent
included, comes off once, whichever paycheck it falls after. The daily figure is what is left
divided by the days left in the month, counting today's; the weekly figure is that daily figure
for the next 7 days, or for the days left if fewer. If the money is already committed, the limit
is $0.00 and the shortfall is shown.

It is an estimate from your newest transaction, not from today, and what it assumes is listed
under it. Only recurring income counts, and it counts before it arrives, so early in a month the
limit can run ahead of the money in your account. Money left over isn't carried into the next
month. Bills due early next month aren't taken off, but the amount due in its first 7 days is
shown. Quarterly and yearly bills count only once they are paid, and a bill paid a few days early
can fall in the previous month. Budgets, goals and account balances aren't used, and nothing is
saved: the same detection as the cash forecast is used, so labeling your transactions corrects it.
Your agent can read the same figures with `get_spending_limit`.

"At a glance", at the top of Home, shows this week: its budget, what you have spent so far, and
what is left or how far over. The budget is worked out, never typed in. Take what was left for the
month when the week began (the month's income, minus bills, loan payments, savings and what you
had spent before that week), divide it by the days then left in the month, and multiply by the
days of the week. A week runs Monday to Sunday by your computer's date, and only its days in the
current month count, so the first and last week of a month may be shorter. "Spent so far" is what
isn't recurring on those days, minus card refunds. If the month is short of money, that amount is
shown too. It needs income that repeats. Unlike the spending limit, the week follows today's date,
so it says how new your bank data is. `get_spending_limit` includes it as `week`.

### Ways to cut costs

The Analysis page lists where you could cut costs and about how much each cut would save a month,
worked out by the app from your labeled spending. There are three kinds: subscriptions you could
cancel; dining, shopping or entertainment brought back to your own lowest month among the last
two or three full calendar months (savings under $5.00 aren't shown); and fees you could avoid.

It is an estimate, and what it assumes is listed under it. The app can't tell which subscriptions
you use, and finds only those that repeat at least monthly. It doesn't look at groceries, bills,
travel, interest or categories you created, and unlabeled spending is only totaled, so labeling it
improves the list. Nothing is saved or cancelled. Your agent can read the same list with
`get_cost_cuts`.

### Debt payoff

The Analysis page compares two ways to pay off your cards and loans: highest rate first and smallest
balance first. For each it shows when you would be debt-free, the total interest and the total
paid, when the first debt is gone, and the order the debts are paid off. Under both, each debt gets
its minimum payment and everything extra goes to the next one in the order; when a debt is paid
off, its payment moves on.

You can enter an extra amount to pay each month, and a yearly rate or minimum payment your lender
doesn't supply. They are saved and take effect at once. A value from your lender always wins over
yours. A debt with a rate or minimum still missing is left out of both plans and named.

It is an estimate, and what it assumes is listed under it: no new purchases or fees, rates and
minimums that stay as they are now (card minimums usually fall as the balance does), and interest
added once a month. It counts every card and loan that owes money, mortgages and cards you pay in
full included, and doesn't check that your income covers the payments. A plan that would take more
than 50 years is shown as such. Your agent can read the same figures with `get_debt_payoff`, but
can't change what you entered.

### Charts

Add a chart under "Charts" on the Analysis page with "Add a chart", or ask your agent, such as
"chart my dining spending by month". Either way only a small description of the chart is saved
and the app computes every number. No agent is needed to use the form.
Charts are bars or lines by month, or a ranked list by category or merchant, over the newest 1
to 36 months of data, optionally limited to one category or merchant. There can be up to 20,
sorted by title.

Change any saved chart, including one the agent made, with its "Edit" button. The form shows a
preview that follows each choice; nothing is saved until you press "Add chart" or "Save chart".
"Remove" asks first, then deletes the chart. Your transactions stay.

"Money in and out", at the top of the Analysis page, has its own bar chart above the table. Pick
the period (the newest 3, 6, 12 or 24 months, or all) and what to show (money in, money out, net
or a combination). These choices aren't saved, so they reset on reload, and this chart doesn't
count towards the 20.

### Your metrics

You can track a number the dashboard doesn't have, such as the share of your income you save or
your average dining per month. A metric is a small definition and the app computes its numbers. It
is one operation (a total, an average per month, a number of transactions, a share of all money in
or out, or the change from the months before) on money in, money out or the difference, with an
optional category and merchant, optionally listed by month, category or merchant, over the newest
1 to 36 months. By default only full months count: the earliest and newest month may be partial.

Add one under "Your metrics" on the Analysis page with "Add a metric", or ask your agent, such as "track the share of my
income I save". The agent's suggestion appears under "Suggested metrics" on the same page, with a preview of the
result, and does nothing until you approve it. Approving one with the name of a saved metric
replaces it. There can be up to 20 names, saved and suggested together. A metric can't be edited:
remove it and add another. There are no formulas, and metrics don't appear in charts.

### Export your data

Under "Export", at the bottom of the Analysis page, pick the data and CSV or Excel and press
"Download"; the file goes to your browser's download folder. You can export transactions,
accounts, debts, cash flow by month, spending by category, budgets, goals and labeling rules,
one at a time and always in full: there are no date ranges, filters or column choices. Metrics,
charts, estimates and waiting suggestions aren't exported, and ids are left out, so an export
is not a backup you can restore.

Your agent can export too, when you ask, such as "export my transactions to Excel". The app
writes the file to the `exports` folder of the data set, for example
`~/.local/share/personalfinapp/sample/exports/transactions.xlsx`; the dashboard shows the full
path under "Export". Exporting the same data in the same format again replaces the file, so
copy it elsewhere before editing it. The files are not encrypted (only your user can read the
ones in that folder), stay until you delete them, and `npm run sample-data` leaves them alone.

As for the agent, bank text is cleaned: long account numbers are masked as `[number]` and text
over 120 characters is cut. In CSV files, text that a spreadsheet would read as a formula (it
starts with `=`, `+`, `-` or `@`) gets a `'` in front. Excel files don't need it, because their
text cells are never run as formulas.

### Import a statement

For a bank Plaid can't reach, choose a CSV or PDF statement under "Import", at the bottom of the
Account page. Pick the account: one made by an earlier import, or "New account", with a name, the
bank, the type and the balance now (the amount owed for a card or loan). The balance is what you
type; it isn't read from the file. For an existing account, leave it blank to keep it.

Check the preview before importing. For a CSV, the app guesses the date, description and amount
columns and whether positive amounts are money in or out; change them if the guess is wrong. For a
PDF, set the statement's end date if it is wrong, since dates without a year depend on it. Each row
has a checkbox and a money in / money out choice. Rows with the date and amount of a transaction
already in the account start unticked and are marked "Already imported?"; tick them if they are
separate purchases. Skipped lines are listed by number. The description also becomes the merchant,
so your rules apply to it; descriptions that differ, such as by a store number, need a rule each.
Transfers and card payments count as money in or out until you label them.

"Past imports", under "Import" on the Account page, lists what you imported. "Remove", once you confirm, deletes that import's transactions and their
labels, and its account if nothing else is in it.

Limits:

- US dollars, and dates written month first (or `YYYY-MM-DD`).
- At most 5,000 transactions and 10 MB per file.
- A PDF must contain text (a scan doesn't), have no password and be at most 100 pages. Reading PDFs
  is best effort: layouts differ by bank, so check every row.
- OFX, QFX and Excel files can't be imported, and you can't import into a Plaid or sample account.
- The file itself isn't kept.

Imports go into the data set in use. `npm run sample-data` deletes your imports
from the sample set. Claude can read imported transactions like any others, and what it looks up is
sent to Anthropic. It can't import or remove anything.

### Live updates

An open dashboard checks every 2 seconds, while it is visible, for changes made through the
app: charts, metrics, labels, categories, budgets, goals, debt payoff entries and suggestions. They appear without a reload.
`npm run sample-data` runs outside the app, so reload the page after it.

### Chat in the dashboard

Pick an agent, type a question under "Ask Claude" (or "Ask Gemini") on the Analysis page and it answers there. The
app starts the agent itself, on your first message, with only the app's twenty-five tools (listed
below): it has no shell, can't read or write files, and can't use the web. Press Enter to send and
Shift+Enter for a new line. "Stop" ends an answer, and "New chat" starts over.

| Agent | Needs | Your messages and looked-up data go to |
|---|---|---|
| Claude (the default) | A Claude Code sign-in, or `ANTHROPIC_API_KEY` | Anthropic |
| Gemini | `GEMINI_API_KEY` | Google |

To change agent, press "New chat" if there is a conversation, then use the "Agent" list. The
conversation doesn't move with it. The choice lasts until you stop the app, and each start begins
with Claude. You can't pick a model, or enter a key in the dashboard. Codex and Grok aren't offered:
their programs can't be limited to the app's tools alone.

**Gemini** uses a Gemini API key, not a Google account sign-in: `GEMINI_API_KEY=... npm start`.
Messages are billed to that key, and a subscription can't be used. `GOOGLE_GEMINI_BASE_URL` is
passed on too. It runs in a new folder in your temporary directory, readable only by you, so your
own Gemini settings, sign-in, extensions, MCP servers and `GEMINI.md` files are not used. While it
runs, the conversation and the data it looked up are in that folder, in Gemini's saved chat
(`home/.gemini/tmp/work/chats/`). The folder is deleted when the chat ends or the app stops; if the
app itself is killed with SIGKILL (or the computer loses power), it can stay behind until you or the
system clears the temporary directory. System-wide policies in `/etc/gemini-cli`, if an
administrator set any, still apply.

For Claude you need to be signed in: run `claude` in a terminal and sign in, or set
`ANTHROPIC_API_KEY` before `npm start` (that key may be billed for each message). Without
either, the app still runs and the chat says Claude isn't signed in. `ANTHROPIC_BASE_URL` and
`CLAUDE_CODE_OAUTH_TOKEN` are passed to Claude too; proxy variables aren't. Your own Claude
settings, hooks, plugins, MCP servers, preferred model and `CLAUDE.md` files are not used.

Your messages, and any data the agent looks up to answer, are sent to its provider (above).
Nothing of the conversation is kept: it lasts until "New chat" or until you stop the app. If the
agent stops unexpectedly, the messages stay on screen, but the new one doesn't remember them.

Claude Code still keeps small files of its own in your home folder, such as `~/.claude.json` and
connection logs.

For either agent, a message that starts with "/" (for Gemini, also "$") is sent as ordinary text
rather than run as a command, and `@file` doesn't attach a file. A message only goes to the agent
your tab shows: if another tab has changed the agent, it isn't sent, and you can send it again once
the new name appears.

### Ask an agent about your finances

The app has an MCP server with twenty-five tools. Sixteen only read: the categories and your earlier
choices, account balances, transactions, monthly cash flow, where money comes from and
goes, your saved charts (`list_charts`), and your budgets and goals with the suggestions still
waiting (`get_plans`), the recurring income and bills with a cash forecast (`get_forecast`), the spending limit
for the rest of the calendar month (`get_spending_limit`), the two debt payoff plans (`get_debt_payoff`),
where you could cut costs (`get_cost_cuts`), your metrics with the suggestions still waiting (`get_metrics`), and which connected banks need a
new sign-in, as of the last sync (`get_bank_connections`), and your connected email inboxes
(`get_email_inboxes`), a search of one (`search_email`) and the text of one message (`read_email`).
Nine act:

- `label_transactions` sets categories. They apply at once, but never replace your own choice
  or an approved rule.
- `propose_merchant_rule` suggests a rule for a merchant. It does nothing until you approve it
  in the dashboard.
- `propose_budget` and `propose_goal` suggest a monthly budget or a savings goal. Each does
  nothing until you approve it in the dashboard.
- `propose_metric` suggests a metric. It does nothing until you approve it in the dashboard.
- `submit_receipt` submits one receipt found in email. The app attaches it to a transaction, asks
  you which one, or suggests an expense that counts only once you approve it (see "Receipts").
- `save_chart` creates a chart, or replaces one. It appears at once.
- `remove_chart` removes a chart. The agent is told to do so only when you ask.
- `export_data` writes one data set to a CSV or Excel file in the `exports` folder. The agent is
  told to do so only when you ask, and the reply it gets holds none of the data.

The agent is told to follow what you chose before for a merchant, and otherwise to label only
what it is sure of from what it already knows. When it is unsure, or your earlier choices for
a merchant conflict, it asks you in the conversation. "Your choice" means a category you set
in the dashboard or a rule you approved. An answer you give in the chat is saved as the
agent's label, so approve the rule it offers if you want it remembered. The app looks nothing
up on the web.

It serves whichever set the running app uses. To connect Claude
Code, replace `<project>` with this folder's full path:

```sh
claude mcp add personalfinapp -- node <project>/packages/mcp/src/main.ts
```

Start the server with `node` as shown, not through `npm run`, which writes its own lines to
stdout and breaks the protocol. The app must be running (`npm start`) when the agent asks for
data; if it isn't, the tools say so. If you set `FINAPP_DATA_DIR`, set the same value for both
the app and the MCP server (for Claude Code, add `--env FINAPP_DATA_DIR=/your/directory` before
the `--`).

Whatever the tools return is sent to your AI provider. An agent you start in a terminal also has
whatever access you give it, including to the data files themselves. Start it in the `agent/`
folder, which holds the same instructions the chat uses and settings that turn off the shell,
file and web tools. Those settings cover Claude only: they don't restrict Gemini, Codex or Grok in
a terminal. They also don't replace the chat's other restrictions.

| Package | Purpose |
|---|---|
| `packages/shared` | Constants, data schemas, money formatting, cash flow math and reports |
| `packages/server` | Local server that serves the dashboard and the agent's requests, and writes the data |
| `packages/mcp` | MCP server with the agent's tools; calls the local server |
| `packages/web` | React dashboard |
| `agent` | Instructions for the agents, and settings for Claude in a terminal |
