import { createClient } from "@supabase/supabase-js";
import type { NextApiRequest } from "next";

type RequestRole =
    | { slug: string | null; authenticated: boolean }
    | { status: 401 | 503; error: string };

export async function getRequestRole(
    req: NextApiRequest,
): Promise<RequestRole> {
    const authorization = req.headers.authorization;
    if (!authorization) return { slug: null, authenticated: false };

    const token = /^Bearer ([^\s]+)$/i.exec(authorization)?.[1];
    if (!token) return { status: 401, error: "Invalid authorization token" };

    try {
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_API_ENDPOINT!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
                auth: { persistSession: false, autoRefreshToken: false },
                global: { headers: { Authorization: "Bearer " + token } },
            },
        );
        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser(token);
        if (authError || !user)
            return { status: 401, error: "Invalid session" };

        const { data, error } = await supabase.rpc("get_current_app_role");
        if (error)
            return { status: 503, error: "Could not verify permissions" };
        return {
            slug: typeof data === "string" ? data : null,
            authenticated: true,
        };
    } catch {
        return { status: 503, error: "Could not verify permissions" };
    }
}
