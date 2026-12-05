import { describe, expect, it } from "vitest";
import { DASHBOARD_SECTIONS, locateDashboardPage } from "@/lib/dashboardNav";

const student = DASHBOARD_SECTIONS.student;
const teacher = DASHBOARD_SECTIONS.teacher;

describe("locateDashboardPage", () => {
  it("finds_the_home_page_at_the_dashboard_root", () => {
    expect(locateDashboardPage(student, "/dashboard/student")?.section.labelKey).toBe("nav_home");
  });

  // Every page's address starts with the home page's; home must not claim them.
  it("puts_a_sub_page_in_its_own_section_not_in_home", () => {
    const found = locateDashboardPage(student, "/dashboard/student/exams");

    expect(found?.section.labelKey).toBe("nav_classes");
    expect(found?.page.href).toBe("/dashboard/student/exams");
  });

  it("keeps_a_page_beneath_a_tab_on_that_tab", () => {
    const found = locateDashboardPage(student, "/dashboard/student/exams/6b0d738e9bc7dfa4062e2b90");

    expect(found?.page.href).toBe("/dashboard/student/exams");
  });

  // "/dashboard/teacher/classes-archive" is not beneath "/dashboard/teacher/classes".
  it("does_not_match_an_address_that_only_shares_a_prefix", () => {
    const found = locateDashboardPage(teacher, "/dashboard/teacher/classes-archive");

    expect(found?.page.href).toBe("/dashboard/teacher");
  });

  it("finds_nothing_for_a_path_outside_the_dashboard", () => {
    expect(locateDashboardPage(teacher, "/classes")).toBeNull();
  });
});

describe("DASHBOARD_SECTIONS", () => {
  // The whole point of the grouping: a short menu.
  it("keeps_each_menu_to_four_sections", () => {
    expect(student.length).toBeLessThanOrEqual(4);
    expect(teacher.length).toBeLessThanOrEqual(4);
  });

  it("lists_every_page_once", () => {
    for (const sections of [student, teacher]) {
      const hrefs = sections.flatMap((section) => section.pages.map((page) => page.href));

      expect(new Set(hrefs).size).toBe(hrefs.length);
    }
  });
});
