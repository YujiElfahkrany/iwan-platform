import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";
import { TeacherProfile } from "@/models/TeacherProfile";
import { notFound } from "next/navigation";
import { TeacherProfileCard } from "@/components/teacher/ProfileCard";
import { Navbar } from "@/components/layout/Navbar";
import mongoose from "mongoose";

export default async function TeacherPublicPage({ params }: { params: Promise<{ id: string; locale: string }> }) {
  const { id } = await params;
  await connectDB();

  if (!mongoose.Types.ObjectId.isValid(id)) notFound();

  const [user, profile] = await Promise.all([
    User.findById(id).lean(),
    TeacherProfile.findOne({ userId: id }).lean(),
  ]);

  if (!user || !profile || user.role !== "teacher") notFound();

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-10 max-w-4xl space-y-8">
        <TeacherProfileCard
          name={user.name}
          avatar={user.avatar ?? ""}
          userId={user._id.toString()}
          profile={{
            subjects: profile.subjects,
            experienceYears: profile.experienceYears,
            qualifications: profile.qualifications,
            certifications: profile.certifications,
            bio: profile.bio,
            languages: profile.languages,
            rating: profile.rating,
            totalReviews: profile.totalReviews,
            credentialImage: profile.credentialImage,
          }}
        />
      </div>
    </div>
  );
}
