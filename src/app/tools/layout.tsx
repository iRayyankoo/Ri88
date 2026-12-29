import React from 'react';
import { PdfPipelineProvider } from '@/context/PdfPipelineContext';

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
    return <PdfPipelineProvider>{children}</PdfPipelineProvider>;
}
