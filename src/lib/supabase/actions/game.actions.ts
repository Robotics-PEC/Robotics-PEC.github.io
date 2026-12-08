import { client } from "../supabase";

export async function gameRequest(path: string, options?: RequestInit) {
    const {
        data: { session },
        error,
    } = await client.auth.getSession();
    if (error) throw error;
    const headers = new Headers(options?.headers);
    if (session) headers.set("Authorization", "Bearer " + session.access_token);
    return fetch(path, { ...options, headers });
}
