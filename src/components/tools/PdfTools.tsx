"use client";

import React from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';

const PdfModuleLoader = () => (
    <div className="flex flex-col items-center justify-center py-20 h-full w-full" dir="rtl">
        <Loader2 className="w-10 h-10 text-brand-primary animate-spin mb-4" aria-hidden="true" />
        <p className="text-text-muted font-cairo animate-pulse">جاري تحميل الأداة...</p>
    </div>
);

const PDFMerger = dynamic(() => import('./pdf/PdfMergeSplit').then((m) => m.PDFMerger), {
    loading: () => <PdfModuleLoader />,
});
const PDFSplitter = dynamic(() => import('./pdf/PdfMergeSplit').then((m) => m.PDFSplitter), {
    loading: () => <PdfModuleLoader />,
});
const PDFVisualOrganizer = dynamic(
    () => import('./pdf/PdfVisualOrganize').then((m) => m.PDFVisualOrganizer),
    { loading: () => <PdfModuleLoader /> }
);
const PDFCompressor = dynamic(
    () => import('./pdf/PdfImagesCompress').then((m) => m.PDFCompressor),
    { loading: () => <PdfModuleLoader /> }
);
const PDFToImages = dynamic(
    () => import('./pdf/PdfImagesCompress').then((m) => m.PDFToImages),
    { loading: () => <PdfModuleLoader /> }
);
const ImageToPDF = dynamic(
    () => import('./pdf/PdfImagesCompress').then((m) => m.ImageToPDF),
    { loading: () => <PdfModuleLoader /> }
);
const PDFCropper = dynamic(
    () => import('./pdf/PdfAnnotateExtract').then((m) => m.PDFCropper),
    { loading: () => <PdfModuleLoader /> }
);
const PDFExtractText = dynamic(
    () => import('./pdf/PdfAnnotateExtract').then((m) => m.PDFExtractText),
    { loading: () => <PdfModuleLoader /> }
);
const PDFPageNumbers = dynamic(
    () => import('./pdf/PdfAnnotateExtract').then((m) => m.PDFPageNumbers),
    { loading: () => <PdfModuleLoader /> }
);
const PDFWatermark = dynamic(
    () => import('./pdf/PdfAnnotateExtract').then((m) => m.PDFWatermark),
    { loading: () => <PdfModuleLoader /> }
);
const ExcelCsvJsonConverter = dynamic(
    () => import('./pdf/ExcelCsvJsonConverter').then((m) => m.ExcelCsvJsonConverter),
    { loading: () => <PdfModuleLoader /> }
);
const PdfSignAnnotate = dynamic(
    () => import('./pdf/PdfSignAnnotate').then((m) => m.PdfSignAnnotate),
    { loading: () => <PdfModuleLoader /> }
);
const PdfSecurityRedact = dynamic(
    () => import('./pdf/PdfSecurityRedact').then((m) => m.PdfSecurityRedact),
    { loading: () => <PdfModuleLoader /> }
);
const PdfOcrConvert = dynamic(
    () => import('./pdf/PdfOcrConvert').then((m) => m.PdfOcrConvert),
    { loading: () => <PdfModuleLoader /> }
);
const PdfAdvancedTools = dynamic(
    () => import('./pdf/PdfAdvancedTools').then((m) => m.PdfAdvancedTools),
    { loading: () => <PdfModuleLoader /> }
);
const PdfCraftTools = dynamic(
    () => import('./pdf/PdfCraftTools').then((m) => m.PdfCraftTools),
    { loading: () => <PdfModuleLoader /> }
);

interface ToolProps {
    toolId: string;
}

export default function PdfTools({ toolId }: ToolProps) {
    switch (toolId) {
        case 'pdf-merge':
            return <PDFMerger />;
        case 'pdf-split':
            return <PDFSplitter />;
        case 'pdf-compress':
            return <PDFCompressor />;
        case 'pdf-to-img':
            return <PDFToImages />;
        case 'pdf-extract-text':
            return <PDFExtractText />;
        case 'img-to-pdf':
            return <ImageToPDF />;
        case 'pdf-rotate':
            return <PDFVisualOrganizer key="rotate" mode="rotate" />;
        case 'pdf-rem':
            return <PDFVisualOrganizer key="remove" mode="remove" />;
        case 'pdf-ord':
            return <PDFVisualOrganizer key="reorder" mode="reorder" />;
        case 'pdf-crop':
            return <PDFCropper />;
        case 'pdf-page-num':
            return <PDFPageNumbers />;
        case 'pdf-watermark':
            return <PDFWatermark />;
        case 'pdf-sign':
            return <PdfSignAnnotate toolId="pdf-sign" />;
        case 'pdf-annotate':
            return <PdfSignAnnotate toolId="pdf-annotate" />;
        case 'pdf-header-footer':
            return <PdfSignAnnotate toolId="pdf-header-footer" />;
        case 'pdf-protect':
            return <PdfSecurityRedact toolId="pdf-protect" />;
        case 'pdf-unlock':
            return <PdfSecurityRedact toolId="pdf-unlock" />;
        case 'pdf-redact':
            return <PdfSecurityRedact toolId="pdf-redact" />;
        case 'pdf-metadata':
            return <PdfSecurityRedact toolId="pdf-metadata" />;
        case 'pdf-ocr':
            return <PdfOcrConvert toolId="pdf-ocr" />;
        case 'pdf-to-word':
            return <PdfOcrConvert toolId="pdf-to-word" />;
        case 'md-html-to-pdf':
            return <PdfOcrConvert toolId="md-html-to-pdf" />;
        case 'pdf-compare':
            return <PdfAdvancedTools toolId="pdf-compare" />;
        case 'pdf-nup':
            return <PdfAdvancedTools toolId="pdf-nup" />;
        case 'pdf-extract-images':
            return <PdfAdvancedTools toolId="pdf-extract-images" />;
        case 'pdf-forms':
            return <PdfCraftTools toolId="pdf-forms" />;
        case 'pdf-bookmarks':
            return <PdfCraftTools toolId="pdf-bookmarks" />;
        case 'dev-json-csv':
            return <ExcelCsvJsonConverter />;
        default:
            return null;
    }
}
