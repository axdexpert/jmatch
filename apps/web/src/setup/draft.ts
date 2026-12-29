import { createStore, useSelector } from "@tanstack/react-store";
import type { Profile } from "../api";

/** Answers not saved yet. They outlive the page, so looking at Matches halfway through loses nothing. */
const edits = createStore<Partial<Profile>>({});

export type SetDraft = (change: (profile: Profile) => Profile) => void;
export type SettingsForm = "profile" | "alerts";
const KEYS: Record<SettingsForm, (keyof Profile)[]> = {
  profile: ["resume", "file", "roles", "level", "places", "setup", "pay", "contract", "must", "avoid", "note"],
  alerts: ["frequency", "channels", "email", "phone", "minScore"],
};

const changed = (profile: Profile, draft: Partial<Profile>, keys: (keyof Profile)[]) =>
  Object.fromEntries(
    keys.filter((key) => key in draft && JSON.stringify(draft[key]) !== JSON.stringify(profile[key])).map((key) => [key, draft[key]]),
  ) as Partial<Profile>;

export function useProfileDraft(profile: Profile) {
  const draft = useSelector(edits, (state) => state);
  const setDraft: SetDraft = (change) =>
    edits.setState((now) => {
      const next = change({ ...profile, ...now });
      return changed(profile, next, Object.keys(next) as (keyof Profile)[]);
    });
  return { draft: { ...profile, ...draft }, setDraft, unsaved: (form: SettingsForm) => changed(profile, draft, KEYS[form]) };
}
/** Everything not saved, whichever form it is on. */
export const allEdits = () => edits.state;
export const forgetDraft = () => edits.setState(() => ({}));
