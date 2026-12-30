import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { getExampleOptions } from "../api/@tanstack/react-query.gen";
import { FailureNotice } from "../app/failure-notice";
import { undoable } from "../app/undo";
import { useSettingsActions, useWorkspaceSwap } from "../data/actions";
import { useWorkspace } from "../data/queries";
import { allEdits, useProfileDraft } from "./draft";
import { Onboarding } from "./onboarding";

const PAUSE_MS = 500;
const ignore = () => {};

/** Set-up has no Save button: answers are saved as they are given, so a reload loses nothing. */
export function SetupPage() {
  const { step } = useSearch({ from: "/setup" });
  const navigate = useNavigate();
  const { profile, hasPrevious, live } = useWorkspace();
  const { draft, setDraft } = useProfileDraft(profile);
  const { saveProfile } = useSettingsActions();
  const swap = useWorkspaceSwap();
  const example = useQuery({ ...getExampleOptions(), staleTime: Number.POSITIVE_INFINITY }).data;

  const answers = JSON.stringify(allEdits());
  useEffect(() => {
    if (answers === "{}") return;
    const timer = setTimeout(() => void saveProfile(allEdits()).catch(ignore), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [answers]);

  const openMatches = () => navigate({ to: "/matches" });
  const back = () => swap.previous().then(openMatches).catch(ignore);
  const finish = async (alertsOn: boolean) => {
    await saveProfile(allEdits());
    const { hasPrevious } = await swap.finish(alertsOn);
    await openMatches();
    if (hasPrevious) undoable("Set up as a new user", back);
  };

  return (
    <>
      <FailureNotice />
      <Onboarding
        step={step}
        draft={draft}
        setDraft={setDraft}
        examples={example?.jobs ?? []}
        sample={example?.resume ?? ""}
        live={live}
        onStep={(step) => void navigate({ to: "/setup", search: { step } })}
        onDone={(alertsOn) => void finish(alertsOn).catch(ignore)}
        onLeave={() => void (hasPrevious ? back() : swap.sample().then(openMatches).catch(ignore))}
        leaveLabel={hasPrevious ? "Back to where you were" : "Explore with sample data"}
      />
    </>
  );
}
