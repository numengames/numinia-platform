Feature: The house among the communities
  Numen Games is listed among the communities like the others, and the
  footer's signature («by Numen Games») leads to its page. That page is the
  cover every community has: its rooms in one menu, its gatherings, world and
  archive in one list, and nothing to claim or ask. Verified against the
  built server, five locales.

  Scenario: The house is among the communities; the footer leads to it
    Given the store application has been built
    Then the communities index in every locale lists every community, the house among them, and the footer leads to it

  Scenario: The page of Numen Games is a community page
    Given the store application has been built
    Then the page of Numen Games in every locale is a community page like any other, with nothing to claim
    And its worlds page lets a visitor enter and its old inventory address leads to the Bazar
