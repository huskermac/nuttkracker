import { Suspense } from "react";
import { SignOutButton } from "@clerk/nextjs";

export default function NotInvited() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">
        This account is not part of a household
      </h1>
      <p className="text-stone-600">
        NuttKracker is invitation-only. Ask a household member to invite this
        email address from Settings.
      </p>
      <Suspense>
        <SignOutButton>
          <button className="mx-auto rounded-full border px-4 py-2 text-sm">
            Sign out
          </button>
        </SignOutButton>
      </Suspense>
    </main>
  );
}
