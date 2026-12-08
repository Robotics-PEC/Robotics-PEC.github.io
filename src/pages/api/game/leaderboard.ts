import type { NextApiRequest, NextApiResponse } from "next";
import { isInterviewPanelRole } from "@/lib/role-access";
import { getRequestRole } from "@/lib/supabase/request-role";

export default async function handler(
    req: NextApiRequest,
    res: NextApiResponse,
) {
    if (req.method !== "GET") {
        return res.status(405).json({ error: "Method not allowed" });
    }

    try {
        res.setHeader("Cache-Control", "private, no-store");
        const role = await getRequestRole(req);
        if ("error" in role)
            return res.status(role.status).json({ error: role.error });
        if (isInterviewPanelRole(role.slug))
            return res.status(403).json({ error: "Leaderboard access denied" });

        const scriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;

        if (!scriptUrl) {
            return res
                .status(500)
                .json({ error: "Server configuration error" });
        }

        // Fetch the leaderboard data from Google Apps Script
        const response = await fetch(scriptUrl, {
            method: "GET",
        });

        if (response.ok) {
            const data = await response.json();

            return res.status(200).json(data);
        } else {
            return res
                .status(500)
                .json({ error: "Failed to fetch from Apps Script" });
        }
    } catch (error) {
        console.error("Leaderboard fetch error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}
