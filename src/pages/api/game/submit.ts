import type { NextApiRequest, NextApiResponse } from "next";
import crypto from "crypto";
import { isInterviewPanelRole } from "@/lib/role-access";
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
        if (isInterviewPanelRole(role.slug))
            return res.status(403).json({ error: "Game access denied" });
        const payload = req.body;

        // We get the secret and script URL from the .env
        const secret = process.env.GAME_SECRET;
        const scriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;

        if (!secret || !scriptUrl) {
            console.error("Missing GAME_SECRET or GOOGLE_APPS_SCRIPT_URL");
            return res
                .status(500)
                .json({ error: "Server configuration error" });
        }

        // Convert the payload to a string
        const payloadString = JSON.stringify(payload);

        // Create a SHA-256 HMAC signature
        const signature = crypto
            .createHmac("sha256", secret)
            .update(payloadString)
            .digest("hex");

        // Await the fetch to ensure Vercel doesn't kill the lambda before the network request completes
        await fetch(scriptUrl, {
            method: "POST",
            redirect: "follow",
            headers: {
                "Content-Type": "text/plain",
            },
            body: JSON.stringify({
                payload: payload,
                signature: signature,
            }),
        }).catch((err) =>
            console.error("Background Apps Script POST failed:", err),
        );

        return res
            .status(200)
            .json({ success: true, message: "Score submitted asynchronously" });
    } catch (error) {
        console.error("Submit error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}
