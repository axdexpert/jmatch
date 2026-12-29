import { AT, BE, CH, DE, DK, ES, EU, FR, GB, IE, IT, NL, PL, PT, SE, US } from "country-flag-icons/react/3x2";
import { countryOf } from "./countries";

const FLAG = { AT, BE, CH, DE, DK, ES, EU, FR, GB, IE, IT, NL, PL, PT, SE, US };

/** A place with its flag. The flag repeats what the words say, so it is hidden from screen readers. A place that names no known country gets no flag. */
export function Place({ location, before }: { location: string; before?: string }) {
  const Flag = FLAG[countryOf(location) as keyof typeof FLAG];
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-control">
      {before && (
        <span>
          {before}
          {location && " ·"}
        </span>
      )}
      <span className="inline-flex items-center gap-control whitespace-nowrap">
        {Flag && <Flag aria-hidden="true" data-flag={countryOf(location)} className="h-3 w-auto shrink-0" />}
        {location || (before ? "" : "Not stated")}
      </span>
    </span>
  );
}
