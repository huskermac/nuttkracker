# Working on NuttKracker

@AGENTS.md

- Read README.md first. Household data is only accessed via `withHousehold()`; never query household tables outside it.
- New household tables need household_id, an RLS policy, grants and an audit trigger (see drizzle/0001_security.sql), plus a security test.
- Money is integer cents; APR is integer basis points. Never floats.
- Never store full account numbers, passwords, SSNs or dates of birth.
- Run `npm run typecheck && npm run lint && npm test` before pushing.
