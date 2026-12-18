import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";

// Only reachable through an emailed invitation: Clerk is in invite-only mode.
export default function SignUpPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Suspense>
        <SignUp />
      </Suspense>
    </main>
  );
}
