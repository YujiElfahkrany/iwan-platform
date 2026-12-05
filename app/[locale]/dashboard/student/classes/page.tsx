"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Loader2, Users, Clock, Search } from "lucide-react";
import { SessionNotes } from "@/components/class/SessionNotes";
import { toast } from "sonner";
import { LocalDate } from "@/components/LocalDate";
import { Price } from "@/components/money/ViewerCurrency";

interface ClassItem {
  _id: string;
  title: string;
  subject: string;
  description: string;
  startTime: string;
  endTime: string;
  price: number;
  studentPrice: number;
  maxStudents: number;
  enrolledStudents: string[];
  status: string;
  teacherId: string;
}

export default function BrowseClassesPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const t = useTranslations("class_card");
  const td = useTranslations("dashboard");
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // From a private class's invite link: the list then includes that class.
  const invite = useSearchParams().get("invite");

  useEffect(() => {
    async function load() {
      setLoading(true);
      const res = await fetch(invite ? `/api/classes?invite=${encodeURIComponent(invite)}` : "/api/classes");
      setClasses(await res.json());
      setLoading(false);
    }
    load();
  }, [invite]);

  async function enroll(cls: ClassItem, payLater = false) {
    if (!session?.user) { router.push("/auth/login"); return; }
    setEnrollingId(cls._id);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "class",
          classId: cls._id,
          teacherId: cls.teacherId,
          useCredits: true,
          payLater,
          inviteCode: invite,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Enrollment failed");
      toast.success(t("enrolled_per_session", { amount: data.sessionPrice }));
      // The balance in the menu comes from the server layout.
      router.refresh();
      router.push("/dashboard/student/bookings");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Enrollment failed");
    } finally {
      setEnrollingId(null);
    }
  }

  const userId = session?.user?.id;
  const isMine = (c: ClassItem) => Boolean(userId) && c.enrolledStudents.includes(userId as string);
  const filtered = classes
    .filter((c) =>
      !search ||
      c.title.toLowerCase().includes(search.toLowerCase()) ||
      c.subject.toLowerCase().includes(search.toLowerCase())
    )
    // The classes the student is in come first; the rest are there to join.
    // The sort is stable, so each half keeps the order the server gave.
    .sort((a, b) => Number(isMine(b)) - Number(isMine(a)));

  return (
    <div className="space-y-6 max-w-5xl">
      <h1 className="text-2xl font-bold">{td("nav_classes")}</h1>
      <div className="relative">
        <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input className="ps-9" placeholder={`${td("browse_classes")}...`} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : filtered.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">{t("full")}</CardContent></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((cls) => {
            const spotsLeft = cls.maxStudents - cls.enrolledStudents.length;
            const isFull = spotsLeft === 0;
            const isEnrolled = session?.user && cls.enrolledStudents.includes(session.user.id);

            return (
              <Card key={cls._id} className="hover:shadow-md transition-shadow overflow-hidden">
                <div className="h-1.5 bg-gradient-to-r from-primary to-[#a8863a]" />
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base leading-tight">{cls.title}</CardTitle>
                    <p className="text-primary font-bold shrink-0"><Price pounds={cls.studentPrice} /></p>
                  </div>
                  <Badge variant="outline" className="w-fit">{cls.subject}</Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  {cls.description && <p className="text-sm text-muted-foreground line-clamp-2">{cls.description}</p>}
                  <div className="text-xs text-muted-foreground space-y-1">
                    <p className="flex items-center gap-2"><Clock className="h-3.5 w-3.5" /><LocalDate iso={cls.startTime} end={cls.endTime} /></p>
                    <p className="flex items-center gap-2"><Users className="h-3.5 w-3.5" />{isFull ? t("full") : t("spots_left", { n: spotsLeft })}</p>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${(cls.enrolledStudents.length / cls.maxStudents) * 100}%` }} />
                  </div>
                  <Button
                    className="w-full"
                    size="sm"
                    disabled={isFull || !!isEnrolled || enrollingId === cls._id}
                    onClick={() => enroll(cls)}
                  >
                    {enrollingId === cls._id && <Loader2 className="h-3.5 w-3.5 animate-spin me-1.5" />}
                    {isEnrolled ? td("enrolled_classes") : isFull ? t("full") : t("enroll")}
                  </Button>
                  {/* Free classes have nothing to pay later. */}
                  {cls.studentPrice > 0 && !isFull && !isEnrolled && (
                    <Button
                      className="w-full h-auto min-h-8 whitespace-normal"
                      size="sm"
                      variant="outline"
                      disabled={enrollingId === cls._id}
                      onClick={() => enroll(cls, true)}
                    >
                      {t("enroll_pay_later")}
                    </Button>
                  )}
                  {/* Notes are only visible to the students who attended the class. */}
                  {!!isEnrolled && <SessionNotes source={{ classId: cls._id }} />}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
