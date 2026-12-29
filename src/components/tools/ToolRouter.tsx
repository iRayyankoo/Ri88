"use client";
import React from 'react';
import dynamic from 'next/dynamic';
import { Tool, getToolBySlug } from '@/data/tools';
import { Loader2 } from 'lucide-react';

export type ToolModuleKey =
    | 'SaudiTools'
    | 'FinanceTools'
    | 'PdfTools'
    | 'BusinessTools'
    | 'TimeTools'
    | 'EducationTools'
    | 'GamingTools'
    | 'HealthTools'
    | 'MediaTools'
    | 'DesignTools'
    | 'TextTools'
    | 'ContentTools'
    | 'DeveloperTools'
    | 'ProductivityTools';

export const SURVIVING_TOOL_MODULES: readonly ToolModuleKey[] = [
    'SaudiTools',
    'FinanceTools',
    'PdfTools',
    'BusinessTools',
    'TimeTools',
    'EducationTools',
    'GamingTools',
    'HealthTools',
    'MediaTools',
    'DesignTools',
    'TextTools',
    'ContentTools',
    'DeveloperTools',
    'ProductivityTools',
] as const;

export function resolveToolRouteTarget(tool: Pick<Tool, 'id' | 'cat'>): ToolModuleKey {
    const { id, cat } = tool;

    // Explicit cross-category routing overrides (disjoint M2 / M3 ownership)
    if (id === 'dev-json-csv') return 'PdfTools';
    if (id === 'prod-inv' || id === 'prod-iban' || id === 'saudi-zatca-qr') return 'SaudiTools';
    if (id === 'fin-gold-zakat') return 'FinanceTools';
    if (id === 'social-fancy' || id === 'text-thread' || id === 'text-readtime') return 'TextTools';

    switch (cat) {
        case 'saudi':
            return 'SaudiTools';
        case 'finance':
            return 'FinanceTools';
        case 'pdf':
            return 'PdfTools';
        case 'business':
            return 'BusinessTools';
        case 'time':
            return 'TimeTools';
        case 'education':
            return 'EducationTools';
        case 'gaming':
            return 'GamingTools';
        case 'health':
            return 'HealthTools';
        case 'image':
        case 'media':
            return 'MediaTools';
        case 'design':
            return 'DesignTools';
        case 'text':
            return 'TextTools';
        case 'content':
            return 'ContentTools';
        case 'developer':
            return 'DeveloperTools';
        case 'productivity':
            return 'ProductivityTools';
    }
}

// Loading Fallback
const ToolLoader = () => (
    <div className="flex flex-col items-center justify-center py-20 h-full w-full">
        <Loader2 className="w-10 h-10 text-brand-primary animate-spin mb-4" />
        <p className="text-text-muted font-cairo animate-pulse">جاري تحميل الأداة...</p>
    </div>
);

// Dynamic Imports for Code Splitting (14 surviving zero-mock modules)
const SaudiTools = dynamic(() => import('./SaudiTools'), { loading: () => <ToolLoader /> });
const FinanceTools = dynamic(() => import('./FinanceTools'), { loading: () => <ToolLoader /> });
const PdfTools = dynamic(() => import('./PdfTools'), { loading: () => <ToolLoader /> });
const BusinessTools = dynamic(() => import('./BusinessTools'), { loading: () => <ToolLoader /> });
const TimeTools = dynamic(() => import('./TimeTools'), { loading: () => <ToolLoader /> });
const EducationTools = dynamic(() => import('./EducationTools'), { loading: () => <ToolLoader /> });
const GamingTools = dynamic(() => import('./GamingTools'), { loading: () => <ToolLoader /> });
const HealthTools = dynamic(() => import('./HealthTools'), { loading: () => <ToolLoader /> });
const MediaTools = dynamic(() => import('./MediaTools'), { loading: () => <ToolLoader /> });
const DesignTools = dynamic(() => import('./DesignTools'), { loading: () => <ToolLoader /> });
const TextTools = dynamic(() => import('./TextTools'), { loading: () => <ToolLoader /> });
const ContentTools = dynamic(() => import('./ContentTools'), { loading: () => <ToolLoader /> });
const DeveloperTools = dynamic(() => import('./DeveloperTools'), { loading: () => <ToolLoader /> });
const ProductivityTools = dynamic(() => import('./ProductivityTools'), { loading: () => <ToolLoader /> });

interface ToolRouterProps {
    tool?: Tool;
    toolId?: string;
}

export default function ToolRouter({ tool, toolId }: ToolRouterProps) {
    const resolvedTool = tool ?? (toolId ? getToolBySlug(toolId) : undefined);

    if (!resolvedTool) {
        return (
            <div className="text-center py-12 px-4 rounded-2xl bg-surface-raised border border-border-subtle text-text-muted font-cairo">
                <p className="font-bold text-text-primary mb-1">الأداة المطلوبة غير متوفرة</p>
                <p className="text-sm">{toolId ?? ''}</p>
            </div>
        );
    }

    const id = resolvedTool.id;
    const target = resolveToolRouteTarget(resolvedTool);

    switch (target) {
        case 'SaudiTools':
            return <SaudiTools toolId={id} />;
        case 'FinanceTools':
            return <FinanceTools toolId={id} />;
        case 'PdfTools':
            return <PdfTools toolId={id} />;
        case 'BusinessTools':
            return <BusinessTools toolId={id} />;
        case 'TimeTools':
            return <TimeTools toolId={id} />;
        case 'EducationTools':
            return <EducationTools toolId={id} />;
        case 'GamingTools':
            return <GamingTools toolId={id} />;
        case 'HealthTools':
            return <HealthTools toolId={id} />;
        case 'MediaTools':
            return <MediaTools toolId={id} />;
        case 'DesignTools':
            return <DesignTools toolId={id} />;
        case 'TextTools':
            return <TextTools toolId={id} />;
        case 'ContentTools':
            return <ContentTools toolId={id} />;
        case 'DeveloperTools':
            return <DeveloperTools toolId={id} />;
        case 'ProductivityTools':
            return <ProductivityTools toolId={id} />;
    }
}
