import type { ComboboxOption } from "@twoux/ui";

/** Suggestions only: any other place can be typed. Local names after a slash are found too, so "Lisboa" finds Lisbon. */
const CITIES: Record<string, string> = {
  Portugal: "Lisbon/Lisboa, Porto/Oporto, Braga, Coimbra, Aveiro, Faro",
  Spain: "Madrid, Barcelona, Valencia/València, Málaga, Seville/Sevilla, Bilbao",
  France: "Paris, Lyon, Bordeaux, Toulouse, Nantes, Lille",
  Germany: "Berlin, Munich/München/Muenchen, Hamburg, Cologne/Köln/Koeln, Frankfurt, Stuttgart, Düsseldorf/Duesseldorf, Leipzig",
  Netherlands: "Amsterdam, Rotterdam, Utrecht, The Hague/Den Haag, Eindhoven",
  Belgium: "Brussels/Bruxelles/Brussel, Antwerp/Antwerpen, Ghent/Gent",
  Ireland: "Dublin, Cork, Galway",
  "United Kingdom": "London, Manchester, Edinburgh, Bristol, Birmingham, Glasgow",
  Italy: "Milan/Milano, Rome/Roma, Turin/Torino, Bologna",
  Austria: "Vienna/Wien, Graz",
  Switzerland: "Zurich/Zürich/Zuerich, Geneva/Genève, Basel, Lausanne",
  Luxembourg: "Luxembourg City",
  Denmark: "Copenhagen/København, Aarhus",
  Sweden: "Stockholm, Gothenburg/Göteborg, Malmö",
  Norway: "Oslo, Bergen",
  Finland: "Helsinki",
  Estonia: "Tallinn",
  Latvia: "Riga",
  Lithuania: "Vilnius",
  Poland: "Warsaw/Warszawa, Kraków/Cracow, Wrocław/Wroclaw, Gdańsk",
  Czechia: "Prague/Praha, Brno",
  Hungary: "Budapest",
  Romania: "Bucharest/București, Cluj-Napoca",
  Greece: "Athens/Athina",
  "United States": "New York, San Francisco, Los Angeles, Seattle, Austin, Boston, Chicago",
  Canada: "Toronto, Vancouver, Montreal/Montréal",
  Brazil: "São Paulo, Rio de Janeiro",
  Australia: "Sydney, Melbourne",
  Singapore: "Singapore City",
};
const REMOTE = ["Remote in Europe", "Remote in the EU", "Remote in the UK", "Remote in the US", "Remote worldwide"];
const also = new Map<string, string>();
const cities = Object.entries(CITIES).flatMap(([country, list]) =>
  list.split(", ").map((names): ComboboxOption => {
    const [label = "", ...others] = names.split("/");
    also.set(label, others.join(" "));
    return { value: label, label, description: country, group: "Cities" };
  }),
);
const PLACES: ComboboxOption[] = [
  ...REMOTE.map((p) => ({ value: p, label: p, group: "Remote" })),
  ...cities,
  ...Object.keys(CITIES).map((c) => ({ value: c, label: c, group: "Countries" })),
];

/** The suggestions, plus any chosen place that isn't one of them. */
export const placeOptions = (chosen: string[]): ComboboxOption[] => [
  ...chosen.filter((c) => !PLACES.some((p) => p.value === c)).map((c) => ({ value: c, label: c, group: "Your own" })),
  ...PLACES,
];

const plain = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l").replace(/ø/g, "o").replace(/ß/g, "ss").toLowerCase().trim();
/** Every typed word has to start a word of the place, its local name or its country. Accents don't matter. */
export const matchPlace = (o: ComboboxOption, typed: string) => {
  const words = plain(`${o.label} ${also.get(o.value) ?? ""} ${o.description ?? ""}`).split(/[\s-]+/);
  return plain(typed)
    .split(/[\s-]+/)
    .every((t) => words.some((w) => w.startsWith(t)));
};
