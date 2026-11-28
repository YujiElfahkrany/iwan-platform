"use client";

import { useSession } from "next-auth/react";

/**
 * Where the "student" and "teacher" entry points lead: a signed-in visitor goes
 * to their own dashboard from either, a visitor goes to the login page with
 * the role already chosen.
 */
export function usePortalHrefs() {
  const { data: session } = useSession();
  const role = session?.user?.role;
  return {
    studentHref: role ? `/dashboard/${role}` : "/auth/login?role=student",
    teacherHref: role ? `/dashboard/${role}` : "/auth/login?role=teacher",
  };
}
