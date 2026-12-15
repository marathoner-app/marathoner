## Summary

Describe the outcome, key decisions, and what stays out of scope.

## Linked issues

Closes #

Use a separate closing line for each issue fully resolved. Link partial work without closing it.

## Verification

Required for every pull request:

- [ ] `npm run lint`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] Reviewed the automated `Lint`, `Unit tests`, and `Production build` checks after pushing

Conditional local verification:

- [ ] `npm run test:firestore` when changing Firestore rules, Firebase/emulator configuration, persistence code, or persisted contracts (CI runs it on every pull request)
- [ ] Manually verified affected behavior when relevant

## Review focus

Where should review start? Flag higher-risk changes and explain how you verified them.

## Notes

Call out important decisions, limitations, or follow-up work.
