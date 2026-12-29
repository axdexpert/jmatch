import { useSelector } from "@tanstack/react-store";
import { Alert, AlertAction, AlertDescription, AlertTitle, Button } from "@twoux/ui";
import { failureStore, showFailure } from "../data/failure";

export function FailureNotice() {
  const message = useSelector(failureStore, (state) => state.message);
  if (!message) return null;
  return (
    <div className="p-page">
      <Alert variant="destructive">
        <AlertTitle>The change wasn't saved</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
        <AlertAction>
          <Button variant="ghost" size="xs" onClick={() => showFailure(null)}>
            Dismiss
          </Button>
        </AlertAction>
      </Alert>
    </div>
  );
}
