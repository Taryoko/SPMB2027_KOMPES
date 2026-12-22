export interface ApiResult<T> {
  ok: boolean;
  message?: string;
  data?: T;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(path, {
      ...options,
      headers,
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<T>;
    if (!res.ok) {
      return {
        ok: false,
        message: json.message || `Permintaan gagal (status ${res.status}).`,
      };
    }
    return json;
  } catch {
    return {
      ok: false,
      message: 'Tidak dapat terhubung ke server. Periksa koneksi Anda dan coba kembali.',
    };
  }
}

export async function fetchProtectedBlob(
  url: string,
  token: string,
): Promise<{ blobUrl?: string; mimeType?: string; error?: string }> {
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      return { error: errJson.message || 'Gagal membuka dokumen.' };
    }
    const blob = await res.blob();
    return {
      blobUrl: URL.createObjectURL(blob),
      mimeType: blob.type || res.headers.get('Content-Type') || '',
    };
  } catch {
    return { error: 'Koneksi gagal saat mengunduh dokumen.' };
  }
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
    reader.readAsDataURL(file);
  });
}
