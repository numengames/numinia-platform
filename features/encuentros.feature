Feature: Encuentros — the city's upcoming encounters as a list by month
  The city's calendar (/calendar/): the month first, with the next encounters
  under it nearest first, and the grid and list views over every public
  encounter, each linking to its page. Only real encounters from the register
  appear; a house not yet open gives none away. Verified against the built
  server; the switch in a browser is e2e/encuentros.spec.ts.

  Scenario: Encuentros lists every upcoming encounter, in every locale
    Given the store application has been built
    Then the Encuentros page of every locale lists each upcoming encounter once, nearest first
    And the Encuentros page also carries the month grid and the city feed
