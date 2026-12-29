import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldLabel,
  Form,
  TextField,
  Textarea,
} from "@twoux/ui";
import { useEffect, useRef, useState } from "react";
import type { Change } from "../api";
import { scorePostingMutation } from "../api/@tanstack/react-query.gen";
import { errorMessage } from "../data/failure";
import { saveChange } from "../data/queries";
import type { ListName } from "./model";

const TEXT = {
  matches: {
    title: "Score a job you found",
    description: "Paste a posting from anywhere. It is scored against your resume, then added to your matches.",
    submit: "Score this job",
  },
  tracker: {
    title: "Track a job you applied to",
    description: "Paste the posting of a job you already applied to. It is scored against your resume, then tracked as applied.",
    submit: "Track this job",
  },
};

/** For a job the person found themselves: one to decide on goes to Matches, one already applied to goes to the tracker. Closing it while it scores cancels the scoring and keeps the text. */
export function ScoreJobDialog({
  list,
  onClose,
  onScored,
}: {
  /** Where the job goes. Null while closed. */ list: ListName | null;
  onClose: () => void;
  onScored: (change: Change, list: ListName) => void;
}) {
  const [posting, setPosting] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const client = useQueryClient();
  const score = useMutation({
    ...scorePostingMutation(),
    onSuccess: (change) => void saveChange(client, change),
    meta: { showsOwnError: true },
  });
  const cancel = useRef<AbortController>(undefined);
  const open = list !== null;
  // Keeps its words while it closes.
  const shown = useRef<ListName>("matches");
  if (list) shown.current = list;
  const text = TEXT[shown.current];
  useEffect(() => {
    if (!open) {
      cancel.current?.abort();
      setError("");
    }
  }, [open]);

  const submit = async () => {
    if (score.isPending || !list) return;
    if (posting.trim().length < 80) {
      setError("Paste the full posting, not only the link.");
      document.getElementById("posting")?.focus();
      return;
    }
    setError("");
    const { signal } = (cancel.current = new AbortController());
    try {
      const change = await score.mutateAsync({ body: { posting: posting.trim(), url: link, applied: list === "tracker" }, signal });
      if (signal.aborted) return;
      setPosting("");
      setLink("");
      onScored(change, list);
    } catch (problem) {
      if (!signal.aborted) setError(errorMessage(problem));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
          <DialogDescription>{text.description}</DialogDescription>
        </DialogHeader>
        <Form id="score-job" onSubmit={() => void submit()} className="grid gap-group">
          <Field className="gap-inline" data-invalid={!!error || undefined}>
            <FieldLabel htmlFor="posting">Job posting</FieldLabel>
            <Textarea
              id="posting"
              rows={8}
              className="max-h-60"
              value={posting}
              aria-invalid={!!error || undefined}
              aria-describedby={error ? "posting-error" : undefined}
              onChange={(e) => setPosting(e.target.value)}
            />
            {error && (
              <p id="posting-error" role="alert" className="text-sm text-bad">
                {error}
              </p>
            )}
          </Field>
          <TextField
            id="posting-link"
            label="Link to the posting"
            type="url"
            optional
            placeholder="https://"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
        </Form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="score-job" shortcut="⌘↵" loading={score.isPending}>
            {text.submit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
