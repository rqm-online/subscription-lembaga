export function A4PrintStyles({ padding = "12mm 14mm" }: { padding?: string }) {
  return (
    <style
      dangerouslySetInnerHTML={{
        __html: `
          @media print {
            html, body {
              width: 210mm;
              margin: 0 !important;
              padding: 0 !important;
              background: white !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            @page {
              size: A4 portrait;
              margin: 0;
            }
            .a4-sheet {
              width: 210mm !important;
              height: 297mm !important;
              padding: ${padding} !important;
              margin: 0 !important;
              box-sizing: border-box !important;
              overflow: hidden !important;
              box-shadow: none !important;
              border: none !important;
              display: flex !important;
              flex-direction: column !important;
              page-break-inside: avoid;
              break-inside: avoid;
            }
          }
          @media screen {
            .a4-sheet {
              width: 210mm;
              height: 297mm;
              padding: ${padding};
              margin: 0 auto 24px auto;
              box-sizing: border-box;
              overflow: hidden;
              display: flex;
              flex-direction: column;
              box-shadow: 0 12px 30px rgba(0, 21, 66, 0.12);
            }
          }
        `,
      }}
    />
  );
}
