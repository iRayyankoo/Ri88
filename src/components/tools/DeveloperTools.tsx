"use client";
import React from 'react';
import { JsonFormatterTool } from './dev/JsonFormatterTool';
import { SqlFormatterTool } from './dev/SqlFormatterTool';
import { RegexTesterTool } from './dev/RegexTesterTool';
import { JwtDecoderTool } from './dev/JwtDecoderTool';
import { HashGeneratorTool } from './dev/HashGeneratorTool';
import { Base64Tool } from './dev/Base64Tool';
import { UrlTool } from './dev/UrlTool';
import { CronTool } from './dev/CronTool';
import {
    Base64ToImageTool,
    ScreenResolutionTool,
    UnixTimestampTool,
} from './dev/UnixScreenTools';
import { ColorConverterTool } from './images/ColorConverterTool';
import { MetaPreviewTool } from './text/MetaPreviewTool';
import { TextDiffTool } from './text/TextDiffTool';

// Main DeveloperTools Switch Barrel (Exact 14 Surviving Slugs)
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
        default:
            return null;
    }
}
