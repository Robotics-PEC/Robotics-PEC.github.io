// Keep panel role names aligned with is_interview_panel_role in the role migration.
export function isInterviewPanelRole(slug?: string | null): boolean {
    return /^(panel(-[0-9]+|-members?)?|panelists?|recruitment-panel)$/i.test(
        slug ?? "",
    );
}

export function canAccessDeveloperTools(slug?: string | null): boolean {
    return slug === "admin" || slug === "developer";
}

export function canAccessInterview(slug?: string | null): boolean {
    return canAccessDeveloperTools(slug) || isInterviewPanelRole(slug);
}

export function isNonAdminStaff(slug?: string | null): boolean {
    return slug === "developer" || isInterviewPanelRole(slug);
}
