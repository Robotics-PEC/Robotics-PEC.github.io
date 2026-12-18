import { client } from "@/lib/supabase/supabase";

export const PYQ_BRANCHES = [
    "All Branches",
    "Aerospace Engineering",
    "Bachelor of Design (B.Des)",
    "Civil Engineering",
    "Computer Science & Engineering",
    "Computer Science & Engineering (AI)",
    "Computer Science & Engineering (DS)",
    "Electrical Engineering",
    "Electronics & Communication Engineering",
    "Electronics Engineering (VLSI)",
    "Materials and Metallurgical Engineering",
    "Mathematics and Computing",
    "Mechanical Engineering",
    "Production & Industrial Engineering",
] as const;

export interface QuestionPaper {
    id: string;
    courseCode: string;
    year: number;
    type: "midterm" | "endterm";
    filePath: string;
    uploaderId: string;
    isVerified: boolean;
    created_at: string;
    branch?: string | null;
}

export const fetchVerifiedPapers = async () => {
    const { data, error } = await client
        .from("questionPapers")
        .select("*")
        .eq("isVerified", true)
        .order("created_at", { ascending: false });

    if (error) {
        throw new Error(error.message);
    }
    return data as QuestionPaper[];
};

export const fetchAllPapers = async () => {
    const { data, error } = await client
        .from("question_papers_admin_view")
        .select("*");

    if (error) {
        throw new Error(error.message);
    }
    return data as QuestionPaper[];
};
