import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Change, ListName, ProfilePatch, Status, Views, Workspace } from "../api";
import {
  decideJobsMutation,
  finishOnboardingMutation,
  removeJobsMutation,
  restorePreviousMutation,
  showGuideMutation,
  startAsNewUserMutation,
  startSearchMutation,
  tailorResumesMutation,
  undoChangeMutation,
  updateProfileMutation,
  updateViewsMutation,
  useSampleDataMutation as sampleDataMutation,
} from "../api/@tanstack/react-query.gen";
import { forgetUndo } from "../app/undo";
import { forgetDraft } from "../setup/draft";
import { DECIDE, jobsQuery, REMOVE, saveChange, saveList, saveWorkspace, workspaceQuery } from "./queries";

/** Changes to jobs. Every answer goes through the same version check. */
export function useJobActions() {
  const client = useQueryClient();
  const onSuccess = (change: Change) => void saveChange(client, change);
  const decide = useMutation({ ...decideJobsMutation(), mutationKey: DECIDE, onSuccess });
  const remove = useMutation({ ...removeJobsMutation(), mutationKey: REMOVE, onSuccess });
  const undo = useMutation({ ...undoChangeMutation(), onSuccess });
  const tailor = useMutation({ ...tailorResumesMutation(), onSuccess });
  const search = useMutation({ ...startSearchMutation(), onSuccess: (list) => void saveList(client, list) });
  return {
    decide: (ids: string[], status: Status) => decide.mutateAsync({ body: { ids, status } }),
    remove: (ids: string[]) => remove.mutateAsync({ body: { ids } }),
    undo: async ({ id }: Change) => void (id && (await undo.mutateAsync({ path: { id } }))),
    tailor: (ids: string[]) => tailor.mutate({ body: { ids } }),
    search: () => search.mutate({}),
  };
}

/** Changes to the profile, the saved views and the first steps. */
export function useSettingsActions() {
  const client = useQueryClient();
  const onSuccess = (workspace: Workspace) => void saveWorkspace(client, workspace);
  const profile = useMutation({ ...updateProfileMutation(), onSuccess });
  const guide = useMutation({ ...showGuideMutation(), onSuccess });
  const views = useMutation({
    ...updateViewsMutation(),
    // Views belong to the address, which changes at once, so they are saved here before the server has them.
    onMutate: ({ path: { list }, body }) => {
      client.setQueryData(workspaceQuery.queryKey, (now) => now && { ...now, views: { ...now.views, [list]: body } });
    },
    onSuccess,
    onError: () => client.invalidateQueries({ queryKey: workspaceQuery.queryKey }),
  });
  return {
    saveProfile: (body: ProfilePatch) => profile.mutateAsync({ body }),
    saving: profile.isPending,
    showGuide: (shown: boolean) => guide.mutate({ body: { shown } }),
    saveViews: (list: ListName, body: Views) => views.mutate({ path: { list }, body }),
  };
}

/** Moving to another workspace: a new one, the sample, or the one before. Nothing open, unsaved or undoable comes along. */
export function useWorkspaceSwap() {
  const client = useQueryClient();
  const onSuccess = async (workspace: Workspace) => {
    forgetUndo();
    forgetDraft();
    // The jobs first, so the page never shows the old ones in the new workspace.
    await client.refetchQueries({ queryKey: jobsQuery.queryKey });
    saveWorkspace(client, workspace);
  };
  const newUser = useMutation({ ...startAsNewUserMutation(), onSuccess });
  const sample = useMutation({ ...sampleDataMutation(), onSuccess });
  const previous = useMutation({ ...restorePreviousMutation(), onSuccess });
  const finish = useMutation({ ...finishOnboardingMutation(), onSuccess });
  return {
    newUser: () => newUser.mutateAsync({}),
    sample: () => sample.mutateAsync({}),
    previous: () => previous.mutateAsync({}),
    finish: (alertsOn: boolean) => finish.mutateAsync({ body: { alertsOn } }),
  };
}
