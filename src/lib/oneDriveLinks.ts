function isSharePointUrl(url: URL): boolean {
  return url.protocol === 'https:' && !url.username && !url.password && !url.port
    && url.hostname.endsWith('.sharepoint.com');
}

export function isOneDriveReportUrl(value: string | null | undefined): boolean {
  try {
    return Boolean(value && isSharePointUrl(new URL(value)));
  } catch {
    return false;
  }
}

export function oneDriveFolderBase(value: string, localFolderName: string): string {
  const invalid = 'Mở đúng thư mục trên OneDrive doanh nghiệp, rồi sao chép URL SharePoint từ thanh địa chỉ.';
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error(invalid);
  }
  if (!isSharePointUrl(url)) throw new Error(invalid);

  // Library views put the decoded server-relative folder path in the id parameter.
  const folderId = url.searchParams.get('id');
  let segments: string[];
  try {
    const path = folderId ?? url.pathname.replace(/^\/:f:\/r\//i, '/');
    if (!path.startsWith('/')) throw new Error(invalid);
    segments = path.split('/').filter(Boolean).map(part => folderId ? part : decodeURIComponent(part));
  } catch {
    throw new Error(invalid);
  }

  if (!segments.length || segments.some(part => /^(?:\.{1,2})$|[:\\\/]/.test(part))
      || segments.at(-1)?.toLowerCase().endsWith('.aspx')) {
    throw new Error(invalid);
  }
  const folderName = segments.at(-1);
  if (folderName?.normalize('NFC') !== localFolderName.normalize('NFC')) {
    throw new Error(`URL trỏ đến thư mục “${folderName}”. Hãy dùng URL của thư mục đã chọn “${localFolderName}”.`);
  }
  return `${url.origin}/${segments.map(encodeURIComponent).join('/')}`;
}

export function oneDriveReportUrl(folderBase: string, relativePath: string): string {
  return `${folderBase}/${relativePath.split('/').map(encodeURIComponent).join('/')}?web=1`;
}
