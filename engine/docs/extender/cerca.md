# What is around you, in words

The «Gente y cosas cerca» window (button «Gente», key Tab) lists the people here and every thing with a `state.card` and a place
within 40 m (the reach of an AI's `mirar`), with its name, distance and direction from the camera. No model, no new server data.

A new feature gets in by declaring `state.card` with `at`: nothing else to register. Code: `apps/plaza/cerca-mundo.ts` (pure,
loaded with the window). It speaks once per opening and when a row is chosen, never on its own.
