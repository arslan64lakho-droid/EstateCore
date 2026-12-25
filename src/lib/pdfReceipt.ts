import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { formatPkr } from '../types';

export interface ReceiptCertificateInput {
  refId: string;
  propertyTitle: string;
  city?: string;
  areaLabel?: string;
  agencyName: string;
  buyerName: string;
  buyerEmail?: string;
  buyerPhone?: string;
  pricePkr: number;
  dealType: string;
  status: string;
  issuedDate?: string;
  verifiedByName?: string;
  sourcePlatform?: string;
}

export function buildVerifyUrl(refId: string): string {
  const clean = encodeURIComponent(refId.replace(/[^a-zA-Z0-9_-]/g, '-'));
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://estate-core.vercel.app';
  return `${origin}/#/verify/${clean}`;
}

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 240,
    margin: 1,
    color: {
      dark: '#0f2b5b',
      light: '#ffffff',
    },
  });
}

export async function downloadReceiptCertificatePdf(input: ReceiptCertificateInput): Promise<void> {
  const verifyUrl = buildVerifyUrl(input.refId);
  const qrDataUrl = await generateQrDataUrl(verifyUrl);

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();

  // Outer refined border
  pdf.setDrawColor(219, 234, 254);
  pdf.setLineWidth(1.2);
  pdf.rect(10, 10, pageW - 20, 277);

  // Navy header banner
  pdf.setFillColor(15, 43, 91);
  pdf.rect(10, 10, pageW - 20, 42, 'F');

  // Accent strip
  pdf.setFillColor(29, 78, 216);
  pdf.rect(10, 52, pageW - 20, 3, 'F');

  // Brand Title
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(22);
  pdf.text('EstateOS', 20, 28);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(191, 219, 254);
  pdf.text('VERIFIED PROPERTY RECEIPT & OWNERSHIP CERTIFICATE', 20, 36);
  pdf.text('Pakistan Multi-Tenant Real Estate Platform · estate-core.vercel.app', 20, 42);

  // Status Stamp top-right inside header
  const isFinal = input.status === 'SOLD' || input.status === 'OWNED';
  if (isFinal) {
    pdf.setFillColor(5, 150, 105);
  } else if (input.status === 'CANCELLED') {
    pdf.setFillColor(220, 38, 38);
  } else {
    pdf.setFillColor(37, 99, 235);
  }
  pdf.roundedRect(pageW - 58, 20, 38, 13, 3, 3, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text(input.status.toUpperCase(), pageW - 39, 28.5, { align: 'center' });

  // Reference Metadata row
  pdf.setTextColor(15, 43, 91);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text('REFERENCE ID', 20, 68);
  pdf.text('ISSUED DATE', 110, 68);

  pdf.setFont('courier', 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(30, 41, 59);
  pdf.text(input.refId, 20, 75);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  pdf.text(
    input.issuedDate || new Date().toLocaleDateString('en-PK', { dateStyle: 'medium' }),
    110,
    75
  );

  // Divider
  pdf.setDrawColor(226, 232, 240);
  pdf.setLineWidth(0.4);
  pdf.line(20, 82, pageW - 20, 82);

  // Property Details Box
  pdf.setFillColor(248, 250, 252);
  pdf.roundedRect(20, 89, pageW - 40, 44, 3, 3, 'F');
  pdf.setDrawColor(226, 232, 240);
  pdf.roundedRect(20, 89, pageW - 40, 44, 3, 3, 'S');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(29, 78, 216);
  pdf.text('PROPERTY DETAILS', 26, 97);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.setTextColor(15, 23, 42);
  const titleLines = pdf.splitTextToSize(input.propertyTitle, pageW - 60);
  pdf.text(titleLines[0] || input.propertyTitle, 26, 106);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(71, 85, 105);
  const locParts = [input.city || 'Pakistan', input.areaLabel].filter(Boolean).join(' · ');
  pdf.text(`Location: ${locParts}`, 26, 115);
  pdf.text(`Transaction Type: ${input.dealType}`, 26, 122);
  if (input.sourcePlatform) {
    pdf.text(`Source: ${input.sourcePlatform}`, 115, 122);
  }

  // Price Highlight Box
  pdf.setFillColor(239, 246, 255);
  pdf.roundedRect(20, 141, pageW - 40, 26, 3, 3, 'F');
  pdf.setDrawColor(191, 219, 254);
  pdf.roundedRect(20, 141, pageW - 40, 26, 3, 3, 'S');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(29, 78, 216);
  pdf.text('TOTAL RECORDED VALUE (PKR)', 26, 150);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.setTextColor(15, 43, 91);
  pdf.text(formatPkr(input.pricePkr), 26, 160);

  pdf.setFont('courier', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(71, 85, 105);
  pdf.text(`PKR ${Number(input.pricePkr || 0).toLocaleString('en-PK')}`, pageW - 26, 160, {
    align: 'right',
  });

  // Two-column Buyer & Agency Section
  const colY = 179;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(29, 78, 216);
  pdf.text('BUYER / CLIENT', 20, colY);
  pdf.text('LISTING AGENCY', 110, colY);

  pdf.setDrawColor(226, 232, 240);
  pdf.line(20, colY + 2, 100, colY + 2);
  pdf.line(110, colY + 2, pageW - 20, colY + 2);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(15, 23, 42);
  pdf.text(input.buyerName, 20, colY + 10);
  pdf.text(input.agencyName, 110, colY + 10);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(71, 85, 105);
  if (input.buyerEmail) pdf.text(input.buyerEmail, 20, colY + 17);
  if (input.buyerPhone) pdf.text(input.buyerPhone, 20, colY + 23);
  pdf.text('Verified EstateOS Partner', 110, colY + 17);
  if (input.verifiedByName) {
    pdf.setTextColor(5, 150, 105);
    pdf.setFont('helvetica', 'bold');
    pdf.text(`Verified by: ${input.verifiedByName}`, 110, colY + 24);
  }

  // QR Verification Section
  pdf.setFillColor(248, 250, 252);
  pdf.roundedRect(20, 218, pageW - 40, 46, 3, 3, 'F');
  pdf.setDrawColor(191, 219, 254);
  pdf.roundedRect(20, 218, pageW - 40, 46, 3, 3, 'S');

  pdf.addImage(qrDataUrl, 'PNG', 26, 223, 36, 36);

  pdf.setTextColor(15, 43, 91);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text('Scan QR Code to Verify Authenticity', 70, 232);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(71, 85, 105);
  pdf.text(
    'Anyone scanning this QR code can confirm this property status directly on',
    70,
    240
  );
  pdf.text(
    'EstateOS without exposing private buyer email, phone number, or CNIC.',
    70,
    245
  );
  pdf.setFont('courier', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(29, 78, 216);
  pdf.text(verifyUrl, 70, 254, { maxWidth: pageW - 96 });

  // Footer
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(100, 116, 139);
  pdf.text(
    'Generated electronically by EstateOS · Founded & Engineered by Muhammad Rizwan · Nawabshah, Pakistan',
    pageW / 2,
    278,
    { align: 'center' }
  );

  const safeName = input.refId.replace(/[^a-zA-Z0-9_-]/g, '-');
  pdf.save(`EstateOS-Receipt-${safeName}.pdf`);
}
