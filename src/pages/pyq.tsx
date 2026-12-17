import { useState, useEffect, useMemo } from "react";
import { client } from "@/lib/supabase/supabase";
import {
    PYQ_BRANCHES,
    fetchVerifiedPapers,
    QuestionPaper,
} from "@/lib/supabase/actions/pyq.actions";
import {
    uploadPaper,
    deletePaper,
    getStorageImageUrl,
} from "@/lib/supabase/actions/storage.actions";
import { getProfileFromUserId } from "@/lib/supabase/actions/profiles.actions";
import PageHead from "@/components/layout/PageHead";
import { Loader } from "@/components/layout/Loader";
import { useAuthRole } from "@/lib/useAuthRole";
import { toast } from "sonner";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    DynamicForm,
    FormConfig,
    FormConfigKey,
    SectionKey,
    FieldConfigKey,
    FieldType,
    SubmitConfigKey,
    InputMode,
} from "@/lib/form-builder";
import dynamic from "next/dynamic";
import DinoSubmitOverlay from "@/components/DinoSubmitOverlay";
import { Filter } from "lucide-react";

const PdfPreview = dynamic(() => import("@/components/PdfPreview"), {
    ssr: false,
});

const labelMapping: Record<string, string> = {
    midterm: "Mid Semester Papers",
    endterm: "End Semester Papers",
};

