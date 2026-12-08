import type { ReactNode } from "react";
import Link from "next/link";
import PageHead from "@/components/layout/PageHead";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function InventoryLayout({
    title,
    description,
    children,
}: {
    title: string;
    description: string;
    children: ReactNode;
}) {
    return (
        <>
            <PageHead title={title} description={description} />
            <section className="container mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 sm:py-14">
                <header className="space-y-2">
                    <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                        {title}
                    </h1>
                    <p className="text-muted-foreground">{description}</p>
                </header>
                {children}
            </section>
        </>
    );
}

export function InventoryMessage({
    children,
    retry,
    login,
}: {
    children: ReactNode;
    retry?: () => void;
    login?: string;
}) {
    return (
        <Card>
            <CardContent className="flex flex-wrap items-center gap-4 p-6">
                <p role="status" className="text-sm text-muted-foreground">
                    {children}
                </p>
                {retry && (
                    <Button type="button" variant="outline" onClick={retry}>
                        Try again
                    </Button>
                )}
                {login && (
                    <Button asChild>
                        <Link href={login}>Log in</Link>
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}
