const COUNTRY: [string, RegExp][] = [
  ["PT", /portugal|lisbon|lisboa|porto\b|braga/i],
  ["DE", /germany|berlin|munich|münchen|hamburg|cologne|köln/i],
  ["ES", /spain|madrid|barcelona|valencia/i],
  ["FR", /france|paris|lyon/i],
  ["NL", /netherlands|amsterdam|rotterdam|utrecht/i],
  ["IE", /ireland|dublin/i],
  ["GB", /united kingdom|\buk\b|london|manchester/i],
  ["IT", /italy|milan|rome\b/i],
  ["BE", /belgium|brussels/i],
  ["AT", /austria|vienna/i],
  ["CH", /switzerland|zurich|zürich|geneva/i],
  ["DK", /denmark|copenhagen/i],
  ["SE", /sweden|stockholm/i],
  ["PL", /poland|warsaw|krak[oó]w/i],
  ["US", /united states|\busa?\b|new york|san francisco/i],
  ["EU", /europe|\beu\b/i],
];
export const countryOf = (location: string) => COUNTRY.find(([, words]) => words.test(location))?.[0];
