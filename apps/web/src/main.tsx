import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { ShortcutsProvider, Toaster, TooltipProvider } from "@twoux/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { KeyTips } from "./app/key-tips";
import { createAppRouter } from "./app/router";
import { errorMessage, showFailure } from "./data/failure";
import { connectStream } from "./data/stream";
import "./styles.css";

const client = new QueryClient({
  mutationCache: new MutationCache({
    onMutate: () => showFailure(null),
    onError: (error, _variables, _result, { meta }) => {
      if (!meta?.["showsOwnError"]) showFailure(errorMessage(error));
    },
  }),
});
const router = createAppRouter(client);
connectStream(client);

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <ShortcutsProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
          <Toaster />
          <KeyTips />
        </TooltipProvider>
      </ShortcutsProvider>
    </QueryClientProvider>
  </StrictMode>,
);
