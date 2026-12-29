import { useSelector } from "@tanstack/react-store";
import { Alert, AlertDescription, AlertTitle } from "@twoux/ui";
import { useEffect, useState } from "react";
import { streamStore } from "../data/stream";

/** Most breaks are over in a second or two, and then there is nothing to say. */
const PATIENCE_MS = 3000;

export function ConnectionNotice() {
  const broken = useSelector(streamStore, ({ status }) => status === "reconnecting");
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!broken) return setShown(false);
    const timer = setTimeout(() => setShown(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [broken]);
  if (!shown) return null;
  return (
    <div className="p-page">
      <Alert>
        <AlertTitle>Live updates are paused</AlertTitle>
        <AlertDescription>Reconnecting. New scores and finished resumes show up once the connection is back.</AlertDescription>
      </Alert>
    </div>
  );
}
