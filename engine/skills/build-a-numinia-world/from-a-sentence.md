# From a sentence to a world you can finish

For a request such as "a lighthouse with a keeper and a quest". Run from the repository root, in bash. `WORLD` is a new or empty folder.
Take the names from the request and write the rest yourself (short, one line each). The scaffold makes one person, one thing and one
quest of three steps (go to a place, take the thing, bring it back). It makes no 3D models: a lighthouse is only a name so far.

**1. Make** (nothing is written over a folder that has something in it):

```sh
node tools/nuevo-mundo.ts "$WORLD" --name="${NAME:-The lighthouse}" --person="${PERSON:-The keeper}" --thing="${THING:-Lamp wick}" \
  --quest="${QUEST:-Light the lamp}" --place="${PLACE:-Foot of the tower}" --greeting="${GREETING:-The lamp is dark. Will you help?}"
```

**2. Check.** Each problem says the file, the place in it and what to do:

```sh
node packages/cli/src/check.ts "$WORLD"
```

**3. Fix**, if the check failed: edit that file at that place, then run step 2 again until `"issues":0`. A broken quest also drags
down the people who name it: fix the quest first.

**4. Play it** headless. Every quest must say `COMPLETADA`; if one says `ATASCADA`, follow the line under it and go back to step 2:

```sh
node tools/probar-aventura.ts "$WORLD"
```

**5. Start it:** steps 3 and 4 of `skills/build-a-numinia-world/SKILL.md`. Nobody but the owner may build in it unless the owner opens it.

More (places, quests, talk): `docs/extender/aventuras-con-llm.md`.
