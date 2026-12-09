import { SetStateAction } from "react";

export interface ImageData {
    name: string;
    base64: string;
}

export interface ProjectType {
    id: string;
    title: string;
    description: string;
    longDescription: string;
    category: string;
    technologies: string[];
    image: string;
}

export interface EventType {
    id: string;
    title: string;
    description: string;
    date: string;
    time: string;
    location: string;
    capacity: number;
    attendanceOpen: boolean;
    registrationOpen: boolean;
}

export interface ActivityType {
    id: string;
    title: string;
    description: string;
    date: string;
    participants: number;
}

export interface TeamMember {
    id: string;
    firstName: string;
    lastName: string;
    role: string;
    image: string;
}

export interface CategoryTeamMember {
    category: string;
    team: TeamMember[];
}

export interface PublicUrlType {
    name: string;
    url: string;
}

export interface FormTeamType {
    id: string;
    firstName: string;
    lastName: string;
    role: string;
    image: string;
    category: string;
    description: string;
    department: string;
    github: string;
    linkedin: string;
}

export interface FormProjectType {
    id: string;
    title: string;
    description: string;
    image: string;
    longDescription: string;
    category: string;
    technologies: string;
}

export interface FormResourceType {
    id: string;
    name: string;
    url: string;
}

export interface FormActivityType {
    id: string;
    title: string;
    longDescription: string;
    shortDescription: string;
    date: string | undefined;
    participants: string;
}

export interface FormEventType {
    id: string;
    title: string;
    description: string;
    date: string;
    time: string;
    location: string;
    latitude?: number;
    longitude?: number;
    capacity: string;
    attendanceOpen?: boolean;
    formConfigJson?: any;
    registrationOpen?: boolean;
    attendanceFormConfigJson?: any;
    event_geo_location?: string;
}

export interface BlogUserType {
    sid: string;
    name: string;
    branch: string;
    bio: string;
    content: string;
    image: string;
}

export interface FormFieldProps {
    htmlFor: string;
    title: string;
    id: string;
    onChange:
        | ((value: SetStateAction<FormProjectType>) => void)
        | ((value: SetStateAction<FormTeamType>) => void)
        | ((value: SetStateAction<FormActivityType>) => void)
        | ((value: SetStateAction<FormEventType>) => void)
        | ((value: SetStateAction<HeroType>) => void)
        | ((value: SetStateAction<string>) => void)
        | ((value: SetStateAction<FormResourceType>) => void)
        | ((value: any) => void);
    placeholder: string;
    value: string | Date | undefined;
    type: "BLOB" | "TEXT" | "IMAGE" | "MARKDOWN" | "DATE" | "TIME" | "CATEGORY";
    setFileName?: (value: SetStateAction<string>) => void;
    imageData?: { name: string; base64: string };
    date?: Date | undefined;
    setDate?: (date: Date | undefined) => void;
}

export interface HeroType {
    heading: string;
    description: string;
}

export interface ImageObjectType {
    image1: string;
    image2: string;
    image3: string;
}

export interface ImageType {
    name: "";
    src: "";
}

export interface RepoType {
    name: string;
    url: string;
}

export interface TeamData {
    leader: any[];
    website: any[];
    mechanical: any[];
    electrical: any[];
    software: any[];
    length: number;
    emptyArrays: number;
    [key: string]: any;
}

export interface ReviewScore {
    personality: number;
    thinking: number;
    priorExperience: number;
    motivation: number;
    curiosity: number;
}

export interface ApplicantType {
    id: string;
    userId?: string;

    name: string;
    sid: string;
    phone?: string;

    // Registration / scheduling fields
    branch?: string;
    gender?: "male" | "female";
    isHostellers?: boolean;

    responses?: Record<string, string>;

    isWalkin: boolean;
    status: "pending" | "accepted" | "rejected";
    reviewScore?: ReviewScore;
    remarks?: string;
    reviewedBy?: string;
    reviewedAt?: string;
    createdAt: string;
}

export interface PanelistType {
    id: string;
    name: string;
    panelNumber: number;
    isOccupied: boolean;
    lastUpdated: string;
}

export interface PanelistAuthType {
    id: string;
    email: string;
    name: string;
    panel_number: number;
}
export type InterviewerType = {
    id: string;
    name: string;
    email: string;
    sid: string;
    phone: string;
    availableDays: string[];
    responses: Record<string, string>;
    status: "pending" | "accepted" | "rejected";
    createdAt?: string | null;
};

export interface FeatureFlagType {
    id: string;
    created_at: Date;
    updatedAt: Date;
    name: string;
    isEnabled: boolean;
}

export interface TechTalkDetails {
    id: string;
    societyName: string;
    showName: string;
    tagline: string;
    episodeNumber: number;

    channelId: string;
    channelUrl: string;
    currentVideoId: string | null;

    challenge: {
        week: number;
        title: string;
        brief: string;
        deadline: string;
    };

    socials: {
        label: string;
        href: string;
    }[];

    created_at: string;
}

export interface TechTalkChallenge {
    week: number;
    title: string;
    brief: string;
    deadline: string;
}

export interface TechTalkSocial {
    label: string;
    href: string;
}

export interface TechTalkDetails {
    id: string;
    created_at: string;

    societyName: string;
    showName: string;
    tagline: string;
    episodeNumber: number;

    channelId: string;
    channelUrl: string;
    currentVideoId: string | null;

    challenge: TechTalkChallenge;
    socials: TechTalkSocial[];
}

export type TechTalkDetailsInsert = Omit<TechTalkDetails, "id" | "created_at">;

export type TechTalkDetailsUpdate = Partial<TechTalkDetailsInsert>;

export interface TechTalkSubmission {
    id: string;
    created_at: string;
    name: string;
    episodeNumber: number;
    link: string;
}

export type TechTalkSubmissionInsert = Omit<
    TechTalkSubmission,
    "id" | "created_at"
>;

export enum DocumentType {
    ROOM_PERMISSION = "RoomPermission",
    LETTER = "Letter",
    AuditoriumPermission = "AuditoriumPermission",
}
