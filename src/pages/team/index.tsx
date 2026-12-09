"use client";

import { useEffect, useMemo, useState } from "react";

import { getTeamMembers } from "@/lib/supabase/actions/team.actions";

import TeamMemberCard from "../../components/TeamMemberCard";
import DinoSubmitOverlay from "@/components/DinoSubmitOverlay";

type TeamMemberRow = {
    id: string;
    firstName: string | null;
    lastName: string | null;
    role: string | null;
    image: string | null;
    department: string | null;
    description: string | null;
    github: string | null;
    linkedin: string | null;
};

type TeamMember = {
    id: string;
    name: string;
    role: string;
    description: string;
    location?: string;
    image: string;
    socials?: {
        github?: string;
        linkedin?: string;
    };
};

export default function TeamPage() {
    const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

    const [loadingMembers, setLoadingMembers] = useState(true);

    /*
     * Fetch team members from Supabase
     */
    useEffect(() => {
        let isActive = true;

        const fetchMembers = async () => {
            setLoadingMembers(true);

            try {
                const data = await getTeamMembers();

                if (!isActive) {
                    return;
                }

                const formattedMembers: TeamMember[] = data.map(
                    (member: TeamMemberRow) => ({
                        id: member.id,
                        name: `${member.firstName ?? ""} ${member.lastName ?? ""}`
                            .replace(/\s+/g, " ")
                            .trim(),
                        role: member.role ?? "",
                        description:
                            member.description ??
                            "Core member of the Robotics Society team.",
                        location: member.department ?? undefined,
                        image: member.image ?? "",
                        socials: {
                            github: member.github ?? undefined,
                            linkedin: member.linkedin ?? undefined,
                        },
                    }),
                );

                console.log({ formattedMembers });

                setTeamMembers(formattedMembers);
            } catch (error) {
                if (!isActive) {
                    return;
                }

                console.error("Failed to fetch team members:", error);
                setTeamMembers([]);
            } finally {
                if (isActive) {
                    setLoadingMembers(false);
                }
            }
        };

        void fetchMembers();

        return () => {
            isActive = false;
        };
    }, []);

    if (loadingMembers)
        return <DinoSubmitOverlay submitting={true} onClose={() => {}} />;

    return (
        <main className="min-h-screen bg-[#fafafa] px-5 py-20 md:px-8 lg:px-12">
            {/* ================= HEADER ================= */}

            <section className="mx-auto max-w-7xl pb-14">
                <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-gray-400">
                    Our People
                </p>

                <h1 className="text-5xl font-semibold tracking-[-0.04em] text-[#202938] md:text-7xl">
                    Meet the Team
                </h1>

                <p className="mt-5 max-w-2xl text-lg leading-relaxed text-gray-500">
                    Meet the people behind the ideas, technology and innovation.
                </p>
            </section>

            {/* ================= TEAM GRID ================= */}

            <section className="mx-auto max-w-7xl">
                <div
                    className="
            grid
            grid-cols-1
            gap-5
            sm:grid-cols-2
            lg:grid-cols-3
            xl:grid-cols-4
          "
                >
                    {teamMembers.map((member) => (
                        <TeamMemberCard key={member.id} member={member} />
                    ))}
                </div>
            </section>
        </main>
    );
}
