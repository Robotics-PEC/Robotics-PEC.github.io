import { NextApiRequest, NextApiResponse } from "next";
import * as OTPAuth from "otpauth";
import { getRequestRole } from "@/lib/supabase/request-role";

export default async function handler(
    req: NextApiRequest,
    res: NextApiResponse,
) {
    if (req.method !== "GET") return res.status(405).end();

    res.setHeader("Cache-Control", "private, no-store");
    const role = await getRequestRole(req);
    if ("error" in role)
        return res.status(role.status).json({ error: role.error });
    if (!role.authenticated)
        return res.status(401).json({ error: "Authentication required" });
    if (role.slug !== "admin")
        return res.status(403).json({ error: "Admin access required" });

    if (!process.env.ATTENDANCE_SECRET) {
        return res.status(500).json({ error: "Secret not configured" });
    }

    const totp = new OTPAuth.TOTP({
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromHex(process.env.ATTENDANCE_SECRET.trim()),
    });

    res.status(200).json({ code: totp.generate() });
}
