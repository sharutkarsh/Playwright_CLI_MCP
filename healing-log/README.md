# Healing Log Directory

This directory contains dated markdown files written by `scripts/heal.ts`
after each self-healing run.

Each file is named `healing-YYYY-MM-DD.md` and records:
- Which locator broke
- The old (broken) selector
- The new (healed) selector
- Whether the fix was verified by re-running the test
- Any locators that could not be healed (NEEDS_MANUAL_REVIEW)

Do not delete these files — they are the AI's audit trail and learning history.
The healing script reads past entries to avoid re-trying known-bad selectors.
