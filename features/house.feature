Feature: The house among the communities
  Numen Games is not one more community: it is the community of communities,
  the metagame. On the communities index it is not one of the cards of the
  grid: the footer's signature («by Numen Games») leads to its page, which is
  the page of any community, marked as the founder, with its people, its
  gatherings and the epitaph under the Khepri. (The sphere of v3 «La esfera y
  la casa» and the narrative page left with the one-menu cover.) Verified
  against the build output, five locales.

  Scenario: The house is not in the grid; the footer leads to it
    Given the store application has been built
    Then the communities index in every locale lists the other communities in its grid and leaves the house to the footer

  Scenario: The page of Numen Games is the founder's community page
    Given the store application has been built
    Then the page of Numen Games in every locale is a community page of the founder that closes on the epitaph
