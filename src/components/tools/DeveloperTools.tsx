"use client";

import React from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';

const DevModuleLoader = () => (
    <div className="flex flex-col items-center justify-center py-20 h-full w-full" dir="rtl">
        <Loader2 className="w-10 h-10 text-brand-primary animate-spin mb-4" aria-hidden="true" />
        <p className="text-text-muted font-cairo animate-pulse">جاري تحميل الأداة...</p>
    </div>
);

const JsonFormatterTool = dynamic(
    () => import('./dev/JsonFormatterTool').then((m) => m.JsonFormatterTool),
    { loading: () => <DevModuleLoader /> }
);
const SqlFormatterTool = dynamic(
    () => import('./dev/SqlFormatterTool').then((m) => m.SqlFormatterTool),
    { loading: () => <DevModuleLoader /> }
);
const RegexTesterTool = dynamic(
    () => import('./dev/RegexTesterTool').then((m) => m.RegexTesterTool),
    { loading: () => <DevModuleLoader /> }
);
const JwtDecoderTool = dynamic(
    () => import('./dev/JwtDecoderTool').then((m) => m.JwtDecoderTool),
    { loading: () => <DevModuleLoader /> }
);
const HashGeneratorTool = dynamic(
    () => import('./dev/HashGeneratorTool').then((m) => m.HashGeneratorTool),
    { loading: () => <DevModuleLoader /> }
);
const Base64Tool = dynamic(
    () => import('./dev/Base64Tool').then((m) => m.Base64Tool),
    { loading: () => <DevModuleLoader /> }
);
const UrlTool = dynamic(
    () => import('./dev/UrlTool').then((m) => m.UrlTool),
    { loading: () => <DevModuleLoader /> }
);
const CronTool = dynamic(
    () => import('./dev/CronTool').then((m) => m.CronTool),
    { loading: () => <DevModuleLoader /> }
);
const Base64ToImageTool = dynamic(
    () => import('./dev/UnixScreenTools').then((m) => m.Base64ToImageTool),
    { loading: () => <DevModuleLoader /> }
);
const ScreenResolutionTool = dynamic(
    () => import('./dev/UnixScreenTools').then((m) => m.ScreenResolutionTool),
    { loading: () => <DevModuleLoader /> }
);
const UnixTimestampTool = dynamic(
    () => import('./dev/UnixScreenTools').then((m) => m.UnixTimestampTool),
    { loading: () => <DevModuleLoader /> }
);
const ColorConverterTool = dynamic(
    () => import('./images/ColorConverterTool').then((m) => m.ColorConverterTool),
    { loading: () => <DevModuleLoader /> }
);
const MetaPreviewTool = dynamic(
    () => import('./text/MetaPreviewTool').then((m) => m.MetaPreviewTool),
    { loading: () => <DevModuleLoader /> }
);
const TextDiffTool = dynamic(
    () => import('./text/TextDiffTool').then((m) => m.TextDiffTool),
    { loading: () => <DevModuleLoader /> }
);
const AiTokenCalcTool = dynamic(
    () => import('./dev/AiTokenCalcTool').then((m) => m.AiTokenCalcTool),
    { loading: () => <DevModuleLoader /> }
);
const YamlTsConverterTool = dynamic(
    () => import('./dev/YamlTsConverterTool').then((m) => m.YamlTsConverterTool),
    { loading: () => <DevModuleLoader /> }
);
const MermaidStudioTool = dynamic(
    () => import('./dev/MermaidStudioTool').then((m) => m.MermaidStudioTool),
    { loading: () => <DevModuleLoader /> }
);

// Main DeveloperTools Switch Barrel (14 Existing + 3 New v3.0 Slugs)
export default function DeveloperTools({ toolId }: { toolId: string }) {
    switch (toolId) {
        case 'dev-json':
            return <JsonFormatterTool />;
        case 'dev-base64':
            return <Base64Tool />;
        case 'dev-hash':
            return <HashGeneratorTool />;
        case 'dev-url':
            return <UrlTool />;
        case 'dev-regex':
            return <RegexTesterTool />;
        case 'dev-diff':
            return <TextDiffTool />;
        case 'dev-sql':
            return <SqlFormatterTool />;
        case 'dev-colors':
            return <ColorConverterTool />;
        case 'tech-base64-img':
            return <Base64ToImageTool />;
        case 'dev-unix':
            return <UnixTimestampTool />;
        case 'dev-jwt':
            return <JwtDecoderTool />;
        case 'dev-cron':
            return <CronTool />;
        case 'dev-meta':
            return <MetaPreviewTool />;
        case 'dev-screen':
            return <ScreenResolutionTool />;
        case 'ai-token-calc':
            return <AiTokenCalcTool />;
        case 'dev-yaml-ts':
            return <YamlTsConverterTool />;
        case 'dev-mermaid':
            return <MermaidStudioTool />;
        default:
            return null;
    }
}
