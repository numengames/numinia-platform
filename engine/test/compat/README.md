# Worlds saved by earlier engines

`test/compat-mundos.test.ts` imports every `*.zip` here into an empty world folder, starts the current server on it and
checks that the data is still there. Each zip was written by the code of the engine it is named after
(`<version>-<short commit>.zip`), holds made-up data plus the house example adventure, and no key or admin code.
Never regenerate or edit an existing one: it is what that engine wrote.

## At each release
Add the fixture of the commit that was delivered:

```sh
git worktree add --detach "$TMPDIR/old" <commit> && npm --prefix "$TMPDIR/old" ci
node tools/compat-fixture.mjs "$TMPDIR/old" <version>-<short commit>
git worktree remove --force "$TMPDIR/old"
node --test test/compat-mundos.test.ts
```

If the new engine gains data worth keeping (another feature that saves something), add one step to
`tools/compat-fixture.mjs` and one assertion to the test: old engines skip intents they do not have.
