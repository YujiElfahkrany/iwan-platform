import { auth } from "@/lib/auth";
import { listPublicClasses } from "@/lib/publicClasses";
import { FeaturedClassSlider } from "./FeaturedClassSlider";

/** What the hero's scroll cue points at. */
export const FEATURED_SECTION_ID = "featured-classes";

/** How many classes the home page slider holds before it starts scrolling. */
const FEATURED_LIMIT = 8;

/**
 * Loads the classes the home page shows off. Classes that already have their
 * picture drawn go first, since the slider is mostly there to show the artwork —
 * a class without one still appears, just further along.
 */
export async function FeaturedClasses() {
  const session = await auth();
  const classes = await listPublicClasses(session?.user);
  if (classes.length === 0) return null;

  const featured = [...classes]
    .sort((a, b) => Number(Boolean(b.imageUpdatedAt)) - Number(Boolean(a.imageUpdatedAt)))
    .slice(0, FEATURED_LIMIT);

  return (
    <div id={FEATURED_SECTION_ID}>
      <FeaturedClassSlider classes={featured} isSignedIn={Boolean(session?.user)} />
    </div>
  );
}