const PYQPage = () => {
    const [papers, setPapers] = useState<QuestionPaper[]>([]);
    const [loading, setLoading] = useState(true);
    const [isUploadOpen, setIsUploadOpen] = useState(false);
    const [selectedPaper, setSelectedPaper] = useState<QuestionPaper | null>(
        null,
    );
    const [paperUrl, setPaperUrl] = useState<string | null>(null);
    const [selectedBranch, setSelectedBranch] = useState<string>("all");
    const { user, userId } = useAuthRole();

    const filteredPapers = useMemo(() => {
        if (selectedBranch == "all") return papers;
        return papers.filter((paper) => {
            return paper.branch === selectedBranch;
        });
    }, [papers, selectedBranch]);

    const groupedPapers = useMemo(() => {
        const years: Record<number, Record<string, QuestionPaper[]>> = {};

        filteredPapers.forEach((paper) => {
            ((years[paper.year] ??= {})[paper.type] ??= []).push(paper);
        });

        const typeOrder = ["midterm", "endterm"]; // match your DB values

        return Object.entries(years)
            .sort(([a], [b]) => Number(b) - Number(a))
            .map(([year, types]) => ({
                year: Number(year),
                types: Object.entries(types)
                    .sort(
                        ([a], [b]) =>
                            typeOrder.indexOf(a) - typeOrder.indexOf(b),
                    )
                    .map(([type, papers]) => ({ type, papers })),
            }));
    }, [filteredPapers]);

    const pyqUploadFormConfig: FormConfig = {
        [FormConfigKey.SECTIONS]: [
            {
                [SectionKey.FIELDS]: [
                    {
                        [FieldConfigKey.NAME]: "courseCode",
                        [FieldConfigKey.LABEL]: "Course Code and Name",
                        [FieldConfigKey.TYPE]: FieldType.TEXT,
                        [FieldConfigKey.REQUIRED]: true,
                        [FieldConfigKey.PLACEHOLDER]:
                            "Enter course code (e.g., CS101 (Introduction to C++))",
                    },
                    {
                        [FieldConfigKey.NAME]: "year",
                        [FieldConfigKey.LABEL]: "Year",
                        [FieldConfigKey.TYPE]: FieldType.TEXT,
                        [FieldConfigKey.REQUIRED]: true,
                        [FieldConfigKey.PLACEHOLDER]: "Year (e.g., 2026)",
                        [FieldConfigKey.INPUT_MODE]: InputMode.NUMERIC,
                    },
                    {
                        [FieldConfigKey.NAME]: "type",
                        [FieldConfigKey.LABEL]: "Paper Type",
                        [FieldConfigKey.TYPE]: FieldType.SELECT,
                        [FieldConfigKey.REQUIRED]: true,
                        [FieldConfigKey.OPTIONS]: [
                            { label: "Mid-term", value: "midterm" },
                            { label: "End-term", value: "endterm" },
                        ],
                    },
                    {
                        [FieldConfigKey.NAME]: "branch",
                        [FieldConfigKey.LABEL]: "Branch",
                        [FieldConfigKey.TYPE]: FieldType.SELECT,
                        [FieldConfigKey.REQUIRED]: true,
                        [FieldConfigKey.PLACEHOLDER]: "Select branch",
                        [FieldConfigKey.OPTIONS]: PYQ_BRANCHES.map(
                            (branch) => ({
                                label: branch,
                                value: branch,
                            }),
                        ),
                    },
                    {
                        [FieldConfigKey.NAME]: "file",
                        [FieldConfigKey.LABEL]: "Question Paper PDF",
                        [FieldConfigKey.TYPE]: FieldType.FILE,
                        [FieldConfigKey.REQUIRED]: true,
                    },
                ],
            },
        ],
        [FormConfigKey.SUBMIT]: {
            [SubmitConfigKey.LABEL]: "Upload",
            [SubmitConfigKey.LOADING_LABEL]: "Uploading...",
        },
    };

    useEffect(() => {
        const loadPapers = async () => {
            try {
                const data = await fetchVerifiedPapers();
                setPapers(data);
            } catch (error) {
                console.error("Failed to fetch papers:", error);
                toast.error("Failed to fetch papers");
            } finally {
                setLoading(false);
            }
        };
        loadPapers();
    }, []);

    useEffect(() => {
        const fetchUrl = async () => {
            if (selectedPaper) {
                const url = await getStorageImageUrl(
                    selectedPaper.filePath,
                    "verifiedPapers",
                );
                setPaperUrl(url);
            } else {
                setPaperUrl(null);
            }
        };
        fetchUrl();
    }, [selectedPaper]);

    const handleUpload = async (values: any) => {
        const { file, courseCode, year, type, branch } = values;

        if (!file || !courseCode || !year || !type || !userId || !branch)
            return;

        // Get profile ID
        const { data: profile, error: profileError } =
            await getProfileFromUserId(userId);
        if (profileError || !profile) {
            toast.error("Could not find your profile");
            return;
        }

        // 1. Upload to storage
        const fileExt = file.name.split(".").pop();
        const fileName = `${courseCode}_${year}_${Date.now()}.${fileExt}`;

        try {
            await uploadPaper(fileName, file, "unverifiedPapers");
        } catch (error) {
            console.error("Upload error:", error);
            toast.error("Failed to upload file");
            return;
        }

        // 2. Insert DB record
        try {
            const {
                data: { session },
            } = await client.auth.getSession();
            const response = await fetch("/api/pyq/upload", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session?.access_token || ""}`,
                },
                body: JSON.stringify({
                    courseCode,
                    year: parseInt(year),
                    type,
                    filePath: fileName,
                    uploaderId: profile.id, // Pass profile ID
                    branch: branch,
                }),
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || "Failed to upload paper");
            }

            toast.success("Paper uploaded for verification!");
            setIsUploadOpen(false);
        } catch (error) {
            // ROLLBACK: Cleanup the orphaned file
            try {
                await deletePaper(fileName, "unverifiedPapers");
                toast.success("Transaction rolled back: file cleaned up.");
            } catch (rollbackError) {
                console.error("Rollback failed:", rollbackError);
                toast.error(
                    "Database error, and failed to cleanup file. Please contact support.",
                );
            }

            console.error("DB error:", error);
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Failed to save paper details.",
            );
        }
    };

    return (
        <Loader isLoading={loading}>
            <PageHead
                title="Previous Year Questions | Robotics PEC"
                description="Explore previous year question papers for different courses."
            />
            <div className="container mx-auto p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6">
                    <h1 className="text-3xl font-bold">
                        Previous Year Questions
                    </h1>
                    <div className="flex flex-wrap items-center gap-3">
                        <search className="flex w-full sm:w-auto items-center gap-2">
                            <label
                                htmlFor="branch-filter"
                                className="text-sm font-medium whitespace-nowrap"
                            >
                                Branch
                            </label>
                            <Filter className="h-5 w-4 shrink-0 text-muted-foreground" />
                            <Select
                                value={selectedBranch}
                                onValueChange={setSelectedBranch}
                            >
                                <SelectTrigger
                                    id="branch-filter"
                                    className="w-30 sm:w-full"
                                >
                                    <SelectValue placeholder="All Branches" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        All Branches
                                    </SelectItem>
                                    {PYQ_BRANCHES.map((branch) => (
                                        <SelectItem key={branch} value={branch}>
                                            {branch}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </search>

                        {user && (
                            <Dialog
                                open={isUploadOpen}
                                onOpenChange={setIsUploadOpen}
                            >
                                <DialogTrigger asChild>
                                    <Button>Upload Paper</Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>Upload Paper</DialogTitle>
                                    </DialogHeader>
                                    <DynamicForm
                                        config={pyqUploadFormConfig}
                                        onSubmit={handleUpload}
                                    />
                                </DialogContent>
                            </Dialog>
                        )}
                    </div>
                </div>

                {groupedPapers.length === 0 ? (
                    <p>No papers found.</p>
                ) : (
                    <Accordion type="single" collapsible className="w-full">
                        {groupedPapers.map(({ year, types }) => (
                            <AccordionItem key={year} value={year.toString()}>
                                <AccordionTrigger className="text-2xl font-bold">
                                    {year}
                                </AccordionTrigger>
                                <AccordionContent>
                                    <Accordion type="multiple" className="pl-2">
                                        {types.map(({ type, papers }) => (
                                            <AccordionItem
                                                key={type}
                                                value={type}
                                            >
                                                <AccordionTrigger className="text-lg font-semibold">
                                                    {labelMapping[type]}
                                                </AccordionTrigger>
                                                <AccordionContent>
                                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                                        {papers.map((paper) => (
                                                            <div
                                                                key={paper.id}
                                                                className="border p-4 rounded shadow cursor-pointer hover:bg-gray-50"
                                                                onClick={() =>
                                                                    setSelectedPaper(
                                                                        paper,
                                                                    )
                                                                }
                                                            >
                                                                <h4 className="text-xl font-semibold">
                                                                    {
                                                                        paper.courseCode
                                                                    }
                                                                </h4>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </AccordionContent>
                                            </AccordionItem>
                                        ))}
                                    </Accordion>
                                </AccordionContent>
                            </AccordionItem>
                        ))}
                    </Accordion>
                )}

                {/* PDF Preview Dialog */}
                <Dialog
                    open={!!selectedPaper}
                    onOpenChange={() => setSelectedPaper(null)}
                >
                    <DialogContent className="max-w-4xl h-[80vh] flex flex-col gap-3">
                        <DialogHeader>
                            <DialogTitle>
                                {selectedPaper?.courseCode} -{" "}
                                {selectedPaper?.year}
                            </DialogTitle>
                        </DialogHeader>
                        {paperUrl ? (
                            <>
                                <PdfPreview url={paperUrl} />
                                <a
                                    href={paperUrl}
                                    download
                                    className="text-sm text-blue-500 hover:underline"
                                >
                                    Download PDF
                                </a>
                            </>
                        ) : (
                            <DinoSubmitOverlay
                                submitting={true}
                                onClose={() => {}}
                            />
                        )}
                    </DialogContent>
                </Dialog>
            </div>
        </Loader>
    );
};

export default PYQPage;
