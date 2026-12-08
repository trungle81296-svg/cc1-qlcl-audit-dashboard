import JSZip from 'jszip';

export interface ParsedSlide {
  slideNumber: number;
  title: string;
  texts: string[];
  images: Array<{ name: string; dataUrl: string }>;
}

function decodeXml(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function getMimeType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'application/octet-stream';
}

export async function parsePptxBuffer(buffer: ArrayBuffer): Promise<ParsedSlide[]> {
  const zip = await JSZip.loadAsync(buffer);
  const slideEntries = Object.keys(zip.files)
    .map((path) => {
      const m = path.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
      return m ? { path, num: Number(m[1]) } : null;
    })
    .filter((item): item is { path: string; num: number } => item !== null)
    .sort((a, b) => a.num - b.num);

  const slides: ParsedSlide[] = [];

  for (const entry of slideEntries) {
    const xml = await zip.file(entry.path)?.async('string');
    if (!xml) continue;

    // Extract text paragraphs <a:p>
    const texts: string[] = [];
    const pMatches = xml.match(/<a:p\b[\s\S]*?<\/a:p>/gi) || [];
    for (const pXml of pMatches) {
      const tMatches = pXml.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi) || [];
      const line = tMatches
        .map((t) => decodeXml(t.replace(/^<a:t\b[^>]*>/i, '').replace(/<\/a:t>$/i, '')))
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      if (line) texts.push(line);
    }

    // Extract embedded images via slide relationships
    const images: Array<{ name: string; dataUrl: string }> = [];
    const relsPath = `ppt/slides/_rels/slide${entry.num}.xml.rels`;
    const relsXml = await zip.file(relsPath)?.async('string');
    if (relsXml) {
      const targetRegex = /Target="([^"]*\.(?:png|jpe?g|gif|webp|bmp))"/gi;
      const seenTargets = new Set<string>();
      let tm: RegExpExecArray | null;
      while ((tm = targetRegex.exec(relsXml)) !== null) {
        const rawTarget = tm[1];
        const normalizedPath = rawTarget.startsWith('../')
          ? `ppt/${rawTarget.replace(/^\.\.\//, '')}`
          : rawTarget.replace(/^\//, '');
        if (seenTargets.has(normalizedPath)) continue;
        seenTargets.add(normalizedPath);

        const mediaFile = zip.file(normalizedPath);
        if (!mediaFile) continue;
        const base64 = await mediaFile.async('base64');
        const mime = getMimeType(normalizedPath);
        images.push({
          name: normalizedPath.split('/').pop() || 'image',
          dataUrl: `data:${mime};base64,${base64}`,
        });
      }
    }

    slides.push({
      slideNumber: entry.num,
      title: texts[0] || `Slide ${entry.num}`,
      texts: texts.length > 1 ? texts.slice(1) : [],
      images,
    });
  }

  return slides;
}
