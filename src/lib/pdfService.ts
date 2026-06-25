import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatCurrency } from './utils';

// Helper for Arabic text rendering (very basic support as jsPDF needs fonts for full Arabic)
// For a production app, we'd bundle an Arabic font like Tajawal
export const generateInvoicePDF = (invoice: any, details: any) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // Since jsPDF doesn't support RTL/Arabic without a custom font file,
  // we'll use English labels for the PDF generation for now, or just placeholders.
  // In a real scenario, the user would provide the font.
  
  // Header
  doc.setFontSize(22);
  doc.text('INVOICE', 105, 20, { align: 'center' });
  
  doc.setFontSize(12);
  doc.text(`Invoice #: ${invoice.id.toUpperCase()}`, 20, 30);
  doc.text(`Date: ${invoice.dueDate}`, 20, 37);
  doc.text(`Status: ${invoice.status.toUpperCase()}`, 20, 44);

  // Tenant Info
  doc.setFontSize(14);
  doc.text('Bill To:', 20, 60);
  doc.setFontSize(12);
  doc.text(`Tenant: ${details.tenant?.name || 'N/A'}`, 25, 67);
  doc.text(`Property: ${details.building?.name || 'N/A'}`, 25, 74);
  doc.text(`Unit: ${details.apartment?.apartmentNumber || 'N/A'}`, 25, 81);

  // Table
  autoTable(doc, {
    startY: 95,
    head: [['Description', 'Amount']],
    body: [
      [invoice.description, formatCurrency(invoice.amount)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [37, 99, 235] }
  });

  // Total
  const finalY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(14);
  doc.text(`Total Amount: ${formatCurrency(invoice.amount)}`, 140, finalY);

  // Footer
  doc.setFontSize(10);
  doc.setTextColor(150);
  doc.text('Property Management System - Secure Cloud Payment', 105, 280, { align: 'center' });

  doc.save(`Invoice_${invoice.id}.pdf`);
};

export const generateReportPDF = (title: string, data: any[], headers: string[], filename: string) => {
  const doc = new jsPDF();
  
  doc.setFontSize(18);
  doc.text(title, 105, 15, { align: 'center' });
  
  autoTable(doc, {
    startY: 25,
    head: [headers],
    body: data,
    theme: 'striped',
    headStyles: { fillColor: [51, 65, 85] }
  });
  
  doc.save(`${filename}.pdf`);
};

export const handlePrint = () => {
  window.print();
};
