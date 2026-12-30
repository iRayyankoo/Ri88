"use client";

import React from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';

export type ImageStudioV3ToolId =
    | 'img-bg-remove'
    | 'img-mockup'
    | 'img-watermark'
    | 'img-collage';

const ImageStudioLoader = () => (
    <div className="flex flex-col items-center justify-center py-20 h-full w-full" dir="rtl">
        <Loader2 className="w-10 h-10 text-brand-primary animate-spin mb-4" aria-hidden="true" />
        <p className="text-text-muted font-cairo animate-pulse">جاري تحميل الأداة...</p>
    </div>
);

const BgRemoverStudio = dynamic(
    () => import('./BgRemoverStudio').then((m) => m.BgRemoverStudio),
    { loading: () => <ImageStudioLoader /> }
);
const ScreenshotMockupStudio = dynamic(
    () => import('./ScreenshotMockupStudio').then((m) => m.ScreenshotMockupStudio),
    { loading: () => <ImageStudioLoader /> }
);
const BatchWatermarkStudio = dynamic(
    () => import('./BatchWatermarkStudio').then((m) => m.BatchWatermarkStudio),
    { loading: () => <ImageStudioLoader /> }
);
const CollageCompareStudio = dynamic(
    () => import('./CollageCompareStudio').then((m) => m.CollageCompareStudio),
    { loading: () => <ImageStudioLoader /> }
);

export interface ImageStudioV3Props {
    toolId: ImageStudioV3ToolId;
}

export function ImageStudioV3({ toolId }: ImageStudioV3Props) {
    switch (toolId) {
        case 'img-bg-remove':
            return <BgRemoverStudio />;
        case 'img-mockup':
            return <ScreenshotMockupStudio />;
        case 'img-watermark':
            return <BatchWatermarkStudio />;
        case 'img-collage':
            return <CollageCompareStudio />;
        default:
            return null;
    }
}

export default ImageStudioV3;
