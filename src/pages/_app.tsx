import "@/styles/globals.css";
import type { AppProps } from "next/app";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PageLayout from "@/components/layout/PageLayout";
import { useRouter } from "next/router";
import { AuthRoleProvider, useAuthRole } from "@/lib/useAuthRole";
import { isNonAdminStaff } from "@/lib/role-access";
import NotFound from "./404";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";

const queryClient = new QueryClient();

function AdminRouteBoundary({ children }: { children: ReactNode }) {
    const { pathname } = useRouter();
    const { role, loading } = useAuthRole();
    if (pathname.startsWith("/admin/") && pathname !== "/admin/inventory") {
        if (loading)
            return (
                <p role="status" className="p-6">
                    Loading…
                </p>
            );
        if (isNonAdminStaff(role?.slug)) return <NotFound />;
    }
    return children;
}

export default function App({ Component, pageProps }: AppProps) {
    return (
        <QueryClientProvider client={queryClient}>
            <AuthRoleProvider>
                <PageLayout>
                    <TooltipProvider>
                        <Toaster />
                        <Sonner />
                        <AdminRouteBoundary>
                            <Component {...pageProps} />
                        </AdminRouteBoundary>
                        <Analytics />
                    </TooltipProvider>
                </PageLayout>
            </AuthRoleProvider>
        </QueryClientProvider>
    );
}
