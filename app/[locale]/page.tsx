import { Navbar } from "@/components/layout/Navbar";
import { Hero } from "@/components/landing/Hero";
import { StatsBar } from "@/components/landing/StatsBar";
import { SubjectGrid } from "@/components/landing/SubjectGrid";
import { FeaturedClasses, FEATURED_SECTION_ID } from "@/components/landing/FeaturedClasses";
import { ScrollCue } from "@/components/landing/ScrollCue";
import { HadithBanner } from "@/components/landing/HadithBanner";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { FAQSection } from "@/components/landing/FAQSection";
import { Footer } from "@/components/landing/Footer";
import { WaysIn } from "@/components/landing/WaysIn";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";
import { Class } from "@/models/Class";
import { anyLessonLive } from "@/lib/sessionPresence";

// Rendered on every visit: the live badge must reflect this moment, never the
// moment of the last build.
export const dynamic = "force-dynamic";

async function getStats() {
  try {
    await connectDB();
    const [teachers, students, classes] = await Promise.all([
      User.countDocuments({ role: "teacher" }),
      User.countDocuments({ role: "student" }),
      Class.countDocuments({ status: { $in: ["open", "completed"] } }),
    ]);
    return { teachers, students, classes, subjects: 8 };
  } catch {
    return { teachers: 0, students: 0, classes: 0, subjects: 0 };
  }
}

/** The badge is decoration: if the check fails, the page shows without it. */
async function getLive(): Promise<boolean> {
  try {
    await connectDB();
    return await anyLessonLive(new Date());
  } catch (err) {
    console.error("home: could not check for live lessons", err);
    return false;
  }
}

export default async function HomePage() {
  const [stats, live] = await Promise.all([getStats(), getLive()]);
  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />
      <main className="flex-1">
        <Hero live={live} />
        <ScrollCue targetId={FEATURED_SECTION_ID} />
        <FeaturedClasses />
        <StatsBar stats={stats} />
        <WaysIn />
        <SubjectGrid />
        <HadithBanner />
        <HowItWorks />
        <FAQSection />
      </main>
      <Footer />
    </div>
  );
}
