"use client";

import { Fragment, useState, useEffect, useCallback } from "react";
import { Link } from "@/i18n/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { ApprovalActions } from "@/components/admin/ApprovalActions";
import { useTranslations } from "next-intl";
import { Price } from "@/components/money/ViewerCurrency";

interface TeacherRow {
  id: string;
  name: string;
  email: string;
  status: "pending" | "approved" | "rejected";
  subjects: string[];
  hourlyRate: number | null;
  createdAt: string;
  details: {
    phone: string | null;
    gender: "male" | "female" | null;
    experienceYears: number | null;
    qualifications: string[];
    certifications: string[];
    languages: string[];
    timezone: string | null;
    bio: string;
    hasCredential: boolean;
  };
}

const COLUMN_COUNT = 7;

export default function AdminTeachersPage() {
  const t = useTranslations("admin");
  const tForm = useTranslations("teacher_form");
  const tStudentForm = useTranslations("student_form");
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTeachers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/teachers");
      if (res.ok) setTeachers(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchTeachers(); }, [fetchTeachers]);

  function updateStatus(id: string, status: "approved" | "rejected") {
    setTeachers((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
  }

  const statusBadge = (status: TeacherRow["status"]) => {
    if (status === "pending") return <Badge className="bg-amber-100 text-amber-800 border-0">{t("status_pending")}</Badge>;
    if (status === "rejected") return <Badge variant="destructive">{t("status_rejected")}</Badge>;
    return <Badge className="bg-green-100 text-green-800 border-0">{t("status_approved")}</Badge>;
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("teachers")}</h1>
        {!loading && <Badge variant="secondary">{t("total", { n: teachers.length })}</Badge>}
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">{t("all_teachers")}</CardTitle></CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="text-start py-2 font-medium">{t("name")}</th>
                    <th className="text-start py-2 font-medium">{t("email")}</th>
                    <th className="text-start py-2 font-medium">{t("status_col")}</th>
                    <th className="text-start py-2 font-medium">{t("subjects")}</th>
                    <th className="text-start py-2 font-medium">{t("rate")}</th>
                    <th className="text-start py-2 font-medium">{t("joined")}</th>
                    <th className="text-start py-2 font-medium">{t("actions_col")}</th>
                  </tr>
                </thead>
                <tbody>
                  {teachers.length === 0 ? (
                    <tr><td colSpan={COLUMN_COUNT} className="py-8 text-center text-muted-foreground">{t("no_teachers")}</td></tr>
                  ) : teachers.map((teacher) => (
                    <Fragment key={teacher.id}>
                    <tr className="hover:bg-muted/30">
                      <td className="py-3 font-medium">{teacher.name}</td>
                      <td className="py-3 text-muted-foreground">{teacher.email}</td>
                      <td className="py-3">{statusBadge(teacher.status)}</td>
                      <td className="py-3">
                        <div className="flex flex-wrap gap-1">
                          {teacher.subjects?.map((s: string) => (
                            <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>
                          ))}
                          {!teacher.subjects?.length && <span className="text-muted-foreground">—</span>}
                        </div>
                      </td>
                      <td className="py-3">{teacher.hourlyRate ? <Price pounds={teacher.hourlyRate} /> : "—"}</td>
                      <td className="py-3 text-muted-foreground">{teacher.createdAt}</td>
                      <td className="py-3">
                        <div className="flex items-center gap-1.5">
                          {teacher.status === "pending" && (
                            <ApprovalActions id={teacher.id} onUpdated={(status) => updateStatus(teacher.id, status)} />
                          )}
                          <DeleteButton type="user" id={teacher.id} onDeleted={fetchTeachers} confirmLabel={t("confirm_delete")} />
                        </div>
                      </td>
                    </tr>
                    <tr className="border-b last:border-0">
                      <td colSpan={COLUMN_COUNT} className="pb-3">
                        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                          {[
                            [tStudentForm("phone"), teacher.details.phone],
                            [t("gender"), teacher.details.gender ? tStudentForm(teacher.details.gender) : null],
                            [tForm("experience"), teacher.details.experienceYears],
                            [tForm("qualifications"), teacher.details.qualifications.join(", ")],
                            [tForm("certifications"), teacher.details.certifications.join(", ")],
                            [tForm("languages"), teacher.details.languages.join(", ")],
                            [tForm("timezone"), teacher.details.timezone],
                            [tForm("bio"), teacher.details.bio],
                          ].map(([label, value]) => (
                            <div key={String(label)} className="min-w-0">
                              <dt className="text-xs text-muted-foreground">{label}</dt>
                              <dd dir="auto" className="break-words whitespace-pre-wrap">{value || "–"}</dd>
                            </div>
                          ))}
                          <div className="min-w-0">
                            <dt className="text-xs text-muted-foreground">{tForm("credential_label")}</dt>
                            <dd>
                              {teacher.details.hasCredential ? (
                                <Link href={`/teachers/${teacher.id}`} className="text-primary hover:underline">
                                  {t("view_on_profile")}
                                </Link>
                              ) : (
                                "–"
                              )}
                            </dd>
                          </div>
                        </dl>
                      </td>
                    </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
