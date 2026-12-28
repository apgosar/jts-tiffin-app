import { jsPDF } from 'jspdf';

function formatInrPdf(amount) {
  const num = Number(amount) || 0;
  return `Rs. ${num.toLocaleString('en-IN')}/-`;
}

function buildSafeFileName(quote) {
  const rawName = (quote.customer?.name || 'Customer').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const rawDate = (quote.date || '').replace(/\//g, '-');
  return `JTS_Quotation_${rawName}_${rawDate || quote.quoteId || 'Quote'}.pdf`;
}

export function generateQuotationPdf(quote) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  // ── Letterhead Top Banner (JTS Navy #1A237E) ──
  doc.setFillColor(26, 35, 126);
  doc.rect(0, 0, pageWidth, 34, 'F');

  // Gold Accent Strip (#F9A825)
  doc.setFillColor(249, 168, 37);
  doc.rect(0, 34, pageWidth, 2.5, 'F');

  // Brand Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('JAIN TIFFIN SERVICES', pageWidth / 2, 14, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(235, 238, 255);
  doc.text('We make sure you eat healthy and stay healthy', pageWidth / 2, 21, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(249, 168, 37);
  doc.text('Keyur Shah  |  Phone / WhatsApp: 87790 84488', pageWidth / 2, 28.5, { align: 'center' });

  // ── Quotation Title & Meta ──
  let y = 46;
  doc.setTextColor(198, 40, 40); // JTS Red #C62828
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('BULK FOOD QUOTATION', margin, y);

  doc.setTextColor(80, 80, 80);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Quote ID: #${quote.quoteId || ''}`, pageWidth - margin, y - 2, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(26, 35, 126);
  doc.text(`Event / Delivery Date: ${quote.date || '-'}`, pageWidth - margin, y + 3.5, { align: 'right' });

  y += 9;
  doc.setDrawColor(225, 225, 225);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageWidth - margin, y);

  // ── Customer Details Card ──
  y += 7;
  const cust = quote.customer || {};
  const addressLines = cust.address ? doc.splitTextToSize(cust.address, contentWidth - 10) : [];
  const cardHeight = 18 + (addressLines.length > 0 ? addressLines.length * 4.5 + 2 : 0);

  doc.setFillColor(250, 250, 252);
  doc.setDrawColor(230, 232, 240);
  doc.roundedRect(margin, y, contentWidth, cardHeight, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(120, 120, 130);
  doc.text('PREPARED FOR', margin + 5, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(20, 20, 30);
  doc.text(cust.name || 'Customer', margin + 5, y + 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(70, 70, 80);
  doc.text(`Mobile: ${cust.phone || '-'}`, pageWidth - margin - 5, y + 12.5, { align: 'right' });

  if (addressLines.length > 0) {
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 100);
    doc.text(addressLines, margin + 5, y + 18.5);
  }

  y += cardHeight + 9;

  // ── Menu Items Section ──
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(26, 35, 126);
  doc.text('MENU ITEMS', margin, y);
  y += 4;

  // Table header
  doc.setFillColor(26, 35, 126);
  doc.rect(margin, y, contentWidth, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('#', margin + 5, y + 5.3);
  doc.text('Item Name', margin + 16, y + 5.3);
  y += 8;

  const items = Array.isArray(quote.items) ? quote.items : [];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  items.forEach((rawItem, idx) => {
    const itemName = typeof rawItem === 'string' ? rawItem : (rawItem?.name || rawItem?.item || '');
    const wrapped = doc.splitTextToSize(itemName, contentWidth - 22);
    const rowH = Math.max(7.5, wrapped.length * 4.8 + 2.8);

    // Page break safety
    if (y + rowH > pageHeight - 55) {
      doc.addPage();
      y = 20;
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 249, 252);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }
    doc.setDrawColor(232, 234, 240);
    doc.line(margin, y + rowH, pageWidth - margin, y + rowH);

    doc.setTextColor(110, 110, 120);
    doc.setFont('helvetica', 'bold');
    doc.text(`${idx + 1}.`, margin + 5, y + 5.2);

    doc.setTextColor(30, 30, 40);
    doc.setFont('helvetica', 'normal');
    doc.text(wrapped, margin + 16, y + 5.2);
    y += rowH;
  });

  y += 10;

  // ── Pricing Summary Box ──
  if (y + 42 > pageHeight - 24) {
    doc.addPage();
    y = 20;
  }

  const persons = Number(quote.persons) || 0;
  const rate = Number(quote.ratePerPerson) || 0;
  const total = Number(quote.grandTotal) || Math.round(persons * rate);

  doc.setFillColor(255, 248, 240); // JTS Cream #FFF8F0
  doc.setDrawColor(249, 168, 37);  // JTS Gold
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, y, contentWidth, 34, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(60, 60, 70);
  doc.text('Number of Persons', margin + 6, y + 8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 20, 30);
  doc.text(`${persons} Persons`, pageWidth - margin - 6, y + 8.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(60, 60, 70);
  doc.text('Rate per Person', margin + 6, y + 15.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 20, 30);
  doc.text(formatInrPdf(rate), pageWidth - margin - 6, y + 15.5, { align: 'right' });

  doc.setDrawColor(235, 200, 140);
  doc.line(margin + 6, y + 19.5, pageWidth - margin - 6, y + 19.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(26, 35, 126);
  doc.text(`TOTAL AMOUNT (${persons} x ${rate})`, margin + 6, y + 28);

  doc.setFontSize(14);
  doc.setTextColor(198, 40, 40);
  doc.text(formatInrPdf(total), pageWidth - margin - 6, y + 28, { align: 'right' });

  y += 42;

  // ── Optional Notes ──
  if (quote.notes && String(quote.notes).trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 100);
    doc.text('Notes:', margin, y);
    doc.setFont('helvetica', 'normal');
    const noteLines = doc.splitTextToSize(String(quote.notes).trim(), contentWidth);
    doc.text(noteLines, margin, y + 4.8);
    y += noteLines.length * 4.5 + 8;
  }

  // ── Footer ──
  const footerY = pageHeight - 16;
  doc.setDrawColor(230, 230, 230);
  doc.line(margin, footerY - 5, pageWidth - margin, footerY - 5);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(110, 110, 120);
  doc.text('Thank you for your inquiry! Please let us know if you need any changes to this quotation.', pageWidth / 2, footerY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(26, 35, 126);
  doc.text('Jain Tiffin Services  •  Gpay / PayTM: 87790 84488 (Keyur Shah)', pageWidth / 2, footerY + 5, { align: 'center' });

  const fileName = buildSafeFileName(quote);
  const blob = doc.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });
  return { doc, blob, file, fileName };
}

export function downloadQuotationPdf(quote) {
  const { doc, fileName } = generateQuotationPdf(quote);
  doc.save(fileName);
}

export function buildQuoteWhatsAppMessage(quote) {
  const name = quote.customer?.name || 'Customer';
  const persons = Number(quote.persons) || 0;
  const rate = Number(quote.ratePerPerson) || 0;
  const total = Number(quote.grandTotal) || Math.round(persons * rate);
  return [
    `Hello ${name},`,
    ``,
    `Please find the quote as per our discussion for *${quote.date}* (${persons} persons × ₹${rate.toLocaleString('en-IN')}/person — *Total: ₹${total.toLocaleString('en-IN')}/-*).`,
    ``,
    `Please let me know if you need any changes to this quote.`,
    ``,
    `– *Jain Tiffin Services*`
  ].join('\n');
}

export async function shareQuotationOnWhatsApp(quote) {
  const { file, fileName, doc } = generateQuotationPdf(quote);
  const message = buildQuoteWhatsAppMessage(quote);

  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  if (isMobile && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: `Quotation - Jain Tiffin Services`,
        text: message
      });
      return { mode: 'native_share' };
    } catch (err) {
      if (err && err.name === 'AbortError') return { mode: 'cancelled' };
    }
  }

  // Desktop (or fallback): download PDF and open customer's WhatsApp chat with pre-filled message
  doc.save(fileName);
  let phone = String(quote.customer?.phone || '').replace(/\D/g, '');
  if (phone.length === 10) phone = '91' + phone;
  else if (phone.length === 11 && phone.startsWith('0')) phone = '91' + phone.slice(1);
  const url = phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
  return { mode: 'download_and_wa', fileName };
}
