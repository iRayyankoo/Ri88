"use client";

import React from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';

const MediaModuleLoader = () => (
    <div className="flex flex-col items-center justify-center py-20 h-full w-full" dir="rtl">
        <Loader2 className="w-10 h-10 text-brand-primary animate-spin mb-4" aria-hidden="true" />
        <p className="text-text-muted font-cairo animate-pulse">جاري تحميل الأداة...</p>
    </div>
);

const AudioTrimmerStudio = dynamic(
    () => import('./AudioTrimmerStudio').then((m) => m.AudioTrimmerStudio),
    { loading: () => <MediaModuleLoader /> }
);

const VideoToGifStudio = dynamic(
    () => import('./VideoToGifStudio').then((m) => m.VideoToGifStudio),
    { loading: () => <MediaModuleLoader /> }
);

export interface MediaStudioV3Props {
    toolId: 'audio-trimmer' | 'video-to-gif';
}

export function MediaStudioV3({ toolId }: MediaStudioV3Props) {
    switch (toolId) {
        case 'audio-trimmer':
            return <AudioTrimmerStudio />;
        case 'video-to-gif':
            return <VideoToGifStudio />;
        default:
            return null;
    }
}

export default MediaStudioV3;
