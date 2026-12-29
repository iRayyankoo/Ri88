"use client";

import React from 'react';
import { PDFMerger, PDFSplitter } from './pdf/PdfMergeSplit';
import { PDFVisualOrganizer } from './pdf/PdfVisualOrganize';
import { ImageToPDF, PDFCompressor, PDFToImages } from './pdf/PdfImagesCompress';
import {
    PDFCropper,
    PDFExtractText,
    PDFPageNumbers,
    PDFWatermark,
} from './pdf/PdfAnnotateExtract';
import { ExcelCsvJsonConverter } from './pdf/ExcelCsvJsonConverter';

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
            return <PDFVisualOrganizer mode="rotate" />;
        case 'pdf-rem':
            return <PDFVisualOrganizer mode="remove" />;
        case 'pdf-ord':
            return <PDFVisualOrganizer mode="reorder" />;
        case 'pdf-crop':
            return <PDFCropper />;
        case 'pdf-page-num':
            return <PDFPageNumbers />;
        case 'pdf-watermark':
            return <PDFWatermark />;
        case 'dev-json-csv':
            return <ExcelCsvJsonConverter />;
        default:
            return null;
    }
}
