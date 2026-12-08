import type { NextApiRequest, NextApiResponse } from "next";
import { canAccessDeveloperTools } from "@/lib/role-access";
import { getRequestRole } from "@/lib/supabase/request-role";

export default async function handler(
    req: NextApiRequest,
    res: NextApiResponse,
) {
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Method not allowed" });
    }

    try {
        const role = await getRequestRole(req);
        if ("error" in role)
            return res.status(role.status).json({ error: role.error });
        if (!role.authenticated)
            return res.status(401).json({ error: "Authentication required" });
        if (!canAccessDeveloperTools(role.slug)) {
            return res
                .status(403)
                .json({ error: "Forbidden: Insufficient permissions" });
        }
        // Only forward the two actions exposed by Developer Controls.
        const {
            enabled,
            action = "toggleGame",
            resultsPublished,
        } = req.body ?? {};
        const toggle =
            action === "toggleGame" && typeof enabled === "boolean"
                ? { action, enabled }
                : action === "toggleResults" &&
                    typeof resultsPublished === "boolean"
                  ? { action, resultsPublished }
                  : null;
        if (!toggle)
            return res.status(400).json({ error: "Invalid game action" });
        const scriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;

        if (!scriptUrl) {
            return res
                .status(500)
                .json({ error: "Server configuration error" });
        }

        const response = await fetch(scriptUrl, {
            method: "POST",
            redirect: "follow",
            headers: {
                "Content-Type": "text/plain",
            },
            body: JSON.stringify(toggle),
        });

        if (response.ok) {
            const result = await response.json();
            return res.status(200).json(result);
        } else {
            return res
                .status(500)
                .json({ error: "Failed to toggle game on backend" });
        }
    } catch (error) {
        console.error("Toggle error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}
