VERDICT: PASS

## Required changes

None.

Checked by reading the diff and surrounding code (I did not run the app or tests): all three pages are reachable by real links with `aria-current`, titles and focus handling; the no-accounts states say what to do and link to Account; the nav is present while locked, loading and after an error; hiding rather than unmounting keeps drafts and pending confirmations; in-app texts I searched do not point to a section that moved to another page; README locations are updated.

## Suggestions

1. `packages/web/src/ChatSection.tsx:66-72`: for a user who had scrolled up in the chat, the code leaves `scrollTop` alone on return, but some browsers may reset a box's scroll position after `display: none`, which would put them at the top of the log. I have not verified this, and the mocked-size test cannot show it. Check it once in a real browser; if it happens, save `scrollTop` in `handleScroll` and restore it on becoming visible.
2. `README.md:253`: "until you press \"Remove\"" could add "in the transaction list on the Analysis page", since the approved expense is no longer on the same page as the receipt review.
